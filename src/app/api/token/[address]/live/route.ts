import { NextResponse } from "next/server";
import { createCoinGeckoClient } from "@/lib/coingecko";
import {
  isValidSolanaAddress,
  type PoolTradeEntry,
  type X4o2TraderIdentity,
} from "@/lib/contracts";
import { getStorage } from "@/lib/storage";
import {
  fetchX4o2LeaderboardWallets,
  fetchX4o2PumpUsersBatch,
} from "@/lib/x4o2/client";

export const dynamic = "force-dynamic";

interface CachedLivePayload {
  tokenAddress: string;
  poolAddress: string;
  fetchedAt: string;
  trades: PoolTradeEntry[];
  cachedAtMs: number;
}

const LIVE_TRADES_TTL_MS = 300_000;
const liveCache = new Map<string, CachedLivePayload>();

export async function GET(
  req: Request,
  context: { params: Promise<{ address: string }> },
) {
  const { address } = await context.params;
  const cleanAddr = address.trim();
  if (!isValidSolanaAddress(cleanAddr)) {
    return NextResponse.json(
      { error: "Invalid Solana token address" },
      { status: 400 },
    );
  }
  const url = new URL(req.url);
  const queryPool = url.searchParams.get("pool")?.trim() ?? "";

  const cached = liveCache.get(cleanAddr);
  if (cached && Date.now() - cached.cachedAtMs < LIVE_TRADES_TTL_MS) {
    return NextResponse.json(
      {
        tokenAddress: cached.tokenAddress,
        poolAddress: cached.poolAddress,
        fetchedAt: cached.fetchedAt,
        trades: cached.trades,
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
        },
      },
    );
  }

  try {
    // The token page already supplies its validated pool; avoid opening the DB
    // just to refresh recent CoinGecko trades. Resolve the pool only when absent.
    const poolAddress = isValidSolanaAddress(queryPool)
      ? queryPool
      : (await getStorage().getTokenPool(cleanAddr))?.poolAddress ?? null;

    const client = createCoinGeckoClient();

    if (!poolAddress) {
      return NextResponse.json({
        tokenAddress: cleanAddr,
        poolAddress: null,
        fetchedAt: new Date().toISOString(),
        trades: [],
      });
    }

    const rawTrades = await client
      .fetchPoolTrades(poolAddress)
      .catch(() => [] as PoolTradeEntry[]);
    const topTrades = rawTrades
      .filter((t) => !t.isAnomalous)
      .slice(0, 80);

    const uniqueWallets = [
      ...new Set(topTrades.map((t) => t.walletAddress).filter(isValidSolanaAddress)),
    ].slice(0, 100);

    const [pumpMap, fomoWeekly] = await Promise.all([
      fetchX4o2PumpUsersBatch(uniqueWallets).catch(
        () => new Map<string, X4o2TraderIdentity>(),
      ),
      fetchX4o2LeaderboardWallets("weekly").catch(() => []),
    ]);
    const fomoMap = new Map(fomoWeekly.map((x) => [x.walletAddress, x]));

    const trades: PoolTradeEntry[] = topTrades.map((t) => ({
      ...t,
      x4o2Identity:
        pumpMap.get(t.walletAddress) ?? fomoMap.get(t.walletAddress) ?? null,
    }));

    const payload: CachedLivePayload = {
      tokenAddress: cleanAddr,
      poolAddress,
      fetchedAt: new Date().toISOString(),
      trades,
      cachedAtMs: Date.now(),
    };

    if (liveCache.size > 60) {
      const oldest = liveCache.keys().next().value;
      if (oldest) liveCache.delete(oldest);
    }
    liveCache.set(cleanAddr, payload);

    return NextResponse.json(
      {
        tokenAddress: payload.tokenAddress,
        poolAddress: payload.poolAddress,
        fetchedAt: payload.fetchedAt,
        trades: payload.trades,
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
        },
      },
    );
  } catch {
    return NextResponse.json({
      tokenAddress: cleanAddr,
      poolAddress: null,
      fetchedAt: new Date().toISOString(),
      trades: [],
    });
  }
}
