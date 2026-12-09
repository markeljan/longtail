import { ImageResponse } from "next/og";
import { getCohortOgData } from "@/lib/app-data";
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
  { params }: { params: Promise<{ cohort: string }> },
) {
  const { cohort } = await params;
  if (cohort !== "latest" && !/^\d{4}-\d{2}-\d{2}$/.test(cohort))
    return new Response("Invalid cohort key", { status: 400 });
  const data = await getCohortOgData(cohort);
  return new ImageResponse(
    <TrenchShareCard summary={data?.trenchSummary} date={data?.asOfDate} />,
    { width: 1200, height: 630, headers: OG_CACHE_HEADERS },
  );
}
