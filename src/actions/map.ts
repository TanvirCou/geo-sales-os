"use server";

import { db } from "@/lib/db";
import { requireAuth } from "./auth";
import { writtenAddress } from "@/lib/business-address";
import { chooseCategory, guessCategory } from "@/lib/business-category";
import { isWantedLead } from "@/lib/lead-filter";
import { distanceKm, sameShopName } from "@/lib/place-matching";

// Client pins can be off by a few streets, so allow more distance when the names are identical
const SAME_NAME_KM = 3;
const SIMILAR_NAME_KM = 0.3;

export interface MapBusiness {
  id: string;
  name: string;
  category: string | null;
  area: string | null;
  district: string | null;
  address: string | null;
  phoneRaw: string | null;
  latitude: number | null;
  longitude: number | null;
  osmLatitude?: number | null;
  osmLongitude?: number | null;
  googleLatitude?: number | null;
  googleLongitude?: number | null;
  customLatitude?: number | null;
  customLongitude?: number | null;
  coordinateSource?: string | null;
  isLocated: boolean;
  orderCount: number;
  pendingOrderCount: number;
  markerColor: "green" | "yellow"; // Client with an undelivered order -> YELLOW, otherwise GREEN
}

export interface MapFilterParams {
  q?: string;
  category?: string;
  district?: string;
  area?: string;
  orderColor?: "ALL" | "GREEN" | "YELLOW" | "RED";
  engine?: "GOOGLE" | "GEOAPIFY" | "AUTO";
}

/** Number of orders still in progress, per business. */
async function getPendingOrderCounts(): Promise<Map<string, number>> {
  const groups = await db.order.groupBy({
    by: ["businessId"],
    where: { status: "PENDING" },
    _count: { _all: true },
  });
  return new Map(groups.map((g) => [g.businessId, g._count._all]));
}

export async function getMapBusinesses(params?: MapFilterParams) {
  await requireAuth();

  const q = params?.q?.trim();
  const category = params?.category?.trim();
  const district = params?.district?.trim();
  const area = params?.area?.trim();
  const orderColor = params?.orderColor || "ALL";
  const engine = params?.engine || "AUTO";

  const whereClause: any = {
    isActive: true, // Only active company businesses show on map by default
  };

  if (category && category !== "ALL") {
    whereClause.category = category;
  }
  if (district && district !== "ALL") {
    whereClause.district = district;
  }
  if (area && area !== "ALL") {
    whereClause.area = area;
  }
  if (q) {
    whereClause.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { phoneRaw: { contains: q, mode: "insensitive" } },
      { phoneNormalized: { contains: q } },
      { area: { contains: q, mode: "insensitive" } },
      { address: { contains: q, mode: "insensitive" } },
    ];
  }

  // Core rule: a pending order -> YELLOW, other orders -> GREEN, no orders -> RED
  if (orderColor === "YELLOW") {
    whereClause.orders = { some: { status: "PENDING" } };
  } else if (orderColor === "GREEN") {
    whereClause.orders = { some: {} };
  } else if (orderColor === "RED") {
    whereClause.orders = { none: {} };
  }

  const [pendingCounts, businesses] = await Promise.all([
    getPendingOrderCounts(),
    db.business.findMany({
    where: whereClause,
    select: {
      id: true,
      name: true,
      category: true,
      area: true,
      district: true,
      address: true,
      phoneRaw: true,
      latitude: true,
      longitude: true,
      osmLatitude: true,
      osmLongitude: true,
      googleLatitude: true,
      googleLongitude: true,
      customLatitude: true,
      customLongitude: true,
      coordinateSource: true,
      _count: {
        select: { orders: true },
      },
    },
    orderBy: { name: "asc" },
    }),
  ]);

  const allFiltered: MapBusiness[] = businesses.map((b) => {
    const customLat = b.customLatitude ? Number(b.customLatitude) : null;
    const customLng = b.customLongitude ? Number(b.customLongitude) : null;
    const googleLat = b.googleLatitude ? Number(b.googleLatitude) : null;
    const googleLng = b.googleLongitude ? Number(b.googleLongitude) : null;
    const osmLat = b.osmLatitude ? Number(b.osmLatitude) : null;
    const osmLng = b.osmLongitude ? Number(b.osmLongitude) : null;
    const baseLat = b.latitude ? Number(b.latitude) : null;
    const baseLng = b.longitude ? Number(b.longitude) : null;

    let lat: number | null = null;
    let lng: number | null = null;

    if (customLat !== null && customLng !== null) {
      lat = customLat;
      lng = customLng;
    } else if (engine === "GOOGLE") {
      lat = googleLat ?? baseLat ?? osmLat;
      lng = googleLng ?? baseLng ?? osmLng;
    } else if (engine === "GEOAPIFY") {
      lat = osmLat ?? baseLat ?? googleLat;
      lng = osmLng ?? baseLng ?? googleLng;
    } else {
      lat = googleLat ?? osmLat ?? baseLat;
      lng = googleLng ?? osmLng ?? baseLng;
    }

    const isLocated = lat !== null && lng !== null;
    const orderCount = b._count.orders;
    const pendingOrderCount = pendingCounts.get(b.id) ?? 0;
    const markerColor = pendingOrderCount > 0 ? ("yellow" as const) : ("green" as const);

    return {
      id: b.id,
      name: b.name,
      category: b.category,
      area: b.area,
      district: b.district,
      address: writtenAddress(b),
      phoneRaw: b.phoneRaw,
      latitude: lat,
      longitude: lng,
      osmLatitude: osmLat,
      osmLongitude: osmLng,
      googleLatitude: googleLat,
      googleLongitude: googleLng,
      customLatitude: customLat,
      customLongitude: customLng,
      coordinateSource: b.coordinateSource,
      isLocated,
      orderCount,
      pendingOrderCount,
      markerColor,
    };
  });

  // Split into located pins and unlocated records (Location Needed)
  const located = allFiltered.filter((b) => b.isLocated);
  const unlocated = allFiltered.filter((b) => !b.isLocated);

  return {
    businesses: allFiltered,
    locatedBusinesses: located,
    unlocatedBusinesses: unlocated,
    totalCount: allFiltered.length,
    locatedCount: located.length,
    unlocatedCount: unlocated.length,
    greenCount: allFiltered.filter((b) => b.markerColor === "green").length,
    yellowCount: allFiltered.filter((b) => b.markerColor === "yellow").length,
  };
}

export interface RestaurantProspect {
  id: string;
  name: string;
  category: string;
  address: string;
  latitude: number;
  longitude: number;
  phoneRaw?: string;
  isClient: boolean;
  isArchived?: boolean;
  clientBusinessId?: string;
  orderCount?: number;
  pendingOrderCount?: number;
  markerColor: "green" | "yellow" | "red" | "gray";
}

export async function fetchLiveRestaurantProspects(params: {
  lat: number;
  lon: number;
  radiusMeters?: number;
}) {
  await requireAuth();

  const apiKey =
    process.env.GEOAPIFY_SERVER_API_KEY ||
    process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY;

  if (!apiKey) {
    return { error: "Geoapify API key not configured.", prospects: [] };
  }

  const lat = params.lat || 23.7405; // Default Dhanmondi / Dhaka Center
  const lon = params.lon || 90.3846;
  const radius = params.radiusMeters || 3500;

  try {
    // Hotels and guest houses are left out on purpose: they are not sales leads for this business
    const categories = [
      "catering.restaurant",
      "catering.cafe",
      "catering.fast_food",
      "service.beauty",
    ].join(",");
    const effectiveRadius = params.radiusMeters || 3000;
    // Only places with a name: many tea stalls on the map have none, and cannot be told apart or contacted
    const url = `https://api.geoapify.com/v2/places?categories=${categories}&conditions=named&filter=circle:${lon},${lat},${effectiveRadius}&bias=proximity:${lon},${lat}&limit=150&apiKey=${apiKey}`;
    const res = await fetch(url, { cache: "no-store" });
    const data = await res.json();

    if (!data.features || !Array.isArray(data.features)) {
      if (data.message) {
        console.warn("Geoapify places API response:", data.message);
      }
      return { prospects: [], total: 0 };
    }

    // Fetch all client businesses in our DB with their coordinates, names and active status
    const dbClients = await db.business.findMany({
      select: {
        id: true,
        name: true,
        phoneNormalized: true,
        latitude: true,
        longitude: true,
        isActive: true,
        category: true,
        address: true,
        area: true,
        district: true,
        coordinateSource: true,
        _count: { select: { orders: true } },
      },
    });

    // A place can be listed as both a restaurant and accommodation, so drop those too
    const leads = data.features.filter(
      (f: any) =>
        f.properties.name?.trim() &&
        !(f.properties.categories || []).some((c: string) => c.startsWith("accommodation"))
    );

    const places: RestaurantProspect[] = leads.map((f: any) => {
      const plat = f.properties.lat;
      const plon = f.properties.lon;
      const address =
        f.properties.formatted ||
        f.properties.street ||
        `${f.properties.suburb || "Dhaka"}, Bangladesh`;

      const cats: string[] = f.properties.categories || [];
      const catRaw =
        cats.find(
          (c) =>
            c.startsWith("catering.") ||
            c.startsWith("service.beauty")
        ) ||
        cats[0] ||
        "catering.restaurant";

      const name = f.properties.name.trim();

      // The map lists many parlours and cafes loosely, so the name decides first
      const guess = guessCategory(name);
      const catLabel =
        guess !== "General"
          ? guess
          : catRaw.includes("hairdresser")
          ? "Saloon"
          : catRaw.includes("beauty") || catRaw.includes("salon")
          ? "Parlour"
          : catRaw.includes("cafe")
          ? "Cafe"
          : "Restaurant";

      const placeId = f.properties.place_id || `geo_${plat}_${plon}`;

      // Check if this place is already a client. Being close is not enough, as shops share buildings,
      // and a name alone is not enough either, as chains have many branches.
      const matchedClient = dbClients.find((c) => {
        const hasExactName = c.name.trim().toLowerCase() === name.toLowerCase();
        if (c.latitude == null || c.longitude == null) return hasExactName;
        const km = distanceKm(
          { latitude: plat, longitude: plon },
          { latitude: Number(c.latitude), longitude: Number(c.longitude) }
        );
        return km < (hasExactName ? SAME_NAME_KM : SIMILAR_NAME_KM) && sameShopName(c.name, name);
      });

      const isClient = !!matchedClient;
      const isArchived = matchedClient ? !matchedClient.isActive : false;

      return {
        id: placeId,
        name: matchedClient?.name || name,
        category: matchedClient?.category || catLabel,
        address: (matchedClient && writtenAddress(matchedClient)) || address,
        latitude: matchedClient?.latitude != null ? Number(matchedClient.latitude) : plat,
        longitude: matchedClient?.longitude != null ? Number(matchedClient.longitude) : plon,
        isClient,
        isArchived,
        clientBusinessId: matchedClient?.id,
        orderCount: matchedClient?._count.orders || 0,
        markerColor: !isClient ? ("red" as const) : isArchived ? ("gray" as const) : ("green" as const),
      };
    });

    // Places already in our records stay, whatever they are called
    const prospects = places.filter((p) => p.isClient || isWantedLead(p.name));

    return { prospects, total: prospects.length };
  } catch (err: any) {
    console.error("Failed to fetch live restaurant prospects:", err);
    return { error: err.message || "Failed to fetch prospects", prospects: [] };
  }
}

export async function convertProspectToClient(prospect: {
  name: string;
  address?: string;
  category?: string;
  area?: string;
  district?: string;
  latitude: number;
  longitude: number;
  externalPlaceId?: string;
}) {
  await requireAuth();
  const { revalidatePath } = await import("next/cache");

  try {
    // Check if already in DB
    const existing = await db.business.findFirst({
      where: {
        OR: [
          { name: { equals: prospect.name.trim(), mode: "insensitive" } },
          ...(prospect.externalPlaceId ? [{ externalPlaceId: prospect.externalPlaceId }] : []),
        ],
      },
    });

    if (existing) {
      if (!existing.isActive) {
        // Auto-Restore!
        await db.business.update({
          where: { id: existing.id },
          data: {
            isActive: true,
            latitude: prospect.latitude ?? existing.latitude,
            longitude: prospect.longitude ?? existing.longitude,
            osmLatitude: prospect.latitude ?? existing.osmLatitude,
            osmLongitude: prospect.longitude ?? existing.osmLongitude,
            googleLatitude: prospect.latitude ?? existing.googleLatitude,
            googleLongitude: prospect.longitude ?? existing.googleLongitude,
            address: prospect.address?.trim() || existing.address,
          },
        });
        revalidatePath("/dashboard/map");
        revalidatePath("/dashboard/map/geoapify");
        revalidatePath("/dashboard/map/google");
        revalidatePath("/dashboard/businesses");
        return {
          success: true,
          businessId: existing.id,
          restored: true,
          message: `‘${existing.name}’ was previously archived. It has been restored, and all historical records have been re-linked!`,
        };
      }
      return { success: true, businessId: existing.id, isExisting: true };
    }

    const newClient = await db.business.create({
      data: {
        name: prospect.name.trim(),
        address: prospect.address?.trim() || null,
        category: chooseCategory(prospect.category, prospect.name, prospect.address),
        area: prospect.area || "Dhaka",
        district: prospect.district || "Dhaka",
        latitude: prospect.latitude,
        longitude: prospect.longitude,
        osmLatitude: prospect.latitude,
        osmLongitude: prospect.longitude,
        googleLatitude: prospect.latitude,
        googleLongitude: prospect.longitude,
        coordinateSource: "geoapify_poi",
        placeProvider: "geoapify",
        externalPlaceId: prospect.externalPlaceId || null,
        isActive: true,
      },
    });

    revalidatePath("/dashboard/map");
    revalidatePath("/dashboard/map/geoapify");
    revalidatePath("/dashboard/map/google");
    revalidatePath("/dashboard/businesses");

    return { success: true, businessId: newClient.id };
  } catch (err: any) {
    return { error: err.message || "Failed to convert prospect." };
  }
}

export interface RouteResult {
  success: boolean;
  distanceKm?: number;
  durationMin?: number;
  geojson?: any;
  error?: string;
}

export async function calculateGeoapifyRoute(params: {
  originLat: number;
  originLon: number;
  destLat: number;
  destLon: number;
  mode?: "drive" | "motorcycle" | "walk" | "bicycle";
}): Promise<RouteResult> {
  await requireAuth();

  const apiKey =
    process.env.GEOAPIFY_SERVER_API_KEY ||
    process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY;

  if (!apiKey) {
    return { success: false, error: "Geoapify API key not configured." };
  }

  const mode = params.mode || "drive";
  const url = `https://api.geoapify.com/v1/routing?waypoints=${params.originLat},${params.originLon}|${params.destLat},${params.destLon}&mode=${mode}&traffic=approximated&apiKey=${apiKey}`;

  try {
    const res = await fetch(url, { cache: "no-store" });
    const data = await res.json();

    if (!data.features || !data.features[0]) {
      const errMsg = data.message || "Failed to calculate road route from Geoapify.";
      console.warn("Geoapify Routing API error:", errMsg);
      return { success: false, error: errMsg };
    }

    const feature = data.features[0];
    const distanceMeters = feature.properties?.distance || 0;
    const timeSeconds = feature.properties?.time || 0;

    const distanceKm = Math.round((distanceMeters / 1000) * 10) / 10;
    const durationMin = Math.max(1, Math.round(timeSeconds / 60));

    return {
      success: true,
      distanceKm,
      durationMin,
      geojson: feature,
    };
  } catch (err: any) {
    console.error("Routing error:", err);
    return { success: false, error: err.message || "Network error calculating route." };
  }
}

/**
 * Searches places and amenities live across all of Bangladesh using Geoapify
 * Returns matching candidates (e.g. all Pizza Burg branches across BD).
 */
export async function searchLivePlacesAcrossBD(query: string): Promise<RestaurantProspect[]> {
  await requireAuth();

  const trimmed = query.trim();
  if (!trimmed || trimmed.length < 2) return [];

  const apiKey =
    process.env.GEOAPIFY_SERVER_API_KEY ||
    process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY;

  if (!apiKey) {
    return [];
  }

  try {
    const url = `https://api.geoapify.com/v1/geocode/autocomplete?text=${encodeURIComponent(
      trimmed
    )}&filter=countrycode:bd&limit=20&apiKey=${apiKey}`;

    const res = await fetch(url, { cache: "no-store" });
    const data = await res.json();

    if (!data.features || !Array.isArray(data.features)) {
      return [];
    }

    // Match with existing DB client businesses
    const pendingCounts = await getPendingOrderCounts();
    const dbClients = await db.business.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        latitude: true,
        longitude: true,
        _count: { select: { orders: true } },
      },
    });

    const results: RestaurantProspect[] = data.features
      .filter((f: any) => f.properties && f.properties.lat != null && f.properties.lon != null)
      .map((f: any) => {
        const plat = f.properties.lat;
        const plon = f.properties.lon;
        const name = f.properties.name || f.properties.street || trimmed;
        const address =
          f.properties.formatted ||
          `${f.properties.suburb || f.properties.city || "Dhaka"}, Bangladesh`;

        const rawCat = f.properties.category || f.properties.result_type || "amenity";
        const catLabel =
          rawCat.includes("hotel")
            ? "Hotel"
            : rawCat.includes("cafe")
            ? "Cafe"
            : rawCat.includes("beauty") || rawCat.includes("salon")
            ? "Parlour"
            : "Restaurant";

        const matched = dbClients.find((c) => {
          if (c.name.toLowerCase() === name.toLowerCase()) return true;
          if (c.latitude && c.longitude) {
            const dLat = Math.abs(Number(c.latitude) - plat);
            const dLon = Math.abs(Number(c.longitude) - plon);
            return dLat < 0.0005 && dLon < 0.0005;
          }
          return false;
        });

        const isClient = !!matched;
        const orderCount = matched?._count?.orders ?? 0;
        // For matched clients, prefer DB coordinates (more accurate for marker lookup)
        const finalLat = (isClient && matched?.latitude) ? Number(matched.latitude) : plat;
        const finalLon = (isClient && matched?.longitude) ? Number(matched.longitude) : plon;

        return {
          id: f.properties.place_id || `geo_${plat}_${plon}`,
          name,
          category: catLabel,
          address,
          latitude: finalLat,
          longitude: finalLon,
          isClient,
          clientBusinessId: matched?.id,
          orderCount,
          pendingOrderCount: matched ? pendingCounts.get(matched.id) ?? 0 : 0,
          markerColor: !matched ? "red" : pendingCounts.has(matched.id) ? "yellow" : "green",
        };
      });

    return results;
  } catch (err) {
    console.error("searchLivePlacesAcrossBD error:", err);
    return [];
  }
}


