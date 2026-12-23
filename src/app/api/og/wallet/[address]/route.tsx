import { ImageResponse } from "next/og";
import {
  OG_CACHE_HEADERS,
  WalletWrappedOgCard,
} from "@/components/og/TrenchOgCards";
import { getWalletWrappedData } from "@/lib/app-data";
import { isIsoDay, isValidSolanaAddress } from "@/lib/contracts";

export const runtime = "nodejs";
export const revalidate = 604800;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ address: string }> },
) {
  const { address } = await params;
  if (!isValidSolanaAddress(address)) {
    return new Response("Invalid Solana wallet address", { status: 400 });
  }
  const url = new URL(request.url);
  const rawDay = url.searchParams.get("day");
  const day = rawDay && isIsoDay(rawDay) ? rawDay : null;

  const data = await getWalletWrappedData(address, "daily", day);
  return new ImageResponse(
    <WalletWrappedOgCard
      walletAddress={address}
      period="daily"
      data={data}
    />,
    { width: 1200, height: 630, headers: OG_CACHE_HEADERS },
  );
}
