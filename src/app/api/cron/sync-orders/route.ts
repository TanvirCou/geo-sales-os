import { NextRequest, NextResponse } from "next/server";
import { isSyncDue } from "@/lib/cron-schedule";
import { db } from "@/lib/db";
import { executeSteadfastOrderSync } from "@/lib/steadfast-sync";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const CRON_PROVIDER = "steadfast_cron";

/**
 * Scheduled Steadfast order sync: 5:00 PM and 2:00 AM Bangladesh time.
 * Called by src/instrumentation.ts on our own server (with ?ifDue=1), or by Vercel Cron.
 */
export async function GET(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && req.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return NextResponse.json(
      { error: "Unauthorized: Invalid or missing CRON_SECRET token." },
      { status: 401 }
    );
  }

  const startTime = Date.now();

  try {
    if (req.nextUrl.searchParams.get("ifDue")) {
      const lastRun = await db.webhookEvent.findFirst({
        where: { provider: CRON_PROVIDER },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true, status: true },
      });
      if (!isSyncDue(new Date(), lastRun)) {
        return NextResponse.json({ success: true, skipped: true });
      }
    }

    const result = await executeSteadfastOrderSync();
    const durationMs = Date.now() - startTime;

    await recordRun(result.success ? "success" : "failed", result.error || null, {
      durationMs,
      ...result,
    });

    return NextResponse.json(
      { service: "Steadfast Automated Cron Sync", durationMs, ...result },
      { status: result.success ? 200 : 502 }
    );
  } catch (error: any) {
    console.error("Cron sync error:", error);
    const message = error?.message || "Failed to execute automated cron sync.";
    await recordRun("failed", message, { durationMs: Date.now() - startTime });
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

async function recordRun(status: string, error: string | null, payload: Record<string, any>) {
  await db.webhookEvent
    .create({
      data: { provider: CRON_PROVIDER, eventType: "scheduled_sync", status, error, payload },
    })
    .catch((e) => console.warn("Failed to record cron audit log:", e.message));
}
