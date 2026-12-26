import { OrderStatus, type Order } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { decrypt } from "@/lib/encryption";
import { mapSteadfastStatus } from "@/lib/steadfast-status";

// Steadfast Courier API official endpoint (powered by Packzy engine)
export const STEADFAST_API_BASE = "https://portal.packzy.com/api/v1";

const CONCURRENCY = 5;
const REQUEST_TIMEOUT_MS = 15_000;
const MAX_ORDERS_PER_RUN = 1000;

export interface SteadfastSyncResult {
  success: boolean;
  checkedCount: number;
  updatedCount: number;
  /** Orders Steadfast answered for, but only with "unknown". */
  unknownCount: number;
  failedCount: number;
  lastSyncedAt?: string;
  error?: string;
}

type LookupOrder = Pick<Order, "consignmentId" | "trackingCode" | "externalOrderId">;

/**
 * Picks the lookup endpoint for an order. status_by_cid only accepts numeric IDs, and some
 * imported orders hold a tracking code in the consignment field. Invoices are not unique at
 * Steadfast, so they are only used when nothing more precise is available.
 */
export function steadfastLookupPath(order: LookupOrder): string | null {
  const cid = order.consignmentId?.trim();
  if (cid && /^\d+$/.test(cid)) return `status_by_cid/${cid}`;
  const tracking = order.trackingCode?.trim() || cid;
  if (tracking) return `status_by_trackingcode/${encodeURIComponent(tracking)}`;
  const invoice = order.externalOrderId?.trim();
  if (invoice) return `status_by_invoice/${encodeURIComponent(invoice)}`;
  return null;
}

let runningSync: Promise<SteadfastSyncResult> | null = null;

/** Syncs every open Steadfast order. Overlapping calls share the same run. */
export function executeSteadfastOrderSync(): Promise<SteadfastSyncResult> {
  runningSync ??= runSync().finally(() => {
    runningSync = null;
  });
  return runningSync;
}

async function runSync(): Promise<SteadfastSyncResult> {
  const fail = (error: string, counts: Partial<SteadfastSyncResult> = {}): SteadfastSyncResult => ({
    success: false,
    checkedCount: 0,
    updatedCount: 0,
    unknownCount: 0,
    failedCount: 0,
    ...counts,
    error,
  });

  const config = await db.courierConfig.findUnique({ where: { provider: "steadfast" } });
  if (!config?.apiKey || !config.secretKey) {
    return fail("Steadfast API Key and Secret Key are not configured in Settings.");
  }

  const apiKey = decrypt(config.apiKey);
  const secretKey = decrypt(config.secretKey);
  if (!apiKey || !secretKey) {
    return fail(
      "Saved Steadfast keys could not be decrypted. DATABASE_ENCRYPTION_SECRET has changed on this server; save the keys again in Settings."
    );
  }

  const orders = await db.order.findMany({
    where: {
      AND: [
        {
          OR: [
            { status: { in: [OrderStatus.PENDING, OrderStatus.UNKNOWN] } },
            // Not final yet: Steadfast can still change these after approval.
            { sourceStatusRaw: { endsWith: "approval_pending" } },
          ],
        },
        {
          OR: [
            { consignmentId: { not: null } },
            { trackingCode: { not: null } },
            { source: "steadfast", externalOrderId: { not: null } },
          ],
        },
      ],
    },
    orderBy: { createdAt: "desc" },
    take: MAX_ORDERS_PER_RUN,
  });

  let checkedCount = 0;
  let updatedCount = 0;
  let unknownCount = 0;
  let failedCount = 0;
  let answered = 0;
  let lastError = "";
  let next = 0;

  const worker = async () => {
    while (next < orders.length) {
      const order = orders[next++];
      const path = steadfastLookupPath(order);
      if (!path) continue;
      checkedCount++;

      try {
        const res = await fetch(`${STEADFAST_API_BASE}/${path}`, {
          headers: {
            "Api-Key": apiKey,
            "Secret-Key": secretKey,
            "Content-Type": "application/json",
          },
          cache: "no-store",
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || data?.status !== 200) {
          failedCount++;
          lastError = `Steadfast rejected ${path.split("/")[0]} (HTTP ${res.status}).`;
          continue;
        }
        answered++;

        const rawStatus = String(data.delivery_status || "").toLowerCase().trim();
        const newStatus = mapSteadfastStatus(rawStatus);
        if (!newStatus) {
          unknownCount++;
          continue;
        }
        if (newStatus === order.status && rawStatus === order.sourceStatusRaw) continue;

        await db.order.update({
          where: { id: order.id },
          data: {
            status: newStatus,
            sourceStatusRaw: rawStatus,
            source: order.source || "steadfast",
          },
        });
        updatedCount++;
      } catch (e: any) {
        failedCount++;
        lastError = e?.message || "Request to Steadfast failed.";
        console.warn(`Failed to sync Steadfast order ${order.id}:`, lastError);
      }
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  // Nothing got through: report it instead of pretending the sync worked.
  if (checkedCount > 0 && answered === 0) {
    return fail(`Steadfast sync failed for all ${checkedCount} order(s). ${lastError}`, {
      checkedCount,
      failedCount,
    });
  }

  const syncedAt = new Date();
  await db.courierConfig.update({
    where: { provider: "steadfast" },
    data: { lastSyncedAt: syncedAt },
  });

  for (const path of [
    "/dashboard",
    "/dashboard/orders",
    "/dashboard/businesses",
    "/dashboard/map/geoapify",
    "/dashboard/map/google",
    "/dashboard/settings",
  ]) {
    revalidatePath(path);
  }

  return {
    success: true,
    checkedCount,
    updatedCount,
    unknownCount,
    failedCount,
    lastSyncedAt: syncedAt.toISOString(),
  };
}
