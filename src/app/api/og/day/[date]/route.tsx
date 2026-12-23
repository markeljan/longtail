import { ImageResponse } from "next/og";
import {
  MarketWrappedOgCard,
  OG_CACHE_HEADERS,
} from "@/components/og/TrenchOgCards";
import { getMarketDayData } from "@/lib/app-data";
import { isIsoDay } from "@/lib/contracts";

export const runtime = "nodejs";
export const revalidate = 604800;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ date: string }> },
) {
  const { date } = await params;
  if (!isIsoDay(date)) {
    return new Response("Invalid UTC date", { status: 400 });
  }
  const data = await getMarketDayData(date);
  if (!data) {
    return new Response("Day not indexed", { status: 404 });
  }
  return new ImageResponse(<MarketWrappedOgCard data={data} />, {
    width: 1200,
    height: 630,
    headers: OG_CACHE_HEADERS,
  });
}
