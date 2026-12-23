import { ImageResponse } from "next/og";
import {
  OG_CACHE_HEADERS,
  TrenchCohortOgCard,
} from "@/components/og/TrenchOgCards";
import { getCohortOgData } from "@/lib/app-data";

export const runtime = "nodejs";
export const revalidate = 604800;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ cohort: string }> },
) {
  const { cohort } = await params;
  if (cohort !== "latest" && !/^\d{4}-\d{2}-\d{2}$/.test(cohort))
    return new Response("Invalid cohort key", { status: 400 });
  const data = await getCohortOgData(cohort);
  return new ImageResponse(
    <TrenchCohortOgCard summary={data?.trenchSummary} date={data?.asOfDate} />,
    { width: 1200, height: 630, headers: OG_CACHE_HEADERS },
  );
}
