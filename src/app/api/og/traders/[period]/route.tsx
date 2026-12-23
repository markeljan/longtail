import { ImageResponse } from "next/og";
import {
  OG_CACHE_HEADERS,
  TraderBoardOgCard,
} from "@/components/og/TrenchOgCards";
import { getTraderBoardByDay } from "@/lib/app-data";
import { isIsoDay } from "@/lib/contracts";

export const runtime = "nodejs";
export const revalidate = 604800;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const rawDay = url.searchParams.get("day");
  const day = rawDay && isIsoDay(rawDay) ? rawDay : null;
  const board = await getTraderBoardByDay(day);
  return new ImageResponse(
    <TraderBoardOgCard period="daily" board={board} />,
    { width: 1200, height: 630, headers: OG_CACHE_HEADERS },
  );
}
