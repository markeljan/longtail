import "server-only";

import { cache } from "react";
import { demoDataCache } from "./demo-cache";
import { collectSnapshotPages } from "./snapshot-pages";
import { createCoinGeckoClient, detectApiTier } from "./coingecko";
import {
  LAUNCHPAD_BY_SLUG,
  type CohortOgData,
  type DashboardPageData,
  type FeaturedTokenSpotlight,
  type FeaturedTradeChartReceipt,
  type HolderChartPoint,
  type LaunchpadLeaderboardRow,
  type LaunchpadOgData,
  type LaunchpadPageData,
  type LaunchpadSlug,
  type MarketWrappedData,
  type MatchedTokenTradeSummary,
  type OhlcvCandle,
  type OnchainCategoryEntry,
  type ReadyDayEntry,
  type ScoringFormulaSpec,
  type SolMarketChart,
  type SyncRunRecord,
  type TokenDirectoryEntry,
  type TokenPageData,
  type TokenTopTraderEntry,
  type TokenWithOutcome,
  type TraderBoardSnapshot,
  type TrenchMapNode,
  type WalletTradeRecord,
  type WalletWrappedData,
  type WrappedPeriod,
  type X4o2TraderIdentity,
  buildTierCapabilityReport,
  formatIsoDayLabel,
  isIsoDay,
  isValidSolanaAddress,
} from "./contracts";
import {
  ALL_TRENCHES_SCOPE_LABEL,
  SCORING_FORMULA_SPEC,
  buildCohortSeries,
  buildCopycatSwarms,
  buildLaunchpadLeaderboard,
  buildLaunchpadTrenchRows,
  buildTrenchDaySummary,
  classifyTrenchTokens,
  computeMedian,
  computeSurvivalHorizonStat,
  generateWeeklyInsightNote,
  summarizeOverallOutcomeCounts,
  type TrenchToken,
} from "./scoring";
import { getStorage, isPostgresConfigured } from "./storage";
import {
  WRAPPED_PERIOD_LABELS,
  buildTraderBoardSnapshot,
  buildWalletWrappedData,
  filterTokensByWrappedPeriod,
  getWrappedWindow,
  isZeroBuyInsider,
  type TokenMetadataEntry,
  type TraderBoardTokenEntry,
} from "./wrapped";
import {
  fetchX4o2LeaderboardWallets,
  fetchX4o2PumpLeaderboard,
  fetchX4o2PumpUsersBatch,
  fetchX4o2TraderIdentity,
} from "./x4o2/client";

const CORE_SNAPSHOT_TTL_MS = 5 * 60_000;
const TRADER_BOARD_TTL_MS = 5 * 60_000;
const WALLET_WRAPPED_TTL_MS = 60 * 60_000;
const MAX_WALLET_CACHE_ENTRIES = 60;
const MAX_WALLET_TRADE_PAGES = 4;

interface CoreSnapshot {
  latestSync: SyncRunRecord | null;
  tokens: TokenWithOutcome[];
  dailyCandleCountByPool: Map<string, number>;
  solPriceUsd: number | null;
  solChart: SolMarketChart | null;
  onchainCategories: OnchainCategoryEntry[];
  fetchedAtMs: number;
}

let cachedCoreSnapshot: CoreSnapshot | null = null;
let inflightCoreSnapshot: Promise<CoreSnapshot> | null = null;

const traderBoardCache = new Map<
  string,
  { data: TraderBoardSnapshot; fetchedAtMs: number }
>();
const walletWrappedCache = new Map<
  string,
  { data: WalletWrappedData; fetchedAtMs: number }
>();
const inflightWalletWrapped = new Map<string, Promise<WalletWrappedData | null>>();

export function invalidateAppDataCache(): void {
  cachedCoreSnapshot = null;
  inflightCoreSnapshot = null;
  traderBoardCache.clear();
  walletWrappedCache.clear();
  inflightWalletWrapped.clear();
}

// Only public market-data reads are shared; wallet-specific computations stay
// outside this cache. Each storage method already initializes itself on a miss.
const cachedReads = {
  getTokenPool: demoDataCache("token-pool", (address: string) => getStorage().getTokenPool(address)),
  getTokenWithOutcome: demoDataCache("token-outcome", (address: string) => getStorage().getTokenWithOutcome(address)),
  getOhlcvCandles: demoDataCache("ohlcv", (pool: string, timeframe: "day" | "hour") => getStorage().getOhlcvCandles(pool, timeframe)),
  getSnapshots: demoDataCache("token-snapshots", (address: string) => getStorage().getSnapshots(address)),
  getTokenHoldersChart: demoDataCache("holders-chart", (address: string, days: "7" | "30" | "max") => getStorage().getTokenHoldersChart(address, days)),
  getTokenTopTraders: demoDataCache("top-traders", (address: string) => getStorage().getTokenTopTraders(address)),
};

async function getReadyStorage() {
  const storage = getStorage();
  if (process.env.NODE_ENV !== "production" || !isPostgresConfigured()) return storage;
  return new Proxy(storage, {
    get(target, property) {
      if (typeof property === "string" && Object.hasOwn(cachedReads, property)) {
        return cachedReads[property as keyof typeof cachedReads];
      }
      const value = Reflect.get(target, property);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

function parseJsonSafe<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

async function resolveSolPriceUsd(
  storage: Awaited<ReturnType<typeof getReadyStorage>>,
  syncSolPrice: number | null | undefined,
): Promise<number | null> {
  if (typeof syncSolPrice === "number" && Number.isFinite(syncSolPrice)) {
    return syncSolPrice;
  }
  const meta = await storage.getMetadata("sol_price_usd");
  if (!meta) return null;
  const parsed = Number(meta);
  return Number.isFinite(parsed) ? parsed : null;
}

// Limit each persistent cache entry; the complete token index can exceed the
// platform's per-item size limit. Stable DB ordering makes offset pages deterministic
// while ingest is paused. Keep a full ordered index (no sampling or invented data).
const TOKEN_READ_PAGE_SIZE = 50;
const cachedTokenPage = demoDataCache("core-token-page", async (offset: number) => {
  const storage = await getReadyStorage();
  return storage.listTokensWithOutcomes({ limit: TOKEN_READ_PAGE_SIZE, offset });
});
const cachedCoreMetadata = demoDataCache("core-metadata", async () => {
  const storage = await getReadyStorage();
  const [latestSync, counts, solChartRaw, categoriesRaw] = await Promise.all([
    storage.getLatestSyncRun(),
    storage.countOhlcvCandlesByPool("day"),
    storage.getMetadata("sol_market_chart_30d"),
    storage.getMetadata("onchain_categories"),
  ]);
  return {
    latestSync,
    counts: [...counts.entries()],
    solPriceUsd: await resolveSolPriceUsd(storage, latestSync?.solPriceUsd),
    solChartRaw,
    categoriesRaw,
  };
});

async function listSnapshotTokens(): Promise<TokenWithOutcome[]> {
  if (process.env.NODE_ENV !== "production" || !isPostgresConfigured()) {
    return (await getReadyStorage()).listTokensWithOutcomes();
  }
  return collectSnapshotPages(TOKEN_READ_PAGE_SIZE, cachedTokenPage);
}

async function loadCoreSnapshot(): Promise<CoreSnapshot> {
  const useMemoryTtl =
    process.env.NODE_ENV === "production" || isPostgresConfigured();
  const now = Date.now();
  if (
    useMemoryTtl &&
    cachedCoreSnapshot &&
    now - cachedCoreSnapshot.fetchedAtMs < CORE_SNAPSHOT_TTL_MS
  ) {
    return cachedCoreSnapshot;
  }
  if (inflightCoreSnapshot) {
    return inflightCoreSnapshot;
  }
  inflightCoreSnapshot = (async () => {
    const [metadata, tokens] = await Promise.all([
      cachedCoreMetadata(),
      listSnapshotTokens(),
    ]);
    const { latestSync, solPriceUsd, solChartRaw, categoriesRaw } = metadata;
    const dailyCandleCountByPool = new Map(metadata.counts);
    const solChart = parseJsonSafe<SolMarketChart>(solChartRaw);
    const onchainCategories =
      parseJsonSafe<OnchainCategoryEntry[]>(categoriesRaw) ?? [];

    const snapshot: CoreSnapshot = {
      latestSync,
      tokens,
      dailyCandleCountByPool,
      solPriceUsd,
      solChart,
      onchainCategories,
      fetchedAtMs: Date.now(),
    };
    if (useMemoryTtl) {
      cachedCoreSnapshot = snapshot;
    }
    return snapshot;
  })().finally(() => {
    inflightCoreSnapshot = null;
  });
  return inflightCoreSnapshot;
}

export async function getSitemapTokens(
  limit = 80,
): Promise<Array<{ tokenAddress: string; snapshotAt: string | null }>> {
  const { tokens } = await loadCoreSnapshot();
  return tokens.slice(0, limit).map((t) => ({
    tokenAddress: t.tokenAddress,
    snapshotAt: t.snapshotAt ?? null,
  }));
}

function toTokenDirectory(
  trenchTokens: readonly TrenchToken[],
): TokenDirectoryEntry[] {
  return [...trenchTokens]
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.reserveUsd - a.reserveUsd;
    })
    .map((t) => ({
      tokenAddress: t.tokenAddress,
      symbol: t.symbol,
      name: t.name,
      launchpadSlug: t.launchpadSlug,
      outcomeClass: t.outcomeClass,
      verdict: t.verdict,
      score: t.score,
      reserveUsd: t.reserveUsd,
    }));
}

export function getScoringFormulaSpec(): ScoringFormulaSpec {
  return SCORING_FORMULA_SPEC;
}

export const getDashboardData = cache(
  async (): Promise<DashboardPageData> => {
    const { latestSync, tokens, dailyCandleCountByPool, solPriceUsd } =
      await loadCoreSnapshot();

    const tier = detectApiTier();
    const tierReport = buildTierCapabilityReport(tier);
    const asOfIso =
      latestSync?.finishedAt ??
      (tokens.length > 0 ? tokens[0].snapshotAt : null);

    const outcomes = tokens.map((t) => t.outcome);
    const overallOutcomeCounts = summarizeOverallOutcomeCounts(tokens);
    const overallSurvival1d = computeSurvivalHorizonStat(outcomes, "1d");
    const overallSurvival7d = computeSurvivalHorizonStat(outcomes, "7d");
    const overallSurvival30d = computeSurvivalHorizonStat(outcomes, "30d");
    const overallMedianScore = computeMedian(outcomes.map((o) => o.score));

    const leaderboard = buildLaunchpadLeaderboard(tokens);
    const weeklyCohorts = buildCohortSeries(tokens, { granularity: "week" });
    const dailyCohorts = buildCohortSeries(tokens, { granularity: "day" });

    const weeklyNote = generateWeeklyInsightNote({
      tokens,
      leaderboard,
      weeklyCohorts,
      tierReport,
      solPriceUsd,
      asOfIso: asOfIso ?? new Date().toISOString(),
    });

    const trenchTokens = classifyTrenchTokens(tokens, asOfIso, {
      dailyCandleCountByPool,
    });
    const copycatSwarms = buildCopycatSwarms(trenchTokens);
    const launchpadTrenchRows = buildLaunchpadTrenchRows(trenchTokens);
    const trenchSummary = buildTrenchDaySummary(trenchTokens, {
      scopeLabel: ALL_TRENCHES_SCOPE_LABEL,
      asOfIso,
    });

    const topThrivingTokens = tokens
      .filter((t) => t.outcome.outcomeClass === "thriving")
      .sort((a, b) => {
        if (b.outcome.score !== a.outcome.score) {
          return b.outcome.score - a.outcome.score;
        }
        return b.reserveUsd - a.reserveUsd;
      })
      .slice(0, 6);

    const notableDeadTokens = tokens
      .filter((t) => t.outcome.outcomeClass === "dead")
      .sort((a, b) => {
        const aPeak = a.outcome.peakValuationUsd ?? a.effectiveValuationUsd ?? 0;
        const bPeak = b.outcome.peakValuationUsd ?? b.effectiveValuationUsd ?? 0;
        if (bPeak !== aPeak) return bPeak - aPeak;
        return b.volume24hUsd - a.volume24hUsd;
      })
      .slice(0, 6);

    return {
      asOfIso,
      solPriceUsd,
      tierReport,
      latestSync,
      totalTokens: tokens.length,
      activeLaunchpadCount: leaderboard.length,
      overallOutcomeCounts,
      overallSurvival1d,
      overallSurvival7d,
      overallSurvival30d,
      overallMedianScore,
      leaderboard,
      weeklyCohorts,
      dailyCohorts,
      formulaSpec: SCORING_FORMULA_SPEC,
      weeklyNote,
      topThrivingTokens,
      notableDeadTokens,
      tokenDirectory: toTokenDirectory(trenchTokens),
      trenchTokens,
      trenchSummary,
      copycatSwarms,
      launchpadTrenchRows,
    };
  },
);

function emptyLeaderboardRow(slug: LaunchpadSlug): LaunchpadLeaderboardRow {
  const lp = LAUNCHPAD_BY_SLUG[slug];
  return {
    launchpadSlug: slug,
    launchpadName: lp.name,
    shortName: lp.shortName,
    venueType: lp.venueType,
    accentColor: lp.accentColor,
    totalTokens: 0,
    survival1d: { eligibleCount: 0, survivedCount: 0, ratePct: null },
    survival7d: { eligibleCount: 0, survivedCount: 0, ratePct: null },
    survival30d: { eligibleCount: 0, survivedCount: 0, ratePct: null },
    medianScore: null,
    medianOutcomeClass: null,
    outcomeCounts: { dead: 0, zombie: 0, surviving: 0, thriving: 0 },
    milestoneShare100kPct: null,
    milestoneShare1mPct: null,
    milestoneShare10mPct: null,
    medianDaysToDeath: null,
    medianReserveUsd: null,
    medianVolume24hUsd: null,
    graduationRatePct: null,
    graduationSampleCount: 0,
  };
}

export const getLaunchpadPageData = cache(
  async (slug: LaunchpadSlug): Promise<LaunchpadPageData | null> => {
    const launchpad = LAUNCHPAD_BY_SLUG[slug];
    if (!launchpad) return null;

    const {
      latestSync,
      tokens: allTokens,
      dailyCandleCountByPool,
      solPriceUsd,
    } = await loadCoreSnapshot();

    const tokens = allTokens.filter((t) => t.launchpadSlug === slug);
    const tier = detectApiTier();
    const tierReport = buildTierCapabilityReport(tier);
    const asOfIso =
      latestSync?.finishedAt ??
      (tokens.length > 0 ? tokens[0].snapshotAt : null);

    const board = buildLaunchpadLeaderboard(tokens);
    const summary =
      board.find((row) => row.launchpadSlug === slug) ??
      emptyLeaderboardRow(slug);

    const weeklyCohorts = buildCohortSeries(tokens, {
      granularity: "week",
      launchpadSlug: slug,
    });
    const dailyCohorts = buildCohortSeries(tokens, {
      granularity: "day",
      launchpadSlug: slug,
    });

    const allTrenchTokens = classifyTrenchTokens(allTokens, asOfIso, {
      dailyCandleCountByPool,
    });
    const sectorTrenchTokens = allTrenchTokens.filter(
      (t) => t.launchpadSlug === slug,
    );
    const copycatSwarms = buildCopycatSwarms(sectorTrenchTokens);
    const trenchSummary = buildTrenchDaySummary(sectorTrenchTokens, {
      scopeLabel: launchpad.name,
      asOfIso,
    });

    const sortedTokens = [...tokens].sort((a, b) => {
      if (b.outcome.score !== a.outcome.score) {
        return b.outcome.score - a.outcome.score;
      }
      return b.reserveUsd - a.reserveUsd;
    });

    return {
      launchpad,
      asOfIso,
      solPriceUsd,
      tierReport,
      summary,
      weeklyCohorts,
      dailyCohorts,
      tokens: sortedTokens,
      trenchTokens: sectorTrenchTokens,
      trenchSummary,
      copycatSwarms,
      formulaSpec: SCORING_FORMULA_SPEC,
      tokenDirectory: [],
    };
  },
);

export const getTokenPageData = cache(
  async (address: string): Promise<TokenPageData | null> => {
    const {
      latestSync,
      tokens: allTokens,
      dailyCandleCountByPool,
      solPriceUsd,
    } = await loadCoreSnapshot();
    const storage = await getReadyStorage();
    const token =
      allTokens.find((t) => t.tokenAddress === address) ??
      (await storage.getTokenWithOutcome(address));
    if (!token) return null;

    const launchpad = LAUNCHPAD_BY_SLUG[token.launchpadSlug];
    if (!launchpad) return null;

    const [
      initialDailyOhlcv,
      initialHourlyOhlcv,
      snapshots,
      initialHoldersRow,
      initialTradersRow,
    ] = await Promise.all([
      storage.getOhlcvCandles(token.poolAddress, "day"),
      storage.getOhlcvCandles(token.poolAddress, "hour"),
      storage.getSnapshots(token.tokenAddress),
      storage.getTokenHoldersChart?.(token.tokenAddress, "30") ??
        Promise.resolve(null),
      storage.getTokenTopTraders?.(token.tokenAddress) ?? Promise.resolve(null),
    ]);
    let dailyOhlcv = initialDailyOhlcv;
    let hourlyOhlcv = initialHourlyOhlcv;
    let holdersRow = initialHoldersRow;
    let tradersRow = initialTradersRow;

    const tier = detectApiTier();
    const needsDailyOhlcv = dailyOhlcv.length < 2;
    const needsHourlyOhlcv = hourlyOhlcv.length < 4;
    const needsOhlcv = needsDailyOhlcv || needsHourlyOhlcv;
    const needsHoldersChart = tier === "analyst" && !holdersRow;
    const needsTopTraders = tier === "analyst" && !tradersRow;
    const storedHolders = token.securityAndHolders?.topHoldersDetailed ?? null;
    const needsTopHoldersPnl =
      tier === "analyst" &&
      (!storedHolders ||
        storedHolders.length === 0 ||
        storedHolders.every(
          (h) => h.realizedPnlUsd == null && h.unrealizedPnlUsd == null,
        ));

    if (
      needsOhlcv ||
      needsHoldersChart ||
      needsTopTraders ||
      needsTopHoldersPnl
    ) {
      try {
        const client = createCoinGeckoClient();
        const fetchedAt = new Date().toISOString();
        const [
          freshDay,
          freshHour,
          freshHolders,
          freshTraders,
          freshTopHolders,
        ] = await Promise.all([
          needsDailyOhlcv
            ? client
                .fetchPoolOhlcv(token.poolAddress, "day", 90)
                .catch(() => [] as OhlcvCandle[])
            : Promise.resolve(dailyOhlcv),
          needsHourlyOhlcv
            ? client
                .fetchPoolOhlcv(token.poolAddress, "hour", 168)
                .catch(() => [] as OhlcvCandle[])
            : Promise.resolve(hourlyOhlcv),
          needsHoldersChart
            ? client
                .fetchTokenHoldersChart(token.tokenAddress, "30")
                .catch(() => [] as HolderChartPoint[])
            : Promise.resolve(holdersRow?.points ?? []),
          needsTopTraders
            ? client
                .fetchTokenTopTraders(token.tokenAddress, 30)
                .catch(() => [] as TokenTopTraderEntry[])
            : Promise.resolve(tradersRow?.traders ?? []),
          needsTopHoldersPnl
            ? client.fetchTopHolders(token.tokenAddress, 40).catch(() => null)
            : Promise.resolve(null),
        ]);

        const persistOps: Promise<void>[] = [];
        if (needsDailyOhlcv && freshDay.length > 0) {
          dailyOhlcv = freshDay;
          persistOps.push(
            storage.upsertOhlcvCandles(token.poolAddress, "day", freshDay),
          );
        }
        if (needsHourlyOhlcv && freshHour.length > 0) {
          hourlyOhlcv = freshHour;
          persistOps.push(
            storage.upsertOhlcvCandles(token.poolAddress, "hour", freshHour),
          );
        }
        if (
          needsHoldersChart &&
          freshHolders.length > 0 &&
          storage.upsertTokenHoldersChart
        ) {
          holdersRow = { points: freshHolders, fetchedAt };
          persistOps.push(
            storage.upsertTokenHoldersChart(
              token.tokenAddress,
              "30",
              freshHolders,
              fetchedAt,
            ),
          );
        }
        if (
          needsTopTraders &&
          freshTraders.length > 0 &&
          storage.upsertTokenTopTraders
        ) {
          tradersRow = { traders: freshTraders, fetchedAt };
          persistOps.push(
            storage.upsertTokenTopTraders(
              token.tokenAddress,
              freshTraders,
              fetchedAt,
            ),
          );
        }
        if (
          needsTopHoldersPnl &&
          freshTopHolders &&
          freshTopHolders.length > 0 &&
          token.securityAndHolders
        ) {
          token.securityAndHolders = {
            ...token.securityAndHolders,
            topHoldersDetailed: freshTopHolders,
          };
          persistOps.push(storage.upsertTokenPools([token]));
        }
        if (persistOps.length > 0) {
          await Promise.allSettled(persistOps);
        }
      } catch {
        // Keep stored snapshot data cleanly if upstream is transiently unavailable.
      }
    }

    const tierReport = buildTierCapabilityReport(tier);
    const asOfIso = latestSync?.finishedAt ?? token.snapshotAt;

    const updatedCandleMap = new Map(dailyCandleCountByPool);
    if (dailyOhlcv.length > 0) {
      updatedCandleMap.set(token.poolAddress, dailyOhlcv.length);
    }

    const classifyOptions = { dailyCandleCountByPool: updatedCandleMap };
    const allTrenchTokens = classifyTrenchTokens(
      allTokens,
      asOfIso,
      classifyOptions,
    );
    const trenchToken =
      allTrenchTokens.find((t) => t.tokenAddress === token.tokenAddress) ??
      classifyTrenchTokens([token], asOfIso, classifyOptions)[0];

    const cloneSiblings = trenchToken.copyCluster
      ? allTrenchTokens.filter(
          (t) =>
            t.tokenAddress !== trenchToken.tokenAddress &&
            t.copyCluster?.normalizedSymbol ===
              trenchToken.copyCluster?.normalizedSymbol,
        )
      : [];

    const rawTopTraders = tradersRow?.traders ?? [];
    let enrichedTopTraders: TokenTopTraderEntry[] = rawTopTraders;
    if (rawTopTraders.length > 0) {
      const [pumpMap, fomoWeekly] = await Promise.all([
        fetchX4o2PumpUsersBatch(rawTopTraders.map((t) => t.address)).catch(
          () => new Map<string, X4o2TraderIdentity>(),
        ),
        fetchX4o2LeaderboardWallets("weekly").catch(() => []),
      ]);
      const fomoByWallet = new Map(fomoWeekly.map((x) => [x.walletAddress, x]));
      enrichedTopTraders = rawTopTraders.map((t) => ({
        ...t,
        x4o2Identity: pumpMap.get(t.address) ?? fomoByWallet.get(t.address) ?? null,
      }));
    }

    return {
      token,
      trenchToken,
      cloneSiblings,
      launchpad,
      asOfIso,
      solPriceUsd,
      tierReport,
      dailyOhlcv,
      hourlyOhlcv,
      snapshots,
      holdersChart: holdersRow?.points ?? [],
      topTraders: enrichedTopTraders,
      formulaSpec: SCORING_FORMULA_SPEC,
      tokenDirectory: [],
    };
  },
);

export async function getLaunchpadOgData(
  slug: LaunchpadSlug,
): Promise<LaunchpadOgData | null> {
  const page = await getLaunchpadPageData(slug);
  if (!page) return null;
  return {
    launchpad: page.launchpad,
    summary: page.summary,
    trenchSummary: page.trenchSummary,
    asOfDate: page.asOfIso?.slice(0, 10) ?? "No snapshot",
    tier: page.tierReport.tier,
  };
}

export const getCohortOgData = cache(
  async (cohortKey: string): Promise<CohortOgData | null> => {
    const { latestSync, tokens, dailyCandleCountByPool } =
      await loadCoreSnapshot();

    if (tokens.length === 0) return null;

    const asOfIso = latestSync?.finishedAt ?? tokens[0].snapshotAt;
    const weeklyCohorts = buildCohortSeries(tokens, { granularity: "week" });
    const dailyCohorts = buildCohortSeries(tokens, { granularity: "day" });

    const cohort =
      cohortKey === "latest"
        ? (weeklyCohorts[weeklyCohorts.length - 1] ??
          dailyCohorts[dailyCohorts.length - 1] ??
          null)
        : (weeklyCohorts.find((c) => c.cohortKey === cohortKey) ??
          dailyCohorts.find((c) => c.cohortKey === cohortKey) ??
          null);

    if (!cohort) return null;

    const allTrenchTokens = classifyTrenchTokens(tokens, asOfIso, {
      dailyCandleCountByPool,
    });
    const trenchSummary = buildTrenchDaySummary(allTrenchTokens, {
      scopeLabel: ALL_TRENCHES_SCOPE_LABEL,
      asOfIso,
    });
    const trenchRows = buildLaunchpadTrenchRows(allTrenchTokens);
    const trenchBySlug = new Map(trenchRows.map((r) => [r.launchpadSlug, r]));

    const cohortTokens = tokens.filter((t) =>
      cohort.granularity === "week"
        ? t.outcome.cohortWeek === cohort.cohortKey
        : t.outcome.cohortDay === cohort.cohortKey,
    );

    const cohortLeaderboard = buildLaunchpadLeaderboard(cohortTokens);
    const topLaunchpads = cohortLeaderboard.slice(0, 4).map((row) => {
      const tr = trenchBySlug.get(row.launchpadSlug);
      return {
        name: row.shortName,
        tokenCount: tr?.totalTokens ?? row.totalTokens,
        survival7dPct: row.survival7d.ratePct,
        medianScore: row.medianScore,
        survivorsCount: tr?.survivorsCount ?? 0,
        rugsCount: tr?.rugsCount ?? 0,
        survivalRatePct: tr?.survivalRatePct ?? 0,
      };
    });

    const tier = detectApiTier();

    return {
      cohort,
      trenchSummary,
      asOfDate: asOfIso.slice(0, 10),
      tier,
      topLaunchpads,
    };
  },
);

export function computeReadyDays(
  trenchTokens: readonly TrenchToken[],
): ReadyDayEntry[] {
  const byDay = new Map<
    string,
    {
      tokenCount: number;
      survivorsCount: number;
      rugsCount: number;
      copycatsCount: number;
    }
  >();

  for (const t of trenchTokens) {
    const day = t.poolCreatedAt?.slice(0, 10) ?? "";
    if (!isIsoDay(day)) continue;
    const prev = byDay.get(day) ?? {
      tokenCount: 0,
      survivorsCount: 0,
      rugsCount: 0,
      copycatsCount: 0,
    };
    prev.tokenCount += 1;
    if (t.verdict === "survivor") prev.survivorsCount += 1;
    else if (t.verdict === "rug") prev.rugsCount += 1;
    else if (t.verdict === "copycat") prev.copycatsCount += 1;
    byDay.set(day, prev);
  }

  const allEntries: ReadyDayEntry[] = [...byDay.entries()]
    .map(([date, counts]) => ({ date, ...counts }))
    .sort((a, b) => a.date.localeCompare(b.date));

  if (allEntries.length === 0) return [];

  const maxCount = Math.max(...allEntries.map((e) => e.tokenCount));
  // Full live index days have 50+ tracked launches; compact fixture DBs fall back cleanly.
  const minThreshold = maxCount >= 50 ? 50 : maxCount >= 5 ? 5 : 1;
  return allEntries.filter((e) => e.tokenCount >= minThreshold);
}

export const getReadyDays = cache(async (): Promise<ReadyDayEntry[]> => {
  const { latestSync, tokens, dailyCandleCountByPool } =
    await loadCoreSnapshot();
  if (tokens.length === 0) return [];
  const asOfIso = latestSync?.finishedAt ?? tokens[0].snapshotAt;
  const allTrenchTokens = classifyTrenchTokens(tokens, asOfIso, {
    dailyCandleCountByPool,
  });
  return computeReadyDays(allTrenchTokens);
});

export const getTraderBoardByDay = cache(
  async (requestedDay?: string | null): Promise<TraderBoardSnapshot | null> => {
    const { latestSync, tokens, dailyCandleCountByPool } =
      await loadCoreSnapshot();
    if (tokens.length === 0) return null;

    const asOfIso =
      latestSync?.finishedAt ?? tokens[0].snapshotAt ?? new Date().toISOString();
    const allTrenchTokens = classifyTrenchTokens(tokens, asOfIso, {
      dailyCandleCountByPool,
    });
    const readyDays = computeReadyDays(allTrenchTokens);
    const latestDay = readyDays[readyDays.length - 1]?.date ?? asOfIso.slice(0, 10);
    const selectedDay =
      requestedDay && readyDays.some((d) => d.date === requestedDay)
        ? requestedDay
        : latestDay;

    const cacheKey = `day:${selectedDay}`;
    const useMemoryTtl =
      process.env.NODE_ENV === "production" || isPostgresConfigured();
    const cached = traderBoardCache.get(cacheKey);
    if (
      useMemoryTtl &&
      cached &&
      Date.now() - cached.fetchedAtMs < TRADER_BOARD_TTL_MS
    ) {
      return cached.data;
    }

    const storage = await getReadyStorage();
    // Prioritize tokens launched on selectedDay; supplement with high-volume tokens if that day's pool traders are still hydrating.
    const dayRawTokens = tokens.filter(
      (t) => (t.outcome.cohortDay || t.poolCreatedAt.slice(0, 10)) === selectedDay,
    );
    const primaryPool = dayRawTokens.length >= 12 ? dayRawTokens : tokens;
    const byVolume = [...primaryPool]
      .sort((a, b) => b.volume24hUsd - a.volume24hUsd)
      .slice(0, 20);
    const byReserve = [...primaryPool]
      .sort((a, b) => b.reserveUsd - a.reserveUsd)
      .slice(0, 16);
    const fallbackVolume = [...tokens]
      .sort((a, b) => b.volume24hUsd - a.volume24hUsd)
      .slice(0, 14);

    const seen = new Set<string>();
    const seedCandidates: TokenWithOutcome[] = [];
    for (const t of [...byVolume, ...byReserve, ...fallbackVolume]) {
      if (seen.has(t.tokenAddress)) continue;
      seen.add(t.tokenAddress);
      seedCandidates.push(t);
      if (seedCandidates.length >= 34) break;
    }

    const [traderResults, x4o2Identities] = await Promise.all([
      Promise.all(
        seedCandidates.map(async (t) => {
          const row = await storage.getTokenTopTraders?.(t.tokenAddress);
          return {
            token: t,
            traders: row?.traders ?? [],
          };
        }),
      ),
      fetchX4o2LeaderboardWallets("daily").catch(() => [] as X4o2TraderIdentity[]),
    ]);

    const tokenEntries: TraderBoardTokenEntry[] = [];
    for (const item of traderResults) {
      const holders = item.token.securityAndHolders?.topHoldersDetailed ?? [];
      if (item.traders.length === 0 && holders.length === 0) continue;
      tokenEntries.push({
        tokenAddress: item.token.tokenAddress,
        symbol: item.token.symbol,
        traders: item.traders,
        topHolders: holders,
      });
    }

    const x4o2ByWallet = new Map<string, X4o2TraderIdentity>(
      x4o2Identities.map((id) => [id.walletAddress, id]),
    );
    const candidateWallets = new Set<string>();
    for (const entry of tokenEntries) {
      for (const tr of entry.traders) candidateWallets.add(tr.address);
      for (const h of entry.topHolders ?? []) candidateWallets.add(h.address);
    }
    const pumpIdentities = await fetchX4o2PumpUsersBatch([
      ...candidateWallets,
    ]).catch(() => new Map<string, X4o2TraderIdentity>());
    for (const [wallet, identity] of pumpIdentities) {
      if (!x4o2ByWallet.has(wallet)) {
        x4o2ByWallet.set(wallet, identity);
      }
    }

    const dayLabel = formatIsoDayLabel(selectedDay);
    const isToday = selectedDay === latestDay;
    const baseSnapshot = buildTraderBoardSnapshot({
      period: "daily",
      asOfIso: isToday ? asOfIso : `${selectedDay}T23:59:59.000Z`,
      tokenEntries,
      x4o2ByWallet,
      limit: 25,
    });
    const snapshot: TraderBoardSnapshot = {
      ...baseSnapshot,
      selectedDay,
      readyDays,
      windowLabel: isToday ? `${dayLabel} (UTC) · Latest indexed day` : `${dayLabel} (UTC)`,
    };

    if (useMemoryTtl) {
      traderBoardCache.set(cacheKey, { data: snapshot, fetchedAtMs: Date.now() });
    }
    return snapshot;
  },
);

export const getMarketDayData = cache(
  async (requestedDay?: string | null): Promise<MarketWrappedData | null> => {
    const {
      latestSync,
      tokens,
      dailyCandleCountByPool,
      solPriceUsd,
      solChart,
      onchainCategories,
    } = await loadCoreSnapshot();

    const storage = await getReadyStorage();
    const tier = detectApiTier();
    const tierReport = buildTierCapabilityReport(tier);
    const asOfIso =
      latestSync?.finishedAt ??
      (tokens.length > 0 ? tokens[0].snapshotAt : null);

    const allTrenchTokens = classifyTrenchTokens(tokens, asOfIso, {
      dailyCandleCountByPool,
    });
    const readyDays = computeReadyDays(allTrenchTokens);
    const latestDay =
      readyDays[readyDays.length - 1]?.date ??
      (asOfIso ? asOfIso.slice(0, 10) : null);

    // Reject unindexed or out-of-range explicit days cleanly.
    if (requestedDay) {
      if (!isIsoDay(requestedDay)) return null;
      if (readyDays.length > 0 && !readyDays.some((d) => d.date === requestedDay)) {
        return null;
      }
    }

    const selectedDay = requestedDay ?? latestDay;
    const isToday = Boolean(selectedDay && selectedDay === latestDay);
    const dayTokens = selectedDay
      ? allTrenchTokens.filter(
          (t) => (t.poolCreatedAt?.slice(0, 10) ?? "") === selectedDay,
        )
      : allTrenchTokens;
    const dayRawTokens = selectedDay
      ? tokens.filter(
          (t) =>
            (t.outcome.cohortDay || t.poolCreatedAt.slice(0, 10)) === selectedDay,
        )
      : tokens;

    const dayLabel = selectedDay ? formatIsoDayLabel(selectedDay) : "Latest UTC Day";
    const periodWindowLabel = isToday
      ? `${dayLabel} (UTC) · Latest indexed day`
      : `${dayLabel} (UTC)`;

    const allTimeSummary = buildTrenchDaySummary(allTrenchTokens, {
      scopeLabel: ALL_TRENCHES_SCOPE_LABEL,
      asOfIso,
    });
    const periodSummary = buildTrenchDaySummary(
      dayTokens.length > 0 ? dayTokens : allTrenchTokens,
      {
        scopeLabel: dayLabel,
        asOfIso: isToday || !selectedDay ? asOfIso : `${selectedDay}T23:59:59.000Z`,
      },
    );

    const launchpadTrenchRows = buildLaunchpadTrenchRows(
      dayTokens.length > 0 ? dayTokens : allTrenchTokens,
    );
    const leaderboard = buildLaunchpadLeaderboard(
      dayRawTokens.length > 0 ? dayRawTokens : tokens,
    );
    const weeklyCohorts = buildCohortSeries(tokens, { granularity: "week" }).slice(
      -16,
    );
    const dailyCohorts = buildCohortSeries(tokens, { granularity: "day" }).slice(
      -30,
    );
    const copycatSwarms = buildCopycatSwarms(
      dayTokens.length > 0 ? dayTokens : allTrenchTokens,
    )
      .slice(0, 8)
      .map((s) => ({ ...s, tokens: s.tokens.slice(0, 4) }));
    const compactSummary = (s: typeof allTimeSummary) => ({
      ...s,
      hourlyBuckets: [],
      biggestSwarm: s.biggestSwarm
        ? { ...s.biggestSwarm, tokens: s.biggestSwarm.tokens.slice(0, 3) }
        : null,
    });

    const activePool = dayTokens.length > 0 ? dayTokens : allTrenchTokens;
    const survivorCandidate =
      (periodSummary.topSurvivor &&
      (dailyCandleCountByPool.get(periodSummary.topSurvivor.poolAddress) ?? 0) >= 2
        ? periodSummary.topSurvivor
        : null) ??
      activePool
        .filter(
          (t) =>
            t.verdict === "survivor" &&
            (dailyCandleCountByPool.get(t.poolAddress) ?? 0) >= 2,
        )
        .sort((a, b) => b.score - a.score || b.reserveUsd - a.reserveUsd)[0] ??
      periodSummary.topSurvivor ??
      allTimeSummary.topSurvivor;

    const casualtyCandidate =
      (periodSummary.biggestRug &&
      (dailyCandleCountByPool.get(periodSummary.biggestRug.poolAddress) ?? 0) >= 2
        ? periodSummary.biggestRug
        : null) ??
      activePool
        .filter(
          (t) =>
            t.verdict === "rug" &&
            (dailyCandleCountByPool.get(t.poolAddress) ?? 0) >= 2,
        )
        .sort((a, b) => b.volume24hUsd - a.volume24hUsd)[0] ??
      periodSummary.biggestRug ??
      allTimeSummary.biggestRug;

    const rawByAddr = new Map(tokens.map((t) => [t.tokenAddress, t]));
    const [featuredSurvivor, featuredCasualty, traderBoard, pumpLeaderboard, fomoLeaderboard] =
      await Promise.all([
        buildFeaturedSpotlight(
          survivorCandidate,
          survivorCandidate
            ? rawByAddr.get(survivorCandidate.tokenAddress)
            : undefined,
          storage,
        ),
        buildFeaturedSpotlight(
          casualtyCandidate,
          casualtyCandidate
            ? rawByAddr.get(casualtyCandidate.tokenAddress)
            : undefined,
          storage,
        ),
        getTraderBoardByDay(selectedDay),
        fetchX4o2PumpLeaderboard("daily", 4).catch(() => []),
        fetchX4o2LeaderboardWallets("daily").catch(() => []),
      ]);

    const sampleWallets: MarketWrappedData["sampleWallets"] = [];
    const seenSamples = new Set<string>();
    const addSample = (
      address: string,
      label: string,
      sublabel: string,
      pnlUsd: number | null,
      kind: "winner" | "loser" | "active",
      avatarUrl?: string | null,
      source?: "fomo" | "pump" | null,
    ) => {
      if (seenSamples.has(address) || sampleWallets.length >= 4) return;
      seenSamples.add(address);
      sampleWallets.push({
        address,
        label,
        sublabel,
        pnlUsd,
        kind,
        avatarUrl: avatarUrl ?? null,
        source: source ?? null,
      });
    };

    const topPump = pumpLeaderboard[0];
    if (topPump) {
      addSample(
        topPump.walletAddress,
        topPump.identity?.handle
          ? `@${topPump.identity.handle} (x4o2)`
          : "Pump #1 (x4o2)",
        topPump.topSymbol
          ? `pump.fun #${topPump.rank} · $${topPump.topSymbol.replace(/^\$+/, "")}`
          : `pump.fun #${topPump.rank}`,
        topPump.pnlUsd,
        "winner",
        topPump.identity?.avatarUrl ?? null,
        "pump",
      );
    }

    const topFomo = fomoLeaderboard[0];
    if (topFomo) {
      addSample(
        topFomo.walletAddress,
        `@${topFomo.handle}`,
        topFomo.rank ? `fomo #${topFomo.rank}` : "fomo leader",
        null,
        "active",
        topFomo.avatarUrl ?? null,
        "fomo",
      );
    }

    const humanWinners =
      traderBoard?.winners.filter((w) => !w.isZeroBuyInsider) ?? [];
    if (humanWinners[0]) {
      const w = humanWinners[0];
      addSample(
        w.walletAddress,
        w.x4o2Identity?.handle ? `@${w.x4o2Identity.handle}` : "Top Winner",
        `$${w.bestTokenSymbol.replace(/^\$+/, "")} · ${w.buyCount} buys`,
        w.realizedPnlUsd,
        "winner",
        w.x4o2Identity?.avatarUrl ?? null,
        w.x4o2Identity?.source ?? null,
      );
    }
    const worstLoser = traderBoard?.losers[0];
    if (worstLoser) {
      addSample(
        worstLoser.walletAddress,
        worstLoser.x4o2Identity?.handle
          ? `@${worstLoser.x4o2Identity.handle}`
          : "Trench Casualty",
        `$${(worstLoser.worstTokenSymbol ?? worstLoser.bestTokenSymbol).replace(/^\$+/, "")}`,
        worstLoser.unrealizedPnlUsd ?? worstLoser.realizedPnlUsd,
        "loser",
        worstLoser.x4o2Identity?.avatarUrl ?? null,
        worstLoser.x4o2Identity?.source ?? null,
      );
    }

    return {
      period: "daily",
      selectedDay,
      readyDays,
      asOfIso,
      solPriceUsd,
      tierReport,
      periodWindowLabel,
      periodTokenCount: dayTokens.length,
      allTrackedTokenCount: allTrenchTokens.length,
      periodSummary: compactSummary(periodSummary),
      allTimeSummary: compactSummary(allTimeSummary),
      launchpadTrenchRows,
      leaderboard,
      weeklyCohorts,
      dailyCohorts,
      copycatSwarms,
      featuredSurvivor,
      featuredCasualty,
      solChart,
      onchainCategories: onchainCategories.slice(0, 10),
      traderBoard: traderBoard
        ? {
            ...traderBoard,
            winners: traderBoard.winners.slice(0, 8),
            losers: traderBoard.losers.slice(0, 8),
          }
        : null,
      sampleWallets,
      topTokensPreview: selectCompactPreviewTokens(
        dayTokens.length >= 12 ? dayTokens : allTrenchTokens,
      ),
      trenchMapTokens: selectTrenchMapNodes(
        dayTokens,
        allTrenchTokens,
        rawByAddr,
        88,
      ),
      formulaSpec: SCORING_FORMULA_SPEC,
    };
  },
);

export const getTraderBoardData = cache(
  async (period: WrappedPeriod = "weekly"): Promise<TraderBoardSnapshot | null> => {
    const useMemoryTtl =
      process.env.NODE_ENV === "production" || isPostgresConfigured();
    const cached = traderBoardCache.get(period);
    if (
      useMemoryTtl &&
      cached &&
      Date.now() - cached.fetchedAtMs < TRADER_BOARD_TTL_MS
    ) {
      return cached.data;
    }

    const { latestSync, tokens } = await loadCoreSnapshot();
    if (tokens.length === 0) return null;

    const storage = await getReadyStorage();
    const asOfIso =
      latestSync?.finishedAt ?? tokens[0].snapshotAt ?? new Date().toISOString();

    // Candidate tokens prioritized by volume and reserve so we pick up enriched top_traders rows.
    const byVolume = [...tokens]
      .sort((a, b) => b.volume24hUsd - a.volume24hUsd)
      .slice(0, 20);
    const byReserve = [...tokens]
      .sort((a, b) => b.reserveUsd - a.reserveUsd)
      .slice(0, 16);
    const seen = new Set<string>();
    const seedCandidates: TokenWithOutcome[] = [];
    for (const t of [...byVolume, ...byReserve]) {
      if (seen.has(t.tokenAddress)) continue;
      seen.add(t.tokenAddress);
      seedCandidates.push(t);
    }

    const [traderResults, x4o2Identities] = await Promise.all([
      Promise.all(
        seedCandidates.map(async (t) => {
          const row = await storage.getTokenTopTraders?.(t.tokenAddress);
          return {
            token: t,
            traders: row?.traders ?? [],
          };
        }),
      ),
      fetchX4o2LeaderboardWallets(period).catch(() => [] as X4o2TraderIdentity[]),
    ]);

    const tokenEntries: TraderBoardTokenEntry[] = [];
    for (const item of traderResults) {
      const holders = item.token.securityAndHolders?.topHoldersDetailed ?? [];
      if (item.traders.length === 0 && holders.length === 0) continue;
      tokenEntries.push({
        tokenAddress: item.token.tokenAddress,
        symbol: item.token.symbol,
        traders: item.traders,
        topHolders: holders,
      });
    }

    const x4o2ByWallet = new Map<string, X4o2TraderIdentity>(
      x4o2Identities.map((id) => [id.walletAddress, id]),
    );

    // Batch-resolve pump.fun usernames for all candidate CoinGecko wallets in 1 x4o2 call
    const candidateWallets = new Set<string>();
    for (const entry of tokenEntries) {
      for (const tr of entry.traders) candidateWallets.add(tr.address);
      for (const h of entry.topHolders ?? []) candidateWallets.add(h.address);
    }
    const pumpIdentities = await fetchX4o2PumpUsersBatch([
      ...candidateWallets,
    ]).catch(() => new Map<string, X4o2TraderIdentity>());
    for (const [wallet, id] of pumpIdentities) {
      if (!x4o2ByWallet.has(wallet)) {
        x4o2ByWallet.set(wallet, id);
      }
    }

    const snapshot = buildTraderBoardSnapshot({
      period,
      asOfIso,
      tokenEntries,
      x4o2ByWallet,
      limit: 25,
    });

    if (useMemoryTtl) {
      traderBoardCache.set(period, { data: snapshot, fetchedAtMs: Date.now() });
    }
    return snapshot;
  },
);

async function buildFeaturedSpotlight(
  trenchToken: TrenchToken | null,
  rawToken: TokenWithOutcome | undefined,
  storage: Awaited<ReturnType<typeof getReadyStorage>>,
): Promise<FeaturedTokenSpotlight | null> {
  if (!trenchToken) return null;
  const [dailyOhlcv, hourlyOhlcv, holdersRow, tradersRow] = await Promise.all([
    storage.getOhlcvCandles(trenchToken.poolAddress, "day"),
    storage.getOhlcvCandles(trenchToken.poolAddress, "hour"),
    storage.getTokenHoldersChart?.(trenchToken.tokenAddress, "30") ??
      Promise.resolve(null),
    storage.getTokenTopTraders?.(trenchToken.tokenAddress) ??
      Promise.resolve(null),
  ]);
  const ohlcv = dailyOhlcv.length >= 2 ? dailyOhlcv : hourlyOhlcv;
  const topTrader = tradersRow?.traders?.[0] ?? null;

  return {
    tokenAddress: trenchToken.tokenAddress,
    poolAddress: trenchToken.poolAddress,
    symbol: trenchToken.symbol,
    name: trenchToken.name,
    imageUrl: rawToken?.imageUrl ?? trenchToken.imageUrl ?? null,
    launchpadSlug: trenchToken.launchpadSlug,
    launchpadName: trenchToken.launchpadName,
    verdict: trenchToken.verdict,
    verdictReason: trenchToken.verdictReason,
    score: trenchToken.score,
    reserveUsd: trenchToken.reserveUsd,
    volume24hUsd: trenchToken.volume24hUsd,
    fdvUsd: rawToken?.fdvUsd ?? null,
    athDrawdownPct: trenchToken.athDrawdownPct,
    priceChange24hPct: trenchToken.priceChange24hPct,
    holdersCount: trenchToken.holdersCount,
    ohlcv,
    holdersChart: holdersRow?.points ?? [],
    topTrader,
  };
}

function selectCompactPreviewTokens(
  trenchTokens: readonly TrenchToken[],
): TrenchToken[] {
  const picked = new Map<string, TrenchToken>();
  const take = (
    predicate: (t: TrenchToken) => boolean,
    sortFn: (a: TrenchToken, b: TrenchToken) => number,
    limit: number,
  ) => {
    const matches = trenchTokens.filter(predicate).sort(sortFn);
    for (const t of matches) {
      if (picked.size >= 24) break;
      if (!picked.has(t.tokenAddress)) {
        picked.set(t.tokenAddress, t);
        if (--limit <= 0) break;
      }
    }
  };
  take(
    (t) => t.verdict === "survivor",
    (a, b) => b.score - a.score || b.reserveUsd - a.reserveUsd,
    6,
  );
  take(
    (t) => t.verdict === "rug",
    (a, b) => b.volume24hUsd - a.volume24hUsd,
    6,
  );
  take(
    (t) => t.verdict === "copycat",
    (a, b) =>
      (b.copyCluster?.clusterSize ?? 0) - (a.copyCluster?.clusterSize ?? 0) ||
      b.volume24hUsd - a.volume24hUsd,
    6,
  );
  take(
    (t) => t.verdict === "dead" || t.verdict === "zombie",
    (a, b) => b.volume24hUsd - a.volume24hUsd,
    6,
  );
  return [...picked.values()];
}

function selectTrenchMapNodes(
  periodTokens: readonly TrenchToken[],
  allTokens: readonly TrenchToken[],
  rawByAddr: ReadonlyMap<string, TokenWithOutcome>,
  maxCount = 88,
): TrenchMapNode[] {
  // Prefer the selected 1D/1W/1M cohort; supplement with high-signal survivors/rugs
  // from allTokens if a 1D cohort has fewer than 36 entries so the battlefield feels rich.
  const source =
    periodTokens.length >= 36
      ? periodTokens
      : [
          ...periodTokens,
          ...allTokens.filter(
            (t) => !periodTokens.some((p) => p.tokenAddress === t.tokenAddress),
          ),
        ];

  const picked = new Map<string, TrenchToken>();
  const take = (
    predicate: (t: TrenchToken) => boolean,
    sortFn: (a: TrenchToken, b: TrenchToken) => number,
    limit: number,
  ) => {
    const matches = source.filter(predicate).sort(sortFn);
    for (const t of matches) {
      if (picked.size >= maxCount) break;
      if (!picked.has(t.tokenAddress)) {
        picked.set(t.tokenAddress, t);
        if (--limit <= 0) break;
      }
    }
  };

  // Balanced vertical distribution across High Ground, No Man's Land, Bonding Trench, and Mud Pit
  take(
    (t) => t.verdict === "survivor",
    (a, b) => b.volume24hUsd - a.volume24hUsd || b.reserveUsd - a.reserveUsd,
    24,
  );
  take(
    (t) => t.verdict === "copycat",
    (a, b) =>
      (b.copyCluster?.clusterSize ?? 0) - (a.copyCluster?.clusterSize ?? 0) ||
      b.volume24hUsd - a.volume24hUsd,
    20,
  );
  take(
    (t) => t.verdict === "rug",
    (a, b) => {
      const aRaw = rawByAddr.get(a.tokenAddress);
      const bRaw = rawByAddr.get(b.tokenAddress);
      const aTx = (aRaw?.txBuys24h ?? 0) + (aRaw?.txSells24h ?? 0);
      const bTx = (bRaw?.txBuys24h ?? 0) + (bRaw?.txSells24h ?? 0);
      return b.volume24hUsd - a.volume24hUsd || bTx - aTx;
    },
    22,
  );
  take(
    (t) => t.verdict === "zombie" || t.verdict === "dead",
    (a, b) => b.volume24hUsd - a.volume24hUsd || b.reserveUsd - a.reserveUsd,
    22,
  );
  // Fill remaining slots up to maxCount by volume
  take(
    () => true,
    (a, b) => b.volume24hUsd - a.volume24hUsd || b.reserveUsd - a.reserveUsd,
    maxCount,
  );

  return [...picked.values()].map((t) => {
    const raw = rawByAddr.get(t.tokenAddress);
    const fdvUsd = raw?.fdvUsd ?? null;
    const marketCapUsd = raw?.marketCapUsd ?? null;
    const effectiveMcapUsd =
      marketCapUsd ??
      fdvUsd ??
      raw?.effectiveValuationUsd ??
      Math.max(t.reserveUsd * 2, 1_500);
    return {
      tokenAddress: t.tokenAddress,
      poolAddress: t.poolAddress,
      symbol: t.symbol,
      name: t.name,
      imageUrl: raw?.imageUrl ?? t.imageUrl ?? null,
      launchpadSlug: t.launchpadSlug,
      launchpadName: t.launchpadName,
      verdict: t.verdict,
      verdictReason: t.verdictReason,
      score: t.score,
      fdvUsd,
      marketCapUsd,
      effectiveMcapUsd,
      reserveUsd: t.reserveUsd,
      volume24hUsd: t.volume24hUsd,
      priceChange24hPct: t.priceChange24hPct,
      tx24h: (raw?.txBuys24h ?? 0) + (raw?.txSells24h ?? 0),
      buys24h: raw?.txBuys24h ?? 0,
      sells24h: raw?.txSells24h ?? 0,
      poolCreatedAt: t.poolCreatedAt,
      graduationPct: raw?.securityAndHolders?.graduationPct ?? null,
      copyClusterSymbol: t.copyCluster?.normalizedSymbol ?? null,
      copyClusterSize: t.copyCluster?.clusterSize ?? 0,
      isCopycat: t.verdict === "copycat",
    };
  });
}

export const getMarketWrappedData = cache(
  async (period: WrappedPeriod = "weekly"): Promise<MarketWrappedData> => {
    const {
      latestSync,
      tokens,
      dailyCandleCountByPool,
      solPriceUsd,
      solChart,
      onchainCategories,
    } = await loadCoreSnapshot();

    const storage = await getReadyStorage();
    const tier = detectApiTier();
    const tierReport = buildTierCapabilityReport(tier);
    const asOfIso =
      latestSync?.finishedAt ??
      (tokens.length > 0 ? tokens[0].snapshotAt : null);

    const allTrenchTokens = classifyTrenchTokens(tokens, asOfIso, {
      dailyCandleCountByPool,
    });
    const periodTokens = filterTokensByWrappedPeriod(
      allTrenchTokens,
      period,
      asOfIso,
    );

    const windowMeta = getWrappedWindow(
      period,
      asOfIso ?? new Date().toISOString(),
    );
    const periodWindowLabel = `${WRAPPED_PERIOD_LABELS[period]} · ${windowMeta.windowLabel}`;

    const allTimeSummary = buildTrenchDaySummary(allTrenchTokens, {
      scopeLabel: ALL_TRENCHES_SCOPE_LABEL,
      asOfIso,
    });
    const periodSummary = buildTrenchDaySummary(
      periodTokens.length > 0 ? periodTokens : allTrenchTokens,
      {
        scopeLabel:
          periodTokens.length > 0
            ? `${WRAPPED_PERIOD_LABELS[period]} Solana Launches`
            : ALL_TRENCHES_SCOPE_LABEL,
        asOfIso,
      },
    );

    const launchpadTrenchRows = buildLaunchpadTrenchRows(allTrenchTokens);
    const leaderboard = buildLaunchpadLeaderboard(tokens);
    const weeklyCohorts = buildCohortSeries(tokens, { granularity: "week" }).slice(
      -16,
    );
    const dailyCohorts = buildCohortSeries(tokens, { granularity: "day" }).slice(
      -30,
    );
    const copycatSwarms = buildCopycatSwarms(allTrenchTokens)
      .slice(0, 8)
      .map((s) => ({ ...s, tokens: s.tokens.slice(0, 4) }));
    const compactSummary = (s: typeof allTimeSummary) => ({
      ...s,
      hourlyBuckets: [],
      biggestSwarm: s.biggestSwarm
        ? { ...s.biggestSwarm, tokens: s.biggestSwarm.tokens.slice(0, 3) }
        : null,
    });

    // Prefer featured tokens that actually have stored OHLCV candles so homepage charts always render!
    const survivorCandidate =
      (allTimeSummary.topSurvivor &&
      (dailyCandleCountByPool.get(allTimeSummary.topSurvivor.poolAddress) ?? 0) >=
        2
        ? allTimeSummary.topSurvivor
        : null) ??
      allTrenchTokens
        .filter(
          (t) =>
            t.verdict === "survivor" &&
            (dailyCandleCountByPool.get(t.poolAddress) ?? 0) >= 2,
        )
        .sort((a, b) => b.score - a.score || b.reserveUsd - a.reserveUsd)[0] ??
      allTimeSummary.topSurvivor;

    const casualtyCandidate =
      (allTimeSummary.biggestRug &&
      (dailyCandleCountByPool.get(allTimeSummary.biggestRug.poolAddress) ?? 0) >=
        2
        ? allTimeSummary.biggestRug
        : null) ??
      allTrenchTokens
        .filter(
          (t) =>
            t.verdict === "rug" &&
            (dailyCandleCountByPool.get(t.poolAddress) ?? 0) >= 2,
        )
        .sort((a, b) => b.volume24hUsd - a.volume24hUsd)[0] ??
      allTimeSummary.biggestRug;

    const rawByAddr = new Map(tokens.map((t) => [t.tokenAddress, t]));
    const [featuredSurvivor, featuredCasualty, traderBoard, pumpLeaderboard, fomoLeaderboard] =
      await Promise.all([
        buildFeaturedSpotlight(
          survivorCandidate,
          survivorCandidate
            ? rawByAddr.get(survivorCandidate.tokenAddress)
            : undefined,
          storage,
        ),
        buildFeaturedSpotlight(
          casualtyCandidate,
          casualtyCandidate
            ? rawByAddr.get(casualtyCandidate.tokenAddress)
            : undefined,
          storage,
        ),
        getTraderBoardData(period),
        fetchX4o2PumpLeaderboard(period, 4).catch(() => []),
        fetchX4o2LeaderboardWallets(period).catch(() => []),
      ]);

    const sampleWallets: MarketWrappedData["sampleWallets"] = [];
    const seenSamples = new Set<string>();
    const addSample = (
      address: string,
      label: string,
      sublabel: string,
      pnlUsd: number | null,
      kind: "winner" | "loser" | "active",
      avatarUrl?: string | null,
      source?: "fomo" | "pump" | null,
    ) => {
      if (seenSamples.has(address) || sampleWallets.length >= 4) return;
      seenSamples.add(address);
      sampleWallets.push({
        address,
        label,
        sublabel,
        pnlUsd,
        kind,
        avatarUrl: avatarUrl ?? null,
        source: source ?? null,
      });
    };

    // Lead with live verified pump.fun #1 + fomo #1 traders (via x4o2) when configured!
    const topPump = pumpLeaderboard[0];
    if (topPump) {
      addSample(
        topPump.walletAddress,
        topPump.identity?.handle
          ? `@${topPump.identity.handle} (x4o2)`
          : "Pump #1 (x4o2)",
        topPump.topSymbol
          ? `pump.fun #${topPump.rank} · $${topPump.topSymbol.replace(/^\$+/, "")}`
          : `pump.fun #${topPump.rank}`,
        topPump.pnlUsd,
        "winner",
        topPump.identity?.avatarUrl ?? null,
        "pump",
      );
    }

    const topFomo = fomoLeaderboard[0];
    if (topFomo) {
      addSample(
        topFomo.walletAddress,
        `@${topFomo.handle}`,
        topFomo.rank ? `fomo #${topFomo.rank}` : "fomo leader",
        null,
        "active",
        topFomo.avatarUrl ?? null,
        "fomo",
      );
    }

    const humanWinners =
      traderBoard?.winners.filter((w) => !w.isZeroBuyInsider) ?? [];
    if (humanWinners[0]) {
      const w = humanWinners[0];
      addSample(
        w.walletAddress,
        w.x4o2Identity?.handle ? `@${w.x4o2Identity.handle}` : "Top Winner",
        `$${w.bestTokenSymbol.replace(/^\$+/, "")} · ${w.buyCount} buys`,
        w.realizedPnlUsd,
        "winner",
        w.x4o2Identity?.avatarUrl ?? null,
        w.x4o2Identity?.source ?? null,
      );
    }
    if (humanWinners[1]) {
      const w = humanWinners[1];
      addSample(
        w.walletAddress,
        w.x4o2Identity?.handle ? `@${w.x4o2Identity.handle}` : "Active Trader",
        `$${w.bestTokenSymbol.replace(/^\$+/, "")} · ${w.buyCount + w.sellCount} trades`,
        w.realizedPnlUsd,
        "active",
        w.x4o2Identity?.avatarUrl ?? null,
        w.x4o2Identity?.source ?? null,
      );
    }
    const worstLoser = traderBoard?.losers[0];
    if (worstLoser) {
      addSample(
        worstLoser.walletAddress,
        worstLoser.x4o2Identity?.handle
          ? `@${worstLoser.x4o2Identity.handle}`
          : "Trench Casualty",
        `$${(worstLoser.worstTokenSymbol ?? worstLoser.bestTokenSymbol).replace(/^\$+/, "")}`,
        worstLoser.unrealizedPnlUsd ?? worstLoser.realizedPnlUsd,
        "loser",
        worstLoser.x4o2Identity?.avatarUrl ?? null,
        worstLoser.x4o2Identity?.source ?? null,
      );
    }
    // Fallback to top trader from featured survivor/casualty if board has fewer than 3 entries
    for (const sp of [featuredSurvivor, featuredCasualty]) {
      if (sp?.topTrader && sampleWallets.length < 3) {
        addSample(
          sp.topTrader.address,
          sp.topTrader.totalBuyCount === 0
            ? `${sp.symbol} Top Seller`
            : `${sp.symbol} Top Trader`,
          `${sp.launchpadName}`,
          sp.topTrader.realizedPnlUsd,
          sp.topTrader.totalBuyCount === 0 ? "active" : "winner",
        );
      }
    }

    return {
      period,
      asOfIso,
      solPriceUsd,
      tierReport,
      periodWindowLabel,
      periodTokenCount: periodTokens.length,
      allTrackedTokenCount: allTrenchTokens.length,
      periodSummary: compactSummary(periodSummary),
      allTimeSummary: compactSummary(allTimeSummary),
      launchpadTrenchRows,
      leaderboard,
      weeklyCohorts,
      dailyCohorts,
      copycatSwarms,
      featuredSurvivor,
      featuredCasualty,
      solChart,
      onchainCategories: onchainCategories.slice(0, 10),
      traderBoard: traderBoard
        ? {
            ...traderBoard,
            winners: traderBoard.winners.slice(0, 8),
            losers: traderBoard.losers.slice(0, 8),
          }
        : null,
      sampleWallets,
      topTokensPreview: selectCompactPreviewTokens(
        periodTokens.length >= 12 ? periodTokens : allTrenchTokens,
      ),
      trenchMapTokens: selectTrenchMapNodes(
        periodTokens,
        allTrenchTokens,
        rawByAddr,
        88,
      ),
      formulaSpec: SCORING_FORMULA_SPEC,
    };
  },
);

async function buildTradeChartReceipt(
  trade: MatchedTokenTradeSummary | null,
  period: WrappedPeriod,
  client: ReturnType<typeof createCoinGeckoClient>,
  storage: Awaited<ReturnType<typeof getReadyStorage>>,
  walletPnlTokenMap: Map<
    string,
    { averageBuyPriceUsd: number | null; averageSellPriceUsd: number | null }
  >,
): Promise<FeaturedTradeChartReceipt | null> {
  if (!trade) return null;
  const timeframe: "hour" | "day" = period === "monthly" ? "day" : "hour";
  const holderDays: "7" | "30" = period === "daily" ? "7" : "30";

  let poolAddress = trade.poolAddress;
  if (!poolAddress) {
    const stored = await storage.getTokenPool(trade.tokenAddress);
    poolAddress = stored?.poolAddress ?? null;
  }

  const [candles, holdersChart, topTraders] = await Promise.all([
    poolAddress
      ? storage.getOhlcvCandles(poolAddress, timeframe).then(async (stored) => {
          if (stored.length >= 4) return stored;
          return client
            .fetchPoolOhlcv(poolAddress, timeframe, timeframe === "hour" ? 168 : 60)
            .catch(() => [] as OhlcvCandle[]);
        })
      : Promise.resolve([] as OhlcvCandle[]),
    client
      .fetchTokenHoldersChart(trade.tokenAddress, holderDays)
      .catch(() => [] as HolderChartPoint[]),
    client
      .fetchTokenTopTraders(trade.tokenAddress, 10)
      .catch(() => [] as TokenTopTraderEntry[]),
  ]);

  const humanTop =
    topTraders.find((t) => t.totalBuyCount > 0) ?? topTraders[0] ?? null;
  const lifetimeStats = walletPnlTokenMap.get(trade.tokenAddress);

  return {
    tokenAddress: trade.tokenAddress,
    symbol: trade.symbol,
    name: trade.name,
    poolAddress,
    timeframe,
    candles,
    holdersChart,
    walletMarkers: trade.markers,
    avgBuyPriceUsd:
      trade.avgBuyPriceUsd ?? lifetimeStats?.averageBuyPriceUsd ?? null,
    avgSellPriceUsd:
      trade.avgSellPriceUsd ?? lifetimeStats?.averageSellPriceUsd ?? null,
    topTraderComparison: humanTop
      ? {
          address: humanTop.address,
          realizedPnlUsd: humanTop.realizedPnlUsd,
          avgBuyPriceUsd: humanTop.averageBuyPriceUsd,
          avgSellPriceUsd: humanTop.averageSellPriceUsd,
          totalBuyCount: humanTop.totalBuyCount,
          totalSellCount: humanTop.totalSellCount,
          isZeroBuyInsider: isZeroBuyInsider({
            buyCount: humanTop.totalBuyCount,
            sellCount: humanTop.totalSellCount,
            sellUsd: humanTop.totalSellUsd ?? 0,
          }),
        }
      : null,
  };
}

export async function getWalletWrappedData(
  walletAddress: string,
  period: WrappedPeriod = "daily",
  requestedDay?: string | null,
): Promise<WalletWrappedData | null> {
  const cleanAddr = walletAddress.trim();
  if (!isValidSolanaAddress(cleanAddr)) return null;

  const dayKey = requestedDay && isIsoDay(requestedDay) ? requestedDay : "latest";
  const cacheKey = `${cleanAddr}:${period}:${dayKey}`;
  const cached = walletWrappedCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAtMs < WALLET_WRAPPED_TTL_MS) {
    return cached.data;
  }

  const inflight = inflightWalletWrapped.get(cacheKey);
  if (inflight) return inflight;

  const promise = (async (): Promise<WalletWrappedData | null> => {
    const nowIso = new Date().toISOString();
    const tier = detectApiTier();
    const analystKeyAvailable = tier === "analyst";

    const { latestSync, tokens: allTokens, dailyCandleCountByPool, solChart: storedSolChart } =
      await loadCoreSnapshot();
    const storage = await getReadyStorage();
    const client = createCoinGeckoClient();

    const solChart =
      storedSolChart ?? (await client.fetchSolMarketChart(30).catch(() => null));

    const snapshotAsOf = latestSync?.finishedAt ?? nowIso;
    const allTrenchTokens = classifyTrenchTokens(allTokens, snapshotAsOf, {
      dailyCandleCountByPool,
    });
    const readyDays = computeReadyDays(allTrenchTokens);
    const latestDay = readyDays[readyDays.length - 1]?.date ?? snapshotAsOf.slice(0, 10);
    const selectedDay =
      requestedDay && readyDays.some((d) => d.date === requestedDay)
        ? requestedDay
        : latestDay;
    const isLatestIndexedDay = selectedDay === latestDay;
    const isToday = selectedDay === nowIso.slice(0, 10);
    const asOfIso = isToday ? nowIso : `${selectedDay}T23:59:59.999Z`;
    const verdictByMint = new Map(
      allTrenchTokens.map((t) => [t.tokenAddress, t.verdict]),
    );
    const rawTokenByAddr = new Map(allTokens.map((t) => [t.tokenAddress, t]));
    const tokenMetadataByAddress = new Map<string, TokenMetadataEntry>(
      allTrenchTokens.map((t) => [
        t.tokenAddress,
        {
          symbol: t.symbol,
          name: t.name,
          reserveUsd: t.reserveUsd,
          priceUsd: rawTokenByAddr.get(t.tokenAddress)?.priceUsd ?? null,
          priceChange24hPct: t.priceChange24hPct,
          verdict: t.verdict,
          aliveNow: t.verdict === "survivor" || t.verdict === "zombie",
        },
      ]),
    );

    if (!analystKeyAvailable) {
      const emptyData = buildWalletWrappedData({
        walletAddress: cleanAddr,
        period,
        asOfIso,
        analystKeyAvailable: false,
        walletPnl: null,
        balances: null,
        trades: [],
        truncatedTape: false,
        tokenMetadataByAddress,
        verdictByMint,
        solChart,
      });
      return {
        ...emptyData,
        selectedDay,
        readyDays,
      };
    }

    const dayStartSec = Math.floor(
      Date.parse(`${selectedDay}T00:00:00.000Z`) / 1000,
    );
    const windowMeta = getWrappedWindow(period, asOfIso);
    const windowStartSec =
      period === "daily"
        ? dayStartSec
        : Math.floor(Date.parse(windowMeta.windowStartIso) / 1000);
    const windowEndSec = Math.floor(Date.parse(asOfIso) / 1000);

    const [walletPnl, balances, x4o2Identity] = await Promise.all([
      client.fetchWalletPnl(cleanAddr, "realized_pnl_usd_desc").catch(() => null),
      client.fetchWalletBalances(cleanAddr).catch(() => null),
      fetchX4o2TraderIdentity(cleanAddr).catch(() => null),
    ]);

    // Bounded cursor pagination for wallet trades inside the requested period.
    const allTrades: WalletTradeRecord[] = [];
    let cursor: string | undefined;
    let truncatedTape = false;
    for (let page = 0; page < MAX_WALLET_TRADE_PAGES; page++) {
      const res = await client
        .fetchWalletTradesPage(cleanAddr, {
          cursor,
          from: windowStartSec,
          to: windowEndSec,
        })
        .catch(() => ({ trades: [] as WalletTradeRecord[], nextCursor: null }));
      allTrades.push(...res.trades);
      if (!res.nextCursor || res.trades.length === 0) {
        truncatedTape = false;
        break;
      }
      const oldest = res.trades[res.trades.length - 1];
      if (oldest && Date.parse(oldest.blockTimestamp) < windowStartSec * 1000) {
        truncatedTape = false;
        break;
      }
      cursor = res.nextCursor;
      if (page === MAX_WALLET_TRADE_PAGES - 1) {
        truncatedTape = true;
      }
    }

    // Hydrate live reserve & 24h price change for traded tokens not in our local DB
    const tradedMints = new Set<string>();
    for (const tr of allTrades) {
      if (!tokenMetadataByAddress.has(tr.fromTokenAddress)) {
        tradedMints.add(tr.fromTokenAddress);
      }
      if (!tokenMetadataByAddress.has(tr.toTokenAddress)) {
        tradedMints.add(tr.toTokenAddress);
      }
    }
    if (tradedMints.size > 0) {
      const batchPrices = await client
        .fetchTokenPricesBatch([...tradedMints].slice(0, 30))
        .catch(() => new Map());
      for (const [mint, info] of batchPrices) {
        const pnlRow = walletPnl?.tokenStats.find((s) => s.tokenAddress === mint);
        tokenMetadataByAddress.set(mint, {
          symbol: pnlRow?.symbol ?? mint.slice(0, 6),
          name: pnlRow?.name ?? pnlRow?.symbol ?? mint.slice(0, 8),
          reserveUsd: info.totalReserveUsd,
          priceUsd: info.priceUsd,
          priceChange24hPct: info.priceChange24hPct,
          verdict: verdictByMint.get(mint) ?? null,
          aliveNow:
            info.totalReserveUsd !== null ? info.totalReserveUsd >= 1_000 : null,
        });
      }
    }

    const preliminary = buildWalletWrappedData({
      walletAddress: cleanAddr,
      period,
      asOfIso,
      analystKeyAvailable: true,
      x4o2Identity,
      walletPnl,
      balances,
      trades: allTrades,
      truncatedTape,
      tokenMetadataByAddress,
      verdictByMint,
      solChart,
    });

    const walletPnlTokenMap = new Map(
      (walletPnl?.tokenStats ?? []).map((s) => [
        s.tokenAddress,
        {
          averageBuyPriceUsd: s.averageBuyPriceUsd,
          averageSellPriceUsd: s.averageSellPriceUsd,
        },
      ]),
    );

    const bestTarget =
      preliminary.periodStats.bestTrade ??
      preliminary.periodStats.tokenSummaries[0] ??
      null;
    const worstTarget =
      preliminary.periodStats.worstTrade &&
      preliminary.periodStats.worstTrade.tokenAddress !== bestTarget?.tokenAddress
        ? preliminary.periodStats.worstTrade
        : null;

    const [bestTradeChart, worstTradeChart] = await Promise.all([
      buildTradeChartReceipt(bestTarget, period, client, storage, walletPnlTokenMap),
      buildTradeChartReceipt(worstTarget, period, client, storage, walletPnlTokenMap),
    ]);

    const fullData: WalletWrappedData = {
      ...preliminary,
      selectedDay,
      readyDays,
      periodStats: {
        ...preliminary.periodStats,
        windowLabel:
          period === "daily"
            ? isLatestIndexedDay
              ? `${formatIsoDayLabel(selectedDay)} (UTC) · Latest indexed day`
              : `${formatIsoDayLabel(selectedDay)} (UTC)`
            : preliminary.periodStats.windowLabel,
        bestTrade: preliminary.periodStats.bestTrade
          ? {
              ...preliminary.periodStats.bestTrade,
              imageUrl:
                rawTokenByAddr.get(preliminary.periodStats.bestTrade.tokenAddress)
                  ?.imageUrl ?? null,
            }
          : null,
        worstTrade: preliminary.periodStats.worstTrade
          ? {
              ...preliminary.periodStats.worstTrade,
              imageUrl:
                rawTokenByAddr.get(preliminary.periodStats.worstTrade.tokenAddress)
                  ?.imageUrl ?? null,
            }
          : null,
        tokenSummaries: preliminary.periodStats.tokenSummaries.map((ts) => ({
          ...ts,
          imageUrl: rawTokenByAddr.get(ts.tokenAddress)?.imageUrl ?? null,
        })),
      },
      portfolio: {
        ...preliminary.portfolio,
        bags: preliminary.portfolio.bags.map((b) => ({
          ...b,
          imageUrl: rawTokenByAddr.get(b.tokenAddress)?.imageUrl ?? null,
        })),
      },
      bestTradeChart: bestTradeChart
        ? {
            ...bestTradeChart,
            imageUrl:
              rawTokenByAddr.get(bestTradeChart.tokenAddress)?.imageUrl ?? null,
          }
        : null,
      worstTradeChart: worstTradeChart
        ? {
            ...worstTradeChart,
            imageUrl:
              rawTokenByAddr.get(worstTradeChart.tokenAddress)?.imageUrl ?? null,
          }
        : null,
    };

    if (walletWrappedCache.size >= MAX_WALLET_CACHE_ENTRIES) {
      const oldestKey = walletWrappedCache.keys().next().value;
      if (oldestKey) walletWrappedCache.delete(oldestKey);
    }
    walletWrappedCache.set(cacheKey, {
      data: fullData,
      fetchedAtMs: Date.now(),
    });
    return fullData;
  })().finally(() => {
    inflightWalletWrapped.delete(cacheKey);
  });

  inflightWalletWrapped.set(cacheKey, promise);
  return promise;
}
