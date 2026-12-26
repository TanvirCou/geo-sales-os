import { OrderStatus } from "@prisma/client";

/**
 * Maps a raw Steadfast delivery status to our OrderStatus.
 * Returns null when Steadfast gives no usable information ("unknown"), so the
 * caller keeps whatever status the order already has.
 *
 * "partial" must be tested before "deliver": "partial_delivered" contains both.
 */
export function mapSteadfastStatus(raw: string | null | undefined): OrderStatus | null {
  const s = (raw || "").toLowerCase().trim();
  if (!s || s.startsWith("unknown")) return null;

  if (s.includes("partial")) return OrderStatus.PARTIAL;
  if (s.includes("cancel") || s.includes("return")) return OrderStatus.CANCELLED;
  if (s.includes("deliver")) return OrderStatus.COMPLETED;
  if (
    s.includes("pending") ||
    s.includes("review") ||
    s.includes("hold") ||
    s.includes("picked") ||
    s.includes("transit")
  ) {
    return OrderStatus.PENDING;
  }
  return null;
}
