import fs from "node:fs";
import path from "node:path";
import {
  createCoinGeckoClient,
  detectApiTier,
  parseOnchainCategories,
  parseOhlcvResponse,
  parsePoolListToTokenRecords,
  parseTokenInfoResponse,
  parseSolMarketChart,
  parseTokenHoldersChart,
  parseTokenTopTraders,
  RawOhlcvResponseSchema,
  RawPoolListResponseSchema,
  RawSimplePriceResponseSchema,
  RawTokenInfoResponseSchema,
  stripSolanaPrefix,
} from "@/lib/coingecko";
import {
  LAUNCHPAD_BY_SLUG,
  SOLANA_LAUNCHPADS,
  type ApiTier,
  type HolderChartPoint,
  type LaunchpadSlug,
  type OhlcvCandle,
  type OnchainCategoryEntry,
  type ScoredTokenOutcome,
  type SolMarketChart,
  type TokenPoolRecord,
  type TokenSecurityAndHolders,
  type TokenSnapshotPoint,
  type TokenTopTraderEntry,
} from "@/lib/contracts";
import { scoreTokenWithBridge } from "@/lib/scorer-bridge";
import { createStorage, resolveDefaultDbPath } from "@/lib/storage";

export interface SyncCliOptions {
  limitLaunchpads?: number;
  enrichLimit?: number;
  rescoreOnly: boolean;
  fromFixtures: boolean;
  dbPath?: string;
  apiBudgetMs?: number;
  help?: boolean;
}

export function parseSyncArgs(argv: readonly string[]): SyncCliOptions {
  const options: SyncCliOptions = {
    rescoreOnly: false,
    fromFixtures: false,
  };

  for (const arg of argv) {
    if (arg === "--help" || arg === "-h") {
      options.help = true;
    } else if (arg === "--rescore-only") {
      options.rescoreOnly = true;
    } else if (arg === "--from-fixtures") {
      options.fromFixtures = true;
    } else if (arg.startsWith("--limit-launchpads=")) {
      const n = Number(arg.slice("--limit-launchpads=".length));
      if (Number.isFinite(n) && n > 0) {
        options.limitLaunchpads = Math.trunc(n);
      }
    } else if (arg.startsWith("--enrich-limit=")) {
      const n = Number(arg.slice("--enrich-limit=".length));
      if (Number.isFinite(n) && n >= 0) {
        options.enrichLimit = Math.trunc(n);
      }
    } else if (arg.startsWith("--db=")) {
      const val = arg.slice("--db=".length).trim();
      if (val) {
        options.dbPath = val;
      }
    }
  }

  return options;
}

function printUsage(): void {
  console.log(`Launchpad Survival Sync CLI

Usage:
  bun run sync [options]

Options:
  --limit-launchpads=<n>  Cap the number of launchpad DEXes queried (useful for quick dev runs)
  --enrich-limit=<n>      Max pools to enrich with OHLCV + /tokens/{addr}/info (default: 26 public/demo, 80 analyst)
  --rescore-only          Recompute scored_outcomes from existing SQLite tokens & candles without HTTP calls
  --from-fixtures         Ingest saved real CoinGecko/GeckoTerminal fixtures from fixtures/coingecko/ (offline CI only)
  --db=<path>             Override SQLite DB file path (or set LAUNCHPAD_DB_PATH)
  -h, --help              Show this help message
`);
}

function getBucketedHourIso(isoTime: string): string {
  const ms = Date.parse(isoTime);
  const safeMs = Number.isFinite(ms) ? ms : Date.now();
  const bucketMs = Math.floor(safeMs / 3_600_000) * 3_600_000;
  return new Date(bucketMs).toISOString();
}

function isPreferredPool(
  candidate: TokenPoolRecord,
  existing: TokenPoolRecord,
): boolean {
  const candidateVenue = LAUNCHPAD_BY_SLUG[candidate.launchpadSlug]?.venueType;
  const existingVenue = LAUNCHPAD_BY_SLUG[existing.launchpadSlug]?.venueType;

  if (
    candidateVenue === "graduated_amm" &&
    existingVenue !== "graduated_amm" &&
    candidate.reserveUsd >= 100
  ) {
    return true;
  }
  if (
    existingVenue === "graduated_amm" &&
    candidateVenue !== "graduated_amm" &&
    existing.reserveUsd >= 100
  ) {
    return false;
  }
  if (candidate.reserveUsd !== existing.reserveUsd) {
    return candidate.reserveUsd > existing.reserveUsd;
  }
  if (candidate.volume24hUsd !== existing.volume24hUsd) {
    return candidate.volume24hUsd > existing.volume24hUsd;
  }
  return candidate.poolAddress < existing.poolAddress;
}

export function dedupePoolsByToken(
  records: readonly TokenPoolRecord[],
): TokenPoolRecord[] {
  const byToken = new Map<string, TokenPoolRecord>();
  for (const record of records) {
    const existing = byToken.get(record.tokenAddress);
    if (!existing || isPreferredPool(record, existing)) {
      byToken.set(record.tokenAddress, record);
    }
  }
  return Array.from(byToken.values());
}

export function selectEnrichmentSample(
  tokens: readonly TokenPoolRecord[],
  enrichLimit: number,
): TokenPoolRecord[] {
  if (enrichLimit <= 0 || tokens.length === 0) {
    return [];
  }

  const byVolume = [...tokens].sort((a, b) => b.volume24hUsd - a.volume24hUsd || b.reserveUsd - a.reserveUsd);
  const byReserve = [...tokens].sort((a, b) => b.reserveUsd - a.reserveUsd || b.volume24hUsd - a.volume24hUsd);
  const prioritized = new Map<string, TokenPoolRecord>();
  for (let i = 0; i < Math.min(4, tokens.length); i++) {
    for (const token of [byVolume[i], byReserve[i]]) {
      if (prioritized.size < enrichLimit) prioritized.set(token.tokenAddress, token);
    }
  }

  const byLaunchpad = new Map<LaunchpadSlug, TokenPoolRecord[]>();
  for (const token of tokens) {
    if (prioritized.has(token.tokenAddress)) continue;
    const bucket = byLaunchpad.get(token.launchpadSlug) ?? [];
    bucket.push(token);
    byLaunchpad.set(token.launchpadSlug, bucket);
  }

  // Within each launchpad, interleave oldest-created pools and highest-reserve pools
  // so 1d/7d/30d cohorts AND top liquidity tokens both get OHLCV + security enrichment.
  const queues = new Map<LaunchpadSlug, TokenPoolRecord[]>();
  for (const [slug, list] of byLaunchpad.entries()) {
    const byAgeAsc = [...list].sort(
      (a, b) => Date.parse(a.poolCreatedAt) - Date.parse(b.poolCreatedAt),
    );
    const byReserveDesc = [...list].sort((a, b) => b.reserveUsd - a.reserveUsd);
    const merged: TokenPoolRecord[] = [];
    const seen = new Set<string>();
    const maxLen = Math.max(byAgeAsc.length, byReserveDesc.length);
    for (let i = 0; i < maxLen; i++) {
      const oldPick = byAgeAsc[i];
      if (oldPick && !seen.has(oldPick.tokenAddress)) {
        seen.add(oldPick.tokenAddress);
        merged.push(oldPick);
      }
      const liqPick = byReserveDesc[i];
      if (liqPick && !seen.has(liqPick.tokenAddress)) {
        seen.add(liqPick.tokenAddress);
        merged.push(liqPick);
      }
    }
    queues.set(slug, merged);
  }

  const slugs = Array.from(queues.keys());
  const selected = [...prioritized.values()];
  let round = 0;
  while (selected.length < enrichLimit) {
    let addedInRound = false;
    for (const slug of slugs) {
      if (selected.length >= enrichLimit) {
        break;
      }
      const queue = queues.get(slug);
      const item = queue?.[round];
      if (item) {
        selected.push(item);
        addedInRound = true;
      }
    }
    if (!addedInRound) {
      break;
    }
    round += 1;
  }

  return selected;
}

interface FixtureBundle {
  solPriceUsd: number | null;
  pools: TokenPoolRecord[];
  tokenInfosByAddress: Map<string, TokenSecurityAndHolders>;
  dailyOhlcvByPool: Map<string, OhlcvCandle[]>;
  hourlyOhlcvByPool: Map<string, OhlcvCandle[]>;
  solChart: SolMarketChart | null;
  categories: OnchainCategoryEntry[] | null;
  holderCharts: Array<{ tokenAddress: string; days: "7" | "30"; points: HolderChartPoint[] }>;
  topTraders: { tokenAddress: string; traders: TokenTopTraderEntry[] } | null;
}

function loadFromFixtures(
  launchpads: typeof SOLANA_LAUNCHPADS,
  snapshotAt: string,
): FixtureBundle {
  const fixturesDir = path.resolve(process.cwd(), "fixtures", "coingecko");
  const readJson = (fileName: string): unknown => {
    const fullPath = path.join(fixturesDir, fileName);
    return JSON.parse(fs.readFileSync(fullPath, "utf8")) as unknown;
  };

  function readOptionalJson(fileName: string): unknown {
    return fs.existsSync(path.join(fixturesDir, fileName)) ? readJson(fileName) : null;
  }

  const rawSolChart = readOptionalJson("cg-sol-market-chart.json");
  const rawCategories = readOptionalJson("cg-onchain-categories.json");
  const rawTopTraders = readOptionalJson("cg-token-top-traders.json") as {
    data?: { id?: string };
  } | null;
  const topTraders = rawTopTraders?.data?.id ? {
    tokenAddress: stripSolanaPrefix(rawTopTraders.data.id),
    traders: parseTokenTopTraders(rawTopTraders),
  } : null;
  const holderCharts = (["30", "7"] as const).flatMap((days) => {
    const file = days === "30" ? "cg-token-holders-chart.json" : "cg-token-holders-chart-7d.json";
    const rawChart = readOptionalJson(file) as { meta?: { token?: { address?: string } } } | null;
    const tokenAddress = rawChart?.meta?.token?.address;
    return tokenAddress ? [{ tokenAddress, days, points: parseTokenHoldersChart(rawChart) }] : [];
  });

  let solPriceUsd: number | null = null;
  const pricePath = path.join(fixturesDir, "cg-public-simple-price.json");
  if (fs.existsSync(pricePath)) {
    const parsedPrice = RawSimplePriceResponseSchema.parse(
      readJson("cg-public-simple-price.json"),
    );
    solPriceUsd = parsedPrice.solana?.usd ?? null;
  }

  const rawPools: TokenPoolRecord[] = [];
  for (const lp of launchpads) {
    const fileName = `gt-dex-${lp.dexId}-pools.json`;
    const filePath = path.join(fixturesDir, fileName);
    if (!fs.existsSync(filePath)) {
      continue;
    }
    const parsed = RawPoolListResponseSchema.parse(readJson(fileName));
    rawPools.push(
      ...parsePoolListToTokenRecords(parsed, {
        dataSource: "geckoterminal-public",
        snapshotAt,
      }),
    );
  }

  const newPoolsPath = path.join(fixturesDir, "gt-solana-new-pools.json");
  if (fs.existsSync(newPoolsPath)) {
    const parsed = RawPoolListResponseSchema.parse(
      readJson("gt-solana-new-pools.json"),
    );
    rawPools.push(
      ...parsePoolListToTokenRecords(parsed, {
        dataSource: "geckoterminal-public",
        snapshotAt,
      }),
    );
  }

  const tokenInfosByAddress = new Map<string, TokenSecurityAndHolders>();
  for (const fileName of fs.readdirSync(fixturesDir)) {
    if (!fileName.startsWith("gt-token-info-") || !fileName.endsWith(".json")) {
      continue;
    }
    const rawInfo = RawTokenInfoResponseSchema.parse(readJson(fileName));
    const addr =
      rawInfo.data.attributes.address ??
      rawInfo.data.id.replace(/^solana_/, "");
    if (addr) {
      tokenInfosByAddress.set(addr, parseTokenInfoResponse(rawInfo, null));
    }
  }

  const dailyOhlcvByPool = new Map<string, OhlcvCandle[]>();
  const hourlyOhlcvByPool = new Map<string, OhlcvCandle[]>();

  const knownOhlcvMappings: Array<{
    file: string;
    poolAddress: string;
    timeframe: "day" | "hour";
  }> = [
    {
      file: "gt-ohlcv-day-graduated.json",
      poolAddress: "Fe7bpDYCs74GqiCUF14HwgUMToPKV1d9mDYVX5BTohFr",
      timeframe: "day",
    },
    {
      file: "gt-ohlcv-hour-graduated.json",
      poolAddress: "Fe7bpDYCs74GqiCUF14HwgUMToPKV1d9mDYVX5BTohFr",
      timeframe: "hour",
    },
    {
      file: "gt-ohlcv-day-bonding.json",
      poolAddress: "6yCYWHUuYt38uzSEFwrx2nPcDULAzqjvursxFFxSC3tr",
      timeframe: "day",
    },
    {
      file: "gt-ohlcv-hour-bonding.json",
      poolAddress: "6yCYWHUuYt38uzSEFwrx2nPcDULAzqjvursxFFxSC3tr",
      timeframe: "hour",
    },
  ];

  for (const entry of knownOhlcvMappings) {
    const filePath = path.join(fixturesDir, entry.file);
    if (!fs.existsSync(filePath)) {
      continue;
    }
    const candles = parseOhlcvResponse(
      RawOhlcvResponseSchema.parse(readJson(entry.file)),
    );
    if (entry.timeframe === "day") {
      dailyOhlcvByPool.set(entry.poolAddress, candles);
    } else {
      hourlyOhlcvByPool.set(entry.poolAddress, candles);
    }
  }

  return {
    solPriceUsd,
    pools: dedupePoolsByToken(rawPools),
    tokenInfosByAddress,
    dailyOhlcvByPool,
    hourlyOhlcvByPool,
    solChart: rawSolChart === null ? null : parseSolMarketChart(rawSolChart, 30, snapshotAt),
    categories: rawCategories === null ? null : parseOnchainCategories(rawCategories),
    holderCharts,
    topTraders,
  };
}

export interface SyncRunSummary {
  tier: ApiTier;
  status: "success" | "partial" | "error";
  tokensSynced: number;
  ohlcvPoolsSynced: number;
  tokenInfosSynced: number;
  launchpadsCovered: LaunchpadSlug[];
  solPriceUsd: number | null;
  outcomeCounts: Record<"thriving" | "surviving" | "zombie" | "dead", number>;
  dbPath: string;
}

function buildOutcomeCounts(
  outcomes: readonly ScoredTokenOutcome[],
): Record<"thriving" | "surviving" | "zombie" | "dead", number> {
  const counts = { thriving: 0, surviving: 0, zombie: 0, dead: 0 };
  for (const outcome of outcomes) {
    counts[outcome.outcomeClass] += 1;
  }
  return counts;
}

function printSummaryTable(summary: SyncRunSummary, durationMs: number): void {
  console.log("");
  console.log("=== Launchpad Survival Sync Summary ===");
  console.log(`Database:          ${summary.dbPath}`);
  console.log(`API Tier:          ${summary.tier}`);
  console.log(`Status:            ${summary.status}`);
  console.log(
    `SOL Spot Price:    ${summary.solPriceUsd !== null ? `$${summary.solPriceUsd.toFixed(2)}` : "unavailable"}`,
  );
  console.log(`Tokens Synced:     ${summary.tokensSynced}`);
  console.log(`OHLCV Pools:       ${summary.ohlcvPoolsSynced}`);
  console.log(`Token Infos:       ${summary.tokenInfosSynced}`);
  console.log(
    `Launchpads (${summary.launchpadsCovered.length}):  ${summary.launchpadsCovered.join(", ") || "none"}`,
  );
  console.log(
    `Outcomes:          thriving=${summary.outcomeCounts.thriving} surviving=${summary.outcomeCounts.surviving} zombie=${summary.outcomeCounts.zombie} dead=${summary.outcomeCounts.dead}`,
  );
  console.log(`Elapsed:           ${(durationMs / 1000).toFixed(2)}s`);
}

export async function runSync(options: SyncCliOptions): Promise<SyncRunSummary> {
  const startMs = Date.now();
  const startedAt = new Date(startMs).toISOString();
  const { adapter: storage, label: storageLabel } = createStorage({
    dbPath: options.dbPath ?? (options.fromFixtures ? resolveDefaultDbPath() : undefined),
  });
  await storage.init();

  try {
    const detectedTier = detectApiTier();

    if (options.rescoreOnly) {
      const existingTokens = await storage.listTokenPools();
      const nowIso = new Date().toISOString();
      const outcomes: ScoredTokenOutcome[] = [];

      for (const token of existingTokens) {
        const dailyCandles = await storage.getOhlcvCandles(
          token.poolAddress,
          "day",
        );
        outcomes.push(scoreTokenWithBridge(token, dailyCandles, nowIso));
      }

      await storage.upsertScoredOutcomes(outcomes);
      const latest = await storage.getLatestSyncRun();
      const covered = Array.from(
        new Set(existingTokens.map((t) => t.launchpadSlug)),
      );
      const finishedAt = new Date().toISOString();

      await storage.recordSyncRun({
        startedAt,
        finishedAt,
        tier: latest?.tier ?? detectedTier,
        status: "success",
        tokensSynced: existingTokens.length,
        ohlcvPoolsSynced: 0,
        tokenInfosSynced: 0,
        launchpadsCovered: covered,
        solPriceUsd: latest?.solPriceUsd ?? null,
        notes: "Local rescore (--rescore-only)",
      });

      const summary: SyncRunSummary = {
        tier: latest?.tier ?? detectedTier,
        status: "success",
        tokensSynced: existingTokens.length,
        ohlcvPoolsSynced: 0,
        tokenInfosSynced: 0,
        launchpadsCovered: covered,
        solPriceUsd: latest?.solPriceUsd ?? null,
        outcomeCounts: buildOutcomeCounts(outcomes),
        dbPath: storageLabel,
      };
      printSummaryTable(summary, Date.now() - startMs);
      return summary;
    }

    const launchpads = options.limitLaunchpads
      ? SOLANA_LAUNCHPADS.slice(0, options.limitLaunchpads)
      : SOLANA_LAUNCHPADS;

    let tier: ApiTier = detectedTier;
    let solPriceUsd: number | null = null;
    let solChart: SolMarketChart | null = null;
    let categories: OnchainCategoryEntry[] | null = null;
    let tokens: TokenPoolRecord[] = [];
    const dailyOhlcvByPool = new Map<string, OhlcvCandle[]>();
    let tokenInfosSynced = 0;
    let ohlcvPoolsSynced = 0;
    const warnings: string[] = [];

    if (options.fromFixtures) {
      const bundle = loadFromFixtures(launchpads, startedAt);
      solPriceUsd = bundle.solPriceUsd;
      solChart = bundle.solChart;
      categories = bundle.categories;
      tokens = bundle.pools;
      for (const { tokenAddress, days, points } of bundle.holderCharts) {
        await storage.upsertTokenHoldersChart(tokenAddress, days, points, startedAt);
      }
      if (bundle.topTraders) {
        await storage.upsertTokenTopTraders(
          bundle.topTraders.tokenAddress,
          bundle.topTraders.traders,
          startedAt,
        );
      }

      for (const token of tokens) {
        const info = bundle.tokenInfosByAddress.get(token.tokenAddress);
        if (info) {
          token.securityAndHolders = info;
          tokenInfosSynced += 1;
        }
        const dayCandles = bundle.dailyOhlcvByPool.get(token.poolAddress);
        if (dayCandles && dayCandles.length > 0) {
          dailyOhlcvByPool.set(token.poolAddress, dayCandles);
          await storage.upsertOhlcvCandles(token.poolAddress, "day", dayCandles);
          ohlcvPoolsSynced += 1;
        }
        const hourCandles = bundle.hourlyOhlcvByPool.get(token.poolAddress);
        if (hourCandles && hourCandles.length > 0) {
          await storage.upsertOhlcvCandles(
            token.poolAddress,
            "hour",
            hourCandles,
          );
        }
      }
    } else {
      const signal = options.apiBudgetMs === undefined ? undefined : AbortSignal.timeout(options.apiBudgetMs);
      const client = createCoinGeckoClient({
        cacheStorage: storage,
        signal,
        requestTimeoutMs: 6_000,
        maxRetries: signal ? 0 : undefined,
        onWarn: (msg) => {
          warnings.push(msg);
          console.warn(`[warn] ${msg}`);
        },
      });
      tier = client.tier;

      async function attempt<T>(label: string, fetchData: () => Promise<T>): Promise<T | null> {
        if (signal?.aborted) return null;
        try {
          return await fetchData();
        } catch (err) {
          const msg = redactSyncError(err);
          warnings.push(`${label}: ${msg}`);
          return null;
        }
      }

      [solPriceUsd, solChart] = await Promise.all([
        attempt("SOL price unavailable", () => client.getSolPriceUsd()),
        attempt("SOL market chart unavailable", () => client.fetchSolMarketChart(30)),
      ]);

      const collectedPools: TokenPoolRecord[] = [];
      const dataSource = client.getDataSourceTag("onchain");

      for (const lp of launchpads) {
        const resp = await attempt(`DEX ${lp.dexId} fetch failed`, () =>
          client.fetchDexPools(lp.dexId, 1),
        );
        if (resp) {
          collectedPools.push(
            ...parsePoolListToTokenRecords(resp, {
              dataSource,
              snapshotAt: startedAt,
            }),
          );
        }
      }

      const newPoolsResp = await attempt("new_pools fetch failed", () => client.fetchNewSolanaPools(1));
      if (newPoolsResp) {
        collectedPools.push(
          ...parsePoolListToTokenRecords(newPoolsResp, {
            dataSource,
            snapshotAt: startedAt,
          }),
        );
      }

      // On Analyst tier, run megafilter cohort sweeps across pool age windows.
      if (client.tier === "analyst") {
        const dexIds = launchpads.map((lp) => lp.dexId);
        const cohortWindows: Array<{
          label: string;
          minHours?: number;
          maxHours?: number;
        }> = [
          { label: "0-24h", minHours: 0, maxHours: 24 },
          { label: "1d-7d", minHours: 24, maxHours: 168 },
          { label: "7d-30d", minHours: 168, maxHours: 720 },
          { label: "30d-90d", minHours: 720, maxHours: 2160 },
        ];
        for (const win of cohortWindows) {
          const megaResp = await attempt(`megafilter ${win.label} failed`, () =>
            client.fetchMegafilterPools({
              dexes: dexIds,
              page: 1,
              sort: "pool_created_at_desc",
              poolCreatedHourMin: win.minHours,
              poolCreatedHourMax: win.maxHours,
            }),
          );
          if (megaResp) {
            collectedPools.push(
              ...parsePoolListToTokenRecords(megaResp, {
                dataSource: client.getDataSourceTag("onchain"),
                snapshotAt: startedAt,
              }),
            );
          }
        }
        tier = client.tier;
      }

      tokens = dedupePoolsByToken(collectedPools);

      if (client.tier === "analyst") {
        categories = await attempt("Onchain categories unavailable", () => client.fetchOnchainCategories());
      }
      const defaultEnrich = client.tier === "analyst" ? 80 : 26;
      const requestedLimit = options.enrichLimit ?? defaultEnrich;
      const enrichLimit = signal && client.tier !== "analyst"
        ? Math.min(requestedLimit, client.tier === "public" ? 12 : 26)
        : requestedLimit;
      const enrichTargets = selectEnrichmentSample(tokens, enrichLimit);

      for (let i = 0; i < enrichTargets.length && !signal?.aborted; i += 6) {
        const batch = enrichTargets.slice(i, i + 6);
        await Promise.all(batch.map(async (target, index) => {
          const candles = attempt(`daily OHLCV ${target.symbol} failed`, () =>
            client.fetchPoolOhlcv(target.poolAddress, "day", 90),
          );
          const info = await attempt(`tokenInfo ${target.symbol} failed`, () =>
            client.fetchTokenInfo(target.tokenAddress),
          );
          if (info) {
            if (client.tier === "analyst") {
              const topHolders = await attempt(`top holders ${target.symbol} failed`, () =>
                client.fetchTopHolders(target.tokenAddress, 40),
              );
              if (topHolders) {
                info.topHoldersDetailed = topHolders;
              }
            }
            target.securityAndHolders = info;
            tokenInfosSynced += 1;
          }
          const dayCandles = await candles;
          if (dayCandles?.length) {
            dailyOhlcvByPool.set(target.poolAddress, dayCandles);
            await storage.upsertOhlcvCandles(
              target.poolAddress,
              "day",
              dayCandles,
            );
            ohlcvPoolsSynced += 1;
          }
          if (i + index < 10) {
            const hourCandles = await attempt(`hourly OHLCV ${target.symbol} failed`, () =>
              client.fetchPoolOhlcv(target.poolAddress, "hour", 168),
            );
            if (hourCandles?.length) {
              await storage.upsertOhlcvCandles(
                target.poolAddress,
                "hour",
                hourCandles,
              );
            }
          }
        }));
      }

      if (client.tier === "analyst") {
        const activeTargets = [...tokens]
          .filter((token) => token.volume24hUsd > 0)
          .sort((a, b) => b.volume24hUsd - a.volume24hUsd || b.reserveUsd - a.reserveUsd)
          .slice(0, Math.min(enrichLimit, 16));
        for (let i = 0; i < activeTargets.length && !signal?.aborted; i += 6) {
          await Promise.all(activeTargets.slice(i, i + 6).map(async (target) => {
            const [points, traders] = await Promise.all([
              attempt(`holders chart ${target.symbol} failed`, () =>
                client.fetchTokenHoldersChart(target.tokenAddress, "30")),
              attempt(`top traders ${target.symbol} failed`, () =>
                client.fetchTokenTopTraders(target.tokenAddress, 20)),
            ]);
            if (points?.length) {
              await storage.upsertTokenHoldersChart(target.tokenAddress, "30", points, startedAt);
            }
            if (traders?.length) {
              await storage.upsertTokenTopTraders(target.tokenAddress, traders, startedAt);
            }
          }));
        }
      }
      if (signal?.aborted) warnings.push("CoinGecko sync reached its time budget");
      tier = client.tier;
    }

    await storage.upsertTokenPools(tokens);

    const bucketedCapturedAt = getBucketedHourIso(startedAt);
    const snapshots: TokenSnapshotPoint[] = tokens.map((t) => ({
      tokenAddress: t.tokenAddress,
      poolAddress: t.poolAddress,
      capturedAt: bucketedCapturedAt,
      priceUsd: t.priceUsd,
      fdvUsd: t.fdvUsd,
      marketCapUsd: t.marketCapUsd,
      reserveUsd: t.reserveUsd,
      volume24hUsd: t.volume24hUsd,
      txBuys24h: t.txBuys24h,
      txSells24h: t.txSells24h,
      uniqueTraders24h: t.uniqueTraders24h,
    }));
    await storage.insertSnapshots(snapshots);

    const outcomes: ScoredTokenOutcome[] = [];
    const batchSize = 20;
    for (let i = 0; i < tokens.length; i += batchSize) {
      const slice = tokens.slice(i, i + batchSize);
      const batchOutcomes = await Promise.all(
        slice.map(async (token) => {
          let dayCandles = dailyOhlcvByPool.get(token.poolAddress);
          if (!dayCandles) {
            dayCandles = await storage.getOhlcvCandles(token.poolAddress, "day");
          }
          return scoreTokenWithBridge(token, dayCandles, startedAt);
        }),
      );
      outcomes.push(...batchOutcomes);
    }
    await storage.upsertScoredOutcomes(outcomes);

    const finishedAt = new Date().toISOString();
    const launchpadsCovered = Array.from(
      new Set(tokens.map((t) => t.launchpadSlug)),
    );
    const status: SyncRunSummary["status"] =
      tokens.length === 0 && warnings.length > 0
        ? "error"
        : warnings.length > 0
          ? "partial"
          : "success";

    // Record failed attempts below but do not advance the published snapshot metadata.
    if (status !== "error" && tokens.length > 0) {
      await storage.setMetadata("last_sync_at", finishedAt);
      await storage.setMetadata("api_tier", tier);
      if (solPriceUsd !== null) {
        await storage.setMetadata("sol_price_usd", String(solPriceUsd));
      }
      if (solChart) {
        await storage.setMetadata("sol_market_chart_30d", JSON.stringify(solChart));
      }
      if (categories !== null) {
        await storage.setMetadata("onchain_categories", JSON.stringify(categories));
      }
    }

    await storage.recordSyncRun({
      startedAt,
      finishedAt,
      tier,
      status,
      tokensSynced: tokens.length,
      ohlcvPoolsSynced,
      tokenInfosSynced,
      launchpadsCovered,
      solPriceUsd,
      notes:
        warnings.length > 0
          ? warnings.slice(0, 10).join(" | ")
          : options.fromFixtures
            ? "Fixture sync (--from-fixtures)"
            : "Live sync complete",
    });

    const summary: SyncRunSummary = {
      tier,
      status,
      tokensSynced: tokens.length,
      ohlcvPoolsSynced,
      tokenInfosSynced,
      launchpadsCovered,
      solPriceUsd,
      outcomeCounts: buildOutcomeCounts(outcomes),
      dbPath: storageLabel,
    };
    printSummaryTable(summary, Date.now() - startMs);
    return summary;
  } finally {
    await storage.close();
  }
}

function redactSyncError(error: unknown): string {
  let message = error instanceof Error ? error.message : "Unknown error";
  for (const name of ["COINGECKO_API_KEY", "X4O2_API_KEY", "DATABASE_URL", "POSTGRES_URL", "POSTGRES_URL_NON_POOLING"]) {
    const secret = process.env[name]?.trim();
    if (secret) message = message.split(secret).join("[REDACTED]");
  }
  return message;
}

if (import.meta.main) {
  const cliOptions = parseSyncArgs(process.argv.slice(2));
  if (cliOptions.help) {
    printUsage();
    process.exit(0);
  }
  runSync(cliOptions)
    .then((summary) => {
      if (summary.status === "error") {
        process.exitCode = 1;
      }
    })
    .catch((err) => {
      console.error(
        `Sync failed: ${redactSyncError(err)}`,
      );
      process.exit(1);
    });
}
