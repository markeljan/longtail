import { ImageResponse } from "next/og";
import { getLaunchpadOgData } from "@/lib/app-data";
import { isLaunchpadSlug } from "@/lib/contracts";
import { TrenchShareCard } from "@/components/TrenchReportView";

export const runtime = "nodejs";
export const revalidate = 21600;

const OG_CACHE_HEADERS = {
  "Cache-Control":
    "public, max-age=300, s-maxage=21600, stale-while-revalidate=86400",
  "CDN-Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400",
};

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
    { width: 1200, height: 630, headers: OG_CACHE_HEADERS },
  );
}
