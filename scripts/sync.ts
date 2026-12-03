import fs from "node:fs";
import path from "node:path";
import {
  createCoinGeckoClient,
  detectApiTier,
  parseOhlcvResponse,
  parsePoolListToTokenRecords,
  parseTokenInfoResponse,
  RawOhlcvResponseSchema,
  RawPoolListResponseSchema,
  RawSimplePriceResponseSchema,
  RawTokenInfoResponseSchema,
} from "@/lib/coingecko";
import {
  LAUNCHPAD_BY_SLUG,
  SOLANA_LAUNCHPADS,
  type ApiTier,
  type LaunchpadSlug,
  type OhlcvCandle,
  type ScoredTokenOutcome,
  type TokenPoolRecord,
  type TokenSecurityAndHolders,
  type TokenSnapshotPoint,
} from "@/lib/contracts";
import { scoreTokenWithBridge } from "@/lib/scorer-bridge";
import { createStorage } from "@/lib/storage";

export interface SyncCliOptions {
  limitLaunchpads?: number;
  enrichLimit?: number;
  rescoreOnly: boolean;
  fromFixtures: boolean;
  dbPath?: string;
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

  const byLaunchpad = new Map<LaunchpadSlug, TokenPoolRecord[]>();
  for (const token of tokens) {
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
  const selected: TokenPoolRecord[] = [];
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
    dbPath: options.dbPath,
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
    let tokens: TokenPoolRecord[] = [];
    const dailyOhlcvByPool = new Map<string, OhlcvCandle[]>();
    const hourlyOhlcvByPool = new Map<string, OhlcvCandle[]>();
    let tokenInfosSynced = 0;
    let ohlcvPoolsSynced = 0;
    const warnings: string[] = [];

    if (options.fromFixtures) {
      const bundle = loadFromFixtures(launchpads, startedAt);
      solPriceUsd = bundle.solPriceUsd;
      tokens = bundle.pools;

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
          hourlyOhlcvByPool.set(token.poolAddress, hourCandles);
          await storage.upsertOhlcvCandles(
            token.poolAddress,
            "hour",
            hourCandles,
          );
        }
      }
    } else {
      const client = createCoinGeckoClient({
        cacheStorage: storage,
        onWarn: (msg) => {
          warnings.push(msg);
          console.warn(`[warn] ${msg}`);
        },
      });
      tier = client.tier;

      try {
        solPriceUsd = await client.getSolPriceUsd();
      } catch (err) {
        const msg = err instanceof Error ? err.message : "SOL price fetch failed";
        warnings.push(`SOL price unavailable: ${msg}`);
      }

      const collectedPools: TokenPoolRecord[] = [];
      const dataSource = client.getDataSourceTag("onchain");

      for (const lp of launchpads) {
        try {
          const resp = await client.fetchDexPools(lp.dexId, 1);
          collectedPools.push(
            ...parsePoolListToTokenRecords(resp, {
              dataSource,
              snapshotAt: startedAt,
            }),
          );
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Unknown error";
          warnings.push(`DEX ${lp.dexId} fetch failed: ${msg}`);
        }
      }

      try {
        const newPoolsResp = await client.fetchNewSolanaPools(1);
        collectedPools.push(
          ...parsePoolListToTokenRecords(newPoolsResp, {
            dataSource,
            snapshotAt: startedAt,
          }),
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Unknown error";
        warnings.push(`new_pools fetch failed: ${msg}`);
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
          try {
            const megaResp = await client.fetchMegafilterPools({
              dexes: dexIds,
              page: 1,
              sort: "pool_created_at_desc",
              poolCreatedHourMin: win.minHours,
              poolCreatedHourMax: win.maxHours,
            });
            if (megaResp) {
              collectedPools.push(
                ...parsePoolListToTokenRecords(megaResp, {
                  dataSource: client.getDataSourceTag("onchain"),
                  snapshotAt: startedAt,
                }),
              );
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : "Unknown error";
            warnings.push(`megafilter ${win.label} failed: ${msg}`);
          }
        }
        tier = client.tier;
      }

      tokens = dedupePoolsByToken(collectedPools);

      const defaultEnrich = client.tier === "analyst" ? 80 : 26;
      const enrichLimit = options.enrichLimit ?? defaultEnrich;
      const enrichTargets = selectEnrichmentSample(tokens, enrichLimit);

      for (let i = 0; i < enrichTargets.length; i++) {
        const target = enrichTargets[i];
        if (!target) continue;

        try {
          const info = await client.fetchTokenInfo(target.tokenAddress);
          if (info) {
            if (client.tier === "analyst") {
              const topHolders = await client
                .fetchTopHolders(target.tokenAddress, 40)
                .catch(() => null);
              if (topHolders) {
                info.topHoldersDetailed = topHolders;
              }
            }
            target.securityAndHolders = info;
            tokenInfosSynced += 1;
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Unknown error";
          warnings.push(`tokenInfo ${target.symbol} failed: ${msg}`);
        }

        try {
          const dayCandles = await client.fetchPoolOhlcv(
            target.poolAddress,
            "day",
            90,
          );
          if (dayCandles.length > 0) {
            dailyOhlcvByPool.set(target.poolAddress, dayCandles);
            await storage.upsertOhlcvCandles(
              target.poolAddress,
              "day",
              dayCandles,
            );
            ohlcvPoolsSynced += 1;
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Unknown error";
          warnings.push(`daily OHLCV ${target.symbol} failed: ${msg}`);
        }

        // Fetch hourly candles for the top 10 enriched pools for intraday resolution.
        if (i < 10) {
          try {
            const hourCandles = await client.fetchPoolOhlcv(
              target.poolAddress,
              "hour",
              168,
            );
            if (hourCandles.length > 0) {
              hourlyOhlcvByPool.set(target.poolAddress, hourCandles);
              await storage.upsertOhlcvCandles(
                target.poolAddress,
                "hour",
                hourCandles,
              );
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : "Unknown error";
            warnings.push(`hourly OHLCV ${target.symbol} failed: ${msg}`);
          }
        }
      }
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

    await storage.setMetadata("last_sync_at", finishedAt);
    await storage.setMetadata("api_tier", tier);
    if (solPriceUsd !== null) {
      await storage.setMetadata("sol_price_usd", String(solPriceUsd));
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
        `Sync failed: ${err instanceof Error ? err.message : String(err)}`,
      );
      process.exit(1);
    });
}
