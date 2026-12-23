import { NextRequest, NextResponse } from "next/server";
import { isValidSolanaAddress } from "@/lib/contracts";
import { getStorage } from "@/lib/storage";
import { isX4o2Configured, resolveX4o2FomoHandle } from "@/lib/x4o2/client";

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
  const [token, tokens, handleIdentity] = await Promise.all([
    isSolanaAddress ? storage.getTokenPool(query) : null,
    storage.searchTokens ? storage.searchTokens(query, 10) : [],
    !isSolanaAddress &&
    isX4o2Configured() &&
    (query.startsWith("@") || /^[a-zA-Z0-9_.-]{3,32}$/.test(query))
      ? resolveX4o2FomoHandle(query).catch(() => null)
      : null,
  ]);
  const tokenMatch = token
    ? {
        tokenAddress: token.tokenAddress,
        symbol: token.symbol,
        name: token.name,
        launchpadSlug: token.launchpadSlug,
      }
    : null;

  return NextResponse.json(
    {
      query,
      isSolanaAddress,
      walletRoute: isSolanaAddress
        ? `/wallet/${query}`
        : handleIdentity
          ? `/wallet/${handleIdentity.walletAddress}`
          : null,
      resolvedTrader: handleIdentity
        ? {
            handle: handleIdentity.handle,
            walletAddress: handleIdentity.walletAddress,
            source: handleIdentity.source,
            rank: handleIdentity.rank,
          }
        : null,
      tokenMatch,
      tokens,
    },
    { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } },
  );
}
