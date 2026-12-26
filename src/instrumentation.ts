const CHECK_EVERY_MS = 5 * 60 * 1000;

/**
 * vercel.json crons only fire on Vercel. On our own server (PM2) nothing would ever call the
 * sync endpoint, so the server checks its own schedule: the endpoint decides if a run is due.
 */
export function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NODE_ENV !== "production" || process.env.VERCEL) return;

  const scope = globalThis as unknown as { __orderSyncTimer?: ReturnType<typeof setInterval> };
  if (scope.__orderSyncTimer) return;

  const tick = async () => {
    try {
      const secret = process.env.CRON_SECRET;
      const res = await fetch(
        `http://127.0.0.1:${process.env.PORT || 3000}/api/cron/sync-orders?ifDue=1`,
        {
          headers: secret ? { authorization: `Bearer ${secret}` } : {},
          cache: "no-store",
        }
      );
      if (!res.ok) console.error(`[order-sync] HTTP ${res.status}: ${await res.text()}`);
    } catch (e) {
      console.error("[order-sync] could not reach the sync endpoint:", e);
    }
  };

  scope.__orderSyncTimer = setInterval(tick, CHECK_EVERY_MS);
  setTimeout(tick, 20_000);
}
