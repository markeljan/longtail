import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { invalidateAppDataCache } from "@/lib/app-data";
import { runSync } from "../../../../../scripts/sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  const authHeader = request.headers.get("authorization") ?? "";

  if (!secret || authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const summary = await runSync({
      rescoreOnly: false,
      fromFixtures: false,
      enrichLimit: 40,
      apiBudgetMs: 90_000,
    });
    invalidateAppDataCache();
    revalidatePath("/");
    revalidatePath("/wrapped/daily");
    revalidatePath("/wrapped/weekly");
    revalidatePath("/wrapped/monthly");
    revalidatePath("/traders");
    revalidatePath("/sitemap.xml");
    return NextResponse.json({
      ok: summary.status !== "error",
      tier: summary.tier,
      status: summary.status,
      tokensSynced: summary.tokensSynced,
      ohlcvPoolsSynced: summary.ohlcvPoolsSynced,
      tokenInfosSynced: summary.tokenInfosSynced,
      launchpadsCovered: summary.launchpadsCovered.length,
      outcomes: summary.outcomeCounts,
    });
  } catch {
    return NextResponse.json({ ok: false, error: "Unexpected sync failure" }, { status: 500 });
  }
}
