import { ImageResponse } from "next/og";
import {
  OG_CACHE_HEADERS,
  TokenAutopsyOgCard,
} from "@/components/og/TrenchOgCards";
import { getTokenPageData } from "@/lib/app-data";
import { isValidSolanaAddress } from "@/lib/contracts";

export const runtime = "nodejs";
export const revalidate = 604800;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ address: string }> },
) {
  const { address } = await params;
  if (!isValidSolanaAddress(address)) {
    return new Response("Invalid Solana token address", { status: 400 });
  }
  const data = await getTokenPageData(address);
  if (!data) {
    return new Response("Token data not found", { status: 404 });
  }
  return new ImageResponse(<TokenAutopsyOgCard data={data} />, {
    width: 1200,
    height: 630,
    headers: OG_CACHE_HEADERS,
  });
}
