/** Daily sync times in UTC hours: 5:00 PM and 2:00 AM Bangladesh time. Keep in step with vercel.json. */
export const SYNC_HOURS_UTC = [11, 20];

/** After a failed run, wait this long before trying the same slot again. */
export const RETRY_AFTER_MS = 30 * 60 * 1000;

/** The most recent scheduled time at or before `now`. */
export function latestSlot(now: Date): Date {
  const slots = [-1, 0].flatMap((dayOffset) =>
    SYNC_HOURS_UTC.map((hour) =>
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + dayOffset, hour)
    )
  );
  return new Date(Math.max(...slots.filter((t) => t <= now.getTime())));
}

/**
 * True when the latest slot has not been synced yet. Because it compares against the last
 * recorded run, a slot missed during a restart or downtime is caught up afterwards.
 */
export function isSyncDue(
  now: Date,
  lastRun: { createdAt: Date; status: string } | null
): boolean {
  if (!lastRun || lastRun.createdAt < latestSlot(now)) return true;
  if (lastRun.status === "success") return false;
  return now.getTime() - lastRun.createdAt.getTime() >= RETRY_AFTER_MS;
}
