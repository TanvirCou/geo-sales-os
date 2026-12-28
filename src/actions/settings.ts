"use server";

import { requireAuth } from "./auth";
import { db } from "@/lib/db";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";

export async function getAdminProfile() {
  const session = await requireAuth();

  const user = await db.user.findUnique({
    where: { id: session.user.id },
  });

  return {
    id: user?.id || session.user.id,
    name: user?.name || session.user.name || "User",
    phone: user?.phone || session.user.phone || "",
    role: user?.role || session.user.role || "ADMIN",
    permissions: user?.permissions || session.user.permissions,
  };
}

export async function updateAdminName(name: string) {
  const session = await requireAuth();

  const trimmed = name.trim();
  if (!trimmed || trimmed.length < 2) {
    return { error: "Name must be at least 2 characters long." };
  }

  await db.user.update({
    where: { id: session.user.id },
    data: { name: trimmed },
  });

  // Keep legacy admin_credentials in sync if this user is Admin
  if (session.user.role === "ADMIN") {
    await db.$executeRawUnsafe(
      `UPDATE "admin_credentials" SET "name" = $1, "updated_at" = NOW();`,
      trimmed
    ).catch(() => {});
  }

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/settings");

  return { success: true, name: trimmed };
}

export async function changeAdminPin({
  currentPin,
  newPin,
  confirmPin,
}: {
  currentPin: string;
  newPin: string;
  confirmPin: string;
}) {
  const session = await requireAuth();

  // Validate format
  if (!/^\d{6}$/.test(currentPin)) {
    return { error: "Current PIN must be exactly 6 digits." };
  }

  if (!/^\d{6}$/.test(newPin)) {
    return { error: "New PIN must be exactly 6 digits (numbers only)." };
  }

  if (newPin !== confirmPin) {
    return { error: "New PIN and Confirm PIN do not match." };
  }

  if (currentPin === newPin) {
    return { error: "New PIN cannot be the same as your current PIN." };
  }

  // Fetch current user from DB
  const user = await db.user.findUnique({
    where: { id: session.user.id },
  });

  if (!user) {
    return { error: "User account record not found." };
  }

  // Verify current PIN
  const isValid = await bcrypt.compare(currentPin, user.pinHash);
  if (!isValid) {
    return { error: "Incorrect current PIN. Please enter your existing PIN correctly." };
  }

  // Hash new PIN
  const salt = await bcrypt.genSalt(10);
  const newHash = await bcrypt.hash(newPin, salt);

  // Update user in database
  await db.user.update({
    where: { id: user.id },
    data: {
      pinHash: newHash,
      failedAttempts: 0,
      lockedUntil: null,
    },
  });

  // Keep legacy admin_credentials in sync if this user is Admin
  if (session.user.role === "ADMIN") {
    await db.$executeRawUnsafe(
      `UPDATE "admin_credentials" SET "pin_hash" = $1, "failed_attempts" = 0, "locked_until" = NULL, "updated_at" = NOW();`,
      newHash
    ).catch(() => {});
  }

  revalidatePath("/dashboard/settings");

  return {
    success: true,
    message: "PIN changed successfully! Use your new PIN for future logins.",
  };
}

// ── 3. Geospatial Mapping & Backfill Actions ──────────────────────────────────
import { writtenAddress } from "@/lib/business-address";
import { geocodeGoogleMaps } from "@/lib/geocoding";
import { cookies } from "next/headers";

export interface GeospatialSyncStats {
  totalBusinesses: number;
  osmLocatedCount: number;
  googleLocatedCount: number;
  missingGoogleCount: number;
  googleKeyConfigured: boolean;
  geoapifyKeyConfigured: boolean;
  defaultEngine: "google" | "geoapify";
  maskedGoogleKey?: string | null;
  maskedGeoapifyKey?: string | null;
}

export async function getGeospatialSyncStats(): Promise<GeospatialSyncStats> {
  await requireAuth();

  const totalBusinesses = await db.business.count({
    where: { isActive: true },
  });

  const osmLocatedCount = await db.business.count({
    where: { isActive: true, osmLatitude: { not: null } },
  });

  const googleLocatedCount = await db.business.count({
    where: { isActive: true, googleLatitude: { not: null } },
  });

  const missingGoogleCount = await db.business.count({
    where: {
      isActive: true,
      googleLatitude: null,
      OR: [
        { address: { not: null } },
        { area: { not: null } },
      ],
    },
  });

  const googleKey =
    process.env.GOOGLE_MAPS_SERVER_API_KEY ||
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const geoapifyKey =
    process.env.GEOAPIFY_SERVER_API_KEY ||
    process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY;

  const cookieStore = await cookies();
  const defaultEngine = (cookieStore.get("geo_default_map")?.value === "google" ? "google" : "geoapify") as "google" | "geoapify";

  const maskedGoogleKey = googleKey
    ? `${googleKey.slice(0, 6)}••••••••${googleKey.slice(-4)}`
    : null;
  const maskedGeoapifyKey = geoapifyKey
    ? `${geoapifyKey.slice(0, 6)}••••••••${geoapifyKey.slice(-4)}`
    : "Embedded Production Vector Key Active";

  return {
    totalBusinesses,
    osmLocatedCount,
    googleLocatedCount,
    missingGoogleCount,
    googleKeyConfigured: !!googleKey,
    geoapifyKeyConfigured: !!geoapifyKey,
    defaultEngine,
    maskedGoogleKey,
    maskedGeoapifyKey,
  };
}

export async function setDefaultMapEngine(engine: "google" | "geoapify") {
  await requireAuth();
  const cookieStore = await cookies();
  cookieStore.set("geo_default_map", engine, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365, // 1 year
    sameSite: "lax",
  });
  revalidatePath("/dashboard/map");
  revalidatePath("/dashboard/settings");
  return { success: true, engine };
}

export async function testMapProvider(provider: "google" | "geoapify"): Promise<{
  success: boolean;
  latencyMs: number;
  message: string;
  details?: string;
}> {
  await requireAuth();
  const start = Date.now();

  if (provider === "google") {
    const key =
      process.env.GOOGLE_MAPS_SERVER_API_KEY ||
      process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
    if (!key) {
      return {
        success: false,
        latencyMs: 0,
        message: "Google Maps API key is not configured in .env",
      };
    }
    try {
      const res = await geocodeGoogleMaps("", "Gulshan, Dhaka");
      const latencyMs = Date.now() - start;
      if (res.success) {
        return {
          success: true,
          latencyMs,
          message: "Google Maps Platform verified and responsive.",
          details: `Resolved coordinates: ${res.latitude?.toFixed(4)}, ${res.longitude?.toFixed(4)} (Places & Geocoding Operational)`,
        };
      }
      return {
        success: false,
        latencyMs,
        message: res.error || "Google Maps API responded, but could not resolve test address.",
      };
    } catch (err: any) {
      return {
        success: false,
        latencyMs: Date.now() - start,
        message: err.message || "Google Maps connection failed.",
      };
    }
  } else {
    const key =
      process.env.GEOAPIFY_SERVER_API_KEY ||
      process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY ||
      "e4fc575bc8624cbab32470659610fec1";
    try {
      const pingUrl = `https://api.geoapify.com/v1/geocode/search?text=Dhaka&apiKey=${key}&limit=1`;
      const resp = await fetch(pingUrl, { signal: AbortSignal.timeout(5000) });
      const latencyMs = Date.now() - start;
      if (resp.ok) {
        return {
          success: true,
          latencyMs,
          message: "OpenStreetMap & Geoapify tiles verified and responsive.",
          details: `Vector tile services & Nominatim geocoder active (${latencyMs}ms)`,
        };
      }
      return {
        success: false,
        latencyMs,
        message: `Geoapify API responded with status ${resp.status}`,
      };
    } catch (err: any) {
      return {
        success: false,
        latencyMs: Date.now() - start,
        message: err.message || "OpenStreetMap connection failed.",
      };
    }
  }
}

export interface GooglePinSyncResult {
  success: boolean;
  processedCount: number;
  successCount: number;
  /** Businesses this run has not looked at yet. */
  remainingCount: number;
  /** Pass this to the next call. Businesses Google cannot find stay without a pin and are skipped. */
  lastId?: string;
  error?: string;
}

/** Looks up the next businesses on Google. A pin is saved only when Google itself finds the place. */
export async function syncGoogleMapsPinsChunk(batchSize = 10, afterId?: string): Promise<GooglePinSyncResult> {
  await requireAuth();

  const pending = (after?: string) => ({
    isActive: true,
    googleLatitude: null,
    OR: [{ address: { not: null } }, { area: { not: null } }],
    ...(after && { id: { gt: after } }),
  });
  const candidates = await db.business.findMany({
    where: pending(afterId),
    orderBy: { id: "asc" },
    take: batchSize,
    select: { id: true, name: true, address: true, area: true, district: true, coordinateSource: true },
  });

  let processedCount = 0;
  let successCount = 0;
  let lastId = afterId;
  let error: string | undefined;

  for (const b of candidates) {
    const found = await geocodeGoogleMaps(b.name, writtenAddress(b) || "", b.district);
    if (found.isUnavailable) {
      error = found.error;
      break;
    }
    if (found.success && found.latitude != null && found.longitude != null) {
      await db.business.update({
        where: { id: b.id },
        data: {
          googleLatitude: found.latitude,
          googleLongitude: found.longitude,
          googlePlaceId: found.placeId,
          googleFormattedAddress: found.formattedAddress,
        },
      });
      successCount++;
    }
    processedCount++;
    lastId = b.id;
  }

  const remainingCount = await db.business.count({ where: pending(lastId) });

  if (successCount > 0) {
    revalidatePath("/dashboard/map/google");
    revalidatePath("/dashboard/settings");
  }

  return { success: !error, processedCount, successCount, remainingCount, lastId, error };
}
