import { ImageResponse } from "next/og";
import { getLaunchpadOgData } from "@/lib/app-data";
import { isLaunchpadSlug } from "@/lib/contracts";
import { TrenchShareCard } from "@/components/TrenchReportView";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  if (!isLaunchpadSlug(slug))
    return new Response("Launchpad not found", { status: 404 });
  const data = await getLaunchpadOgData(slug);
  if (!data) return new Response("Launchpad data not found", { status: 404 });
  return new ImageResponse(
    <TrenchShareCard
      summary={data.trenchSummary}
      launchpad={data.launchpad.shortName}
      date={data.asOfDate}
    />,
    { width: 1200, height: 630 },
  );
}
