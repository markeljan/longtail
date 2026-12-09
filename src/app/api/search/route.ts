import { NextRequest, NextResponse } from "next/server";
import { isValidSolanaAddress } from "@/lib/contracts";
import { getStorage } from "@/lib/storage";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const rawQuery = request.nextUrl.searchParams.get("q") ?? "";
  const query = rawQuery.trim();
  if (!query || rawQuery.length > 64) {
    return NextResponse.json(
      { error: "q must be between 1 and 64 characters" },
      { status: 400 },
    );
  }

  const storage = getStorage();
  const isSolanaAddress = isValidSolanaAddress(query);
  const [token, tokens] = await Promise.all([
    isSolanaAddress ? storage.getTokenPool(query) : null,
    storage.searchTokens(query, 10),
  ]);
  const tokenMatch = token ? {
    tokenAddress: token.tokenAddress,
    symbol: token.symbol,
    name: token.name,
    launchpadSlug: token.launchpadSlug,
  } : null;

  return NextResponse.json(
    {
      query,
      isSolanaAddress,
      walletRoute: isSolanaAddress ? `/wallet/${query}` : null,
      tokenMatch,
      tokens,
    },
    { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } },
  );
}
