import { ImageResponse } from "next/og";
import {
  OG_CACHE_HEADERS,
  TraderBoardOgCard,
} from "@/components/og/TrenchOgCards";
import { getTraderBoardData } from "@/lib/app-data";
import { isWrappedPeriod } from "@/lib/contracts";

export const runtime = "nodejs";
export const revalidate = 21600;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ period: string }> },
) {
  const { period } = await params;
  if (!isWrappedPeriod(period)) {
    return new Response("Invalid Wrapped period", { status: 400 });
  }
  const board = await getTraderBoardData(period);
  return new ImageResponse(
    <TraderBoardOgCard period={period} board={board} />,
    { width: 1200, height: 630, headers: OG_CACHE_HEADERS },
  );
}
