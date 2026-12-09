import { ImageResponse } from "next/og";
import {
  OG_CACHE_HEADERS,
  WalletWrappedOgCard,
} from "@/components/og/TrenchOgCards";
import { getWalletWrappedData } from "@/lib/app-data";
import { isValidSolanaAddress, isWrappedPeriod } from "@/lib/contracts";

export const runtime = "nodejs";
export const revalidate = 21600;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ address: string }> },
) {
  const { address } = await params;
  if (!isValidSolanaAddress(address)) {
    return new Response("Invalid Solana wallet address", { status: 400 });
  }
  const url = new URL(request.url);
  const rawPeriod = url.searchParams.get("period") ?? "weekly";
  const period = isWrappedPeriod(rawPeriod) ? rawPeriod : "weekly";

  const data = await getWalletWrappedData(address, period);
  return new ImageResponse(
    <WalletWrappedOgCard
      walletAddress={address}
      period={period}
      data={data}
    />,
    { width: 1200, height: 630, headers: OG_CACHE_HEADERS },
  );
}
