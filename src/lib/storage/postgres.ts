import { neon } from "@neondatabase/serverless";
import type {
  ApiTier,
  CacheEntryRecord,
  DataSourceTag,
  HolderChartPoint,
  LaunchpadSlug,
  OhlcvCandle,
  OutcomeClass,
  ScoreComponentBreakdown,
  ScoredTokenOutcome,
  StorageAdapter,
  SyncRunRecord,
  TokenDirectoryEntry,
  TokenPoolRecord,
  TokenQueryFilter,
  TokenSecurityAndHolders,
  TokenSnapshotPoint,
  TokenTopTraderEntry,
  TokenWithOutcome,
} from "../contracts";
import { TOKEN_SEARCH_SELECT, toTokenSearchResults } from "./token-search";

type SqlRow = Record<string, unknown>;
type NeonSqlClient = ReturnType<typeof neon>;

export function resolvePostgresUrl(): string | null {
  const url =
    process.env.DATABASE_URL?.trim() ||
    process.env.POSTGRES_URL?.trim() ||
    "";
  return url.length > 0 ? url : null;
}

function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function toNumber(value: unknown, fallback = 0): number {
  const num = toNullableNumber(value);
  return num ?? fallback;
}

function toNullableString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  return String(value);
}

function toNullableBool(value: unknown): boolean | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "boolean") return value;
  return Number(value) !== 0;
}

function mapRowToTokenPool(row: SqlRow): TokenPoolRecord {
  const securityJson = toNullableString(row.security_and_holders_json);
  let securityAndHolders: TokenSecurityAndHolders | null = null;
  if (securityJson) {
    securityAndHolders = JSON.parse(securityJson) as TokenSecurityAndHolders;
  }

  return {
    tokenAddress: String(row.token_address),
    poolAddress: String(row.pool_address),
    launchpadSlug: String(row.launchpad_slug) as LaunchpadSlug,
    dexId: String(row.dex_id),
    name: String(row.name),
    symbol: String(row.symbol),
    poolName: String(row.pool_name),
    imageUrl: toNullableString(row.image_url),
    quoteTokenSymbol: String(row.quote_token_symbol),
    poolCreatedAt: String(row.pool_created_at),
    snapshotAt: String(row.snapshot_at),
    priceUsd: toNullableNumber(row.price_usd),
    fdvUsd: toNullableNumber(row.fdv_usd),
    marketCapUsd: toNullableNumber(row.market_cap_usd),
    effectiveValuationUsd: toNullableNumber(row.effective_valuation_usd),
    reserveUsd: toNumber(row.reserve_usd, 0),
    volume24hUsd: toNumber(row.volume_24h_usd, 0),
    volume6hUsd: toNullableNumber(row.volume_6h_usd),
    volume1hUsd: toNullableNumber(row.volume_1h_usd),
    txBuys24h: Math.trunc(toNumber(row.tx_buys_24h, 0)),
    txSells24h: Math.trunc(toNumber(row.tx_sells_24h, 0)),
    uniqueTraders24h: toNullableNumber(row.unique_traders_24h),
    priceChange24hPct: toNullableNumber(row.price_change_24h_pct),
    lockedLiquidityPct: toNullableNumber(row.locked_liquidity_pct),
    securityAndHolders,
    dataSource: String(row.data_source) as DataSourceTag,
  };
}

function mapRowToOutcome(row: SqlRow): ScoredTokenOutcome {
  const componentsRaw = String(row.components_json ?? "[]");
  const components = JSON.parse(componentsRaw) as ScoreComponentBreakdown[];

  return {
    tokenAddress: String(row.o_token_address ?? row.token_address),
    poolAddress: String(row.o_pool_address ?? row.pool_address),
    launchpadSlug: String(
      row.o_launchpad_slug ?? row.launchpad_slug,
    ) as LaunchpadSlug,
    cohortDay: String(row.cohort_day),
    cohortWeek: String(row.cohort_week),
    ageDays: toNumber(row.age_days, 0),
    outcomeClass: String(row.outcome_class) as OutcomeClass,
    score: toNumber(row.score, 0),
    components,
    reweighted: Boolean(toNullableBool(row.reweighted)),
    peakPriceUsd: toNullableNumber(row.peak_price_usd),
    launchPriceUsd: toNullableNumber(row.launch_price_usd),
    athDrawdownPct: toNullableNumber(row.ath_drawdown_pct),
    returnSinceLaunchPct: toNullableNumber(row.return_since_launch_pct),
    peakValuationUsd: toNullableNumber(row.peak_valuation_usd),
    survived1d: toNullableBool(row.survived_1d),
    survived7d: toNullableBool(row.survived_7d),
    survived30d: toNullableBool(row.survived_30d),
    estimatedDaysToDeath: toNullableNumber(row.estimated_days_to_death),
    hitMcap100k: Boolean(toNullableBool(row.hit_mcap_100k)),
    hitMcap1m: Boolean(toNullableBool(row.hit_mcap_1m)),
    hitMcap10m: Boolean(toNullableBool(row.hit_mcap_10m)),
    scoredAt: String(row.scored_at),
  };
}

function mapRowToSyncRun(row: SqlRow): SyncRunRecord {
  const coveredRaw = String(row.launchpads_covered_json ?? "[]");
  const launchpadsCovered = JSON.parse(coveredRaw) as LaunchpadSlug[];

  return {
    id: toNumber(row.id),
    startedAt: String(row.started_at),
    finishedAt: String(row.finished_at),
    tier: String(row.tier) as ApiTier,
    status: String(row.status) as SyncRunRecord["status"],
    tokensSynced: Math.trunc(toNumber(row.tokens_synced, 0)),
    ohlcvPoolsSynced: Math.trunc(toNumber(row.ohlcv_pools_synced, 0)),
    tokenInfosSynced: Math.trunc(toNumber(row.token_infos_synced, 0)),
    launchpadsCovered,
    solPriceUsd: toNullableNumber(row.sol_price_usd),
    notes: toNullableString(row.notes),
  };
}

const SCHEMA_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS tokens (
    token_address TEXT PRIMARY KEY,
    pool_address TEXT NOT NULL,
    launchpad_slug TEXT NOT NULL,
    dex_id TEXT NOT NULL,
    name TEXT NOT NULL,
    symbol TEXT NOT NULL,
    pool_name TEXT NOT NULL,
    image_url TEXT,
    quote_token_symbol TEXT NOT NULL,
    pool_created_at TEXT NOT NULL,
    snapshot_at TEXT NOT NULL,
    price_usd DOUBLE PRECISION,
    fdv_usd DOUBLE PRECISION,
    market_cap_usd DOUBLE PRECISION,
    effective_valuation_usd DOUBLE PRECISION,
    reserve_usd DOUBLE PRECISION NOT NULL,
    volume_24h_usd DOUBLE PRECISION NOT NULL,
    volume_6h_usd DOUBLE PRECISION,
    volume_1h_usd DOUBLE PRECISION,
    tx_buys_24h INTEGER NOT NULL,
    tx_sells_24h INTEGER NOT NULL,
    unique_traders_24h INTEGER,
    price_change_24h_pct DOUBLE PRECISION,
    locked_liquidity_pct DOUBLE PRECISION,
    security_and_holders_json TEXT,
    data_source TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_tokens_launchpad ON tokens (launchpad_slug)`,
  `CREATE INDEX IF NOT EXISTS idx_tokens_pool ON tokens (pool_address)`,
  `CREATE TABLE IF NOT EXISTS token_snapshots (
    id SERIAL PRIMARY KEY,
    token_address TEXT NOT NULL REFERENCES tokens (token_address) ON DELETE CASCADE,
    pool_address TEXT NOT NULL,
    captured_at TEXT NOT NULL,
    price_usd DOUBLE PRECISION,
    fdv_usd DOUBLE PRECISION,
    market_cap_usd DOUBLE PRECISION,
    reserve_usd DOUBLE PRECISION NOT NULL,
    volume_24h_usd DOUBLE PRECISION NOT NULL,
    tx_buys_24h INTEGER NOT NULL,
    tx_sells_24h INTEGER NOT NULL,
    unique_traders_24h INTEGER,
    UNIQUE (token_address, captured_at)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_snapshots_token_time ON token_snapshots (token_address, captured_at)`,
  `CREATE TABLE IF NOT EXISTS ohlcv_candles (
    pool_address TEXT NOT NULL,
    timeframe TEXT NOT NULL,
    timestamp_sec BIGINT NOT NULL,
    open DOUBLE PRECISION NOT NULL,
    high DOUBLE PRECISION NOT NULL,
    low DOUBLE PRECISION NOT NULL,
    close DOUBLE PRECISION NOT NULL,
    volume_usd DOUBLE PRECISION NOT NULL,
    PRIMARY KEY (pool_address, timeframe, timestamp_sec)
  )`,
  `CREATE TABLE IF NOT EXISTS scored_outcomes (
    token_address TEXT PRIMARY KEY REFERENCES tokens (token_address) ON DELETE CASCADE,
    pool_address TEXT NOT NULL,
    launchpad_slug TEXT NOT NULL,
    cohort_day TEXT NOT NULL,
    cohort_week TEXT NOT NULL,
    age_days DOUBLE PRECISION NOT NULL,
    outcome_class TEXT NOT NULL,
    score DOUBLE PRECISION NOT NULL,
    components_json TEXT NOT NULL,
    reweighted BOOLEAN NOT NULL,
    peak_price_usd DOUBLE PRECISION,
    launch_price_usd DOUBLE PRECISION,
    ath_drawdown_pct DOUBLE PRECISION,
    return_since_launch_pct DOUBLE PRECISION,
    peak_valuation_usd DOUBLE PRECISION,
    survived_1d BOOLEAN,
    survived_7d BOOLEAN,
    survived_30d BOOLEAN,
    estimated_days_to_death DOUBLE PRECISION,
    hit_mcap_100k BOOLEAN NOT NULL,
    hit_mcap_1m BOOLEAN NOT NULL,
    hit_mcap_10m BOOLEAN NOT NULL,
    scored_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_outcomes_launchpad_score ON scored_outcomes (launchpad_slug, score DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_outcomes_cohort_week ON scored_outcomes (cohort_week)`,
  `CREATE TABLE IF NOT EXISTS sync_runs (
    id SERIAL PRIMARY KEY,
    started_at TEXT NOT NULL,
    finished_at TEXT NOT NULL,
    tier TEXT NOT NULL,
    status TEXT NOT NULL,
    tokens_synced INTEGER NOT NULL,
    ohlcv_pools_synced INTEGER NOT NULL,
    token_infos_synced INTEGER NOT NULL,
    launchpads_covered_json TEXT NOT NULL,
    sol_price_usd DOUBLE PRECISION,
    notes TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS app_metadata (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS api_cache (
    cache_key TEXT PRIMARY KEY,
    payload_json TEXT NOT NULL,
    fetched_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS token_holders_chart (
    token_address TEXT NOT NULL,
    days TEXT NOT NULL,
    points_json TEXT NOT NULL,
    fetched_at TEXT NOT NULL,
    PRIMARY KEY (token_address, days)
  )`,
  `CREATE TABLE IF NOT EXISTS token_top_traders (
    token_address TEXT NOT NULL PRIMARY KEY,
    traders_json TEXT NOT NULL,
    fetched_at TEXT NOT NULL
  )`,
];

function chunkArray<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export class PostgresStorageAdapter implements StorageAdapter {
  private readonly explicitUrl?: string;
  private sqlClient: NeonSqlClient | null = null;
  private initPromise: Promise<void> | null = null;

  constructor(connectionUrl?: string) {
    this.explicitUrl = connectionUrl?.trim() || undefined;
  }

  private getSql(): NeonSqlClient {
    if (!this.sqlClient) {
      const url = this.explicitUrl ?? resolvePostgresUrl();
      if (!url) {
        throw new Error(
          "Postgres connection URL is not configured (set DATABASE_URL or POSTGRES_URL).",
        );
      }
      this.sqlClient = neon(url);
    }
    return this.sqlClient;
  }

  private async queryRows(
    text: string,
    params: unknown[] = [],
  ): Promise<SqlRow[]> {
    const sql = this.getSql();
    const rows = await sql.query(text, params);
    return rows as unknown as SqlRow[];
  }

  async init(): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = (async () => {
        const probe = await this.queryRows(
          "SELECT to_regclass('public.token_top_traders') AS ready",
        );
        if (probe[0]?.ready) {
          return;
        }
        await this.getSql().transaction((sql) => [
          sql.query("SELECT pg_advisory_xact_lock(hashtext('longtail_schema'))"),
          ...SCHEMA_STATEMENTS.map((stmt) => sql.query(stmt)),
        ]);
      })().catch((err) => {
        this.initPromise = null;
        throw err;
      });
    }
    await this.initPromise;
  }

  async close(): Promise<void> {
    // Neon HTTP driver is stateless per request; nothing to tear down.
  }

  async upsertTokenPools(records: TokenPoolRecord[]): Promise<void> {
    if (records.length === 0) return;
    await this.init();

    const cols = 26;
    for (const batch of chunkArray(records, 40)) {
      const params: unknown[] = [];
      const placeholders: string[] = [];
      for (let i = 0; i < batch.length; i++) {
        const r = batch[i];
        const base = i * cols;
        const rowSlots = Array.from({ length: cols }, (_, k) => `$${base + k + 1}`);
        placeholders.push(`(${rowSlots.join(",")})`);
        params.push(
          r.tokenAddress,
          r.poolAddress,
          r.launchpadSlug,
          r.dexId,
          r.name,
          r.symbol,
          r.poolName,
          r.imageUrl,
          r.quoteTokenSymbol,
          r.poolCreatedAt,
          r.snapshotAt,
          r.priceUsd,
          r.fdvUsd,
          r.marketCapUsd,
          r.effectiveValuationUsd,
          r.reserveUsd,
          r.volume24hUsd,
          r.volume6hUsd,
          r.volume1hUsd,
          r.txBuys24h,
          r.txSells24h,
          r.uniqueTraders24h,
          r.priceChange24hPct,
          r.lockedLiquidityPct,
          r.securityAndHolders ? JSON.stringify(r.securityAndHolders) : null,
          r.dataSource,
        );
      }

      await this.queryRows(
        `INSERT INTO tokens (
          token_address, pool_address, launchpad_slug, dex_id, name, symbol,
          pool_name, image_url, quote_token_symbol, pool_created_at, snapshot_at,
          price_usd, fdv_usd, market_cap_usd, effective_valuation_usd,
          reserve_usd, volume_24h_usd, volume_6h_usd, volume_1h_usd,
          tx_buys_24h, tx_sells_24h, unique_traders_24h, price_change_24h_pct,
          locked_liquidity_pct, security_and_holders_json, data_source
        ) VALUES ${placeholders.join(",")}
        ON CONFLICT (token_address) DO UPDATE SET
          pool_address = EXCLUDED.pool_address,
          launchpad_slug = EXCLUDED.launchpad_slug,
          dex_id = EXCLUDED.dex_id,
          name = EXCLUDED.name,
          symbol = EXCLUDED.symbol,
          pool_name = EXCLUDED.pool_name,
          image_url = COALESCE(EXCLUDED.image_url, tokens.image_url),
          quote_token_symbol = EXCLUDED.quote_token_symbol,
          pool_created_at = EXCLUDED.pool_created_at,
          snapshot_at = EXCLUDED.snapshot_at,
          price_usd = EXCLUDED.price_usd,
          fdv_usd = EXCLUDED.fdv_usd,
          market_cap_usd = EXCLUDED.market_cap_usd,
          effective_valuation_usd = EXCLUDED.effective_valuation_usd,
          reserve_usd = EXCLUDED.reserve_usd,
          volume_24h_usd = EXCLUDED.volume_24h_usd,
          volume_6h_usd = EXCLUDED.volume_6h_usd,
          volume_1h_usd = EXCLUDED.volume_1h_usd,
          tx_buys_24h = EXCLUDED.tx_buys_24h,
          tx_sells_24h = EXCLUDED.tx_sells_24h,
          unique_traders_24h = EXCLUDED.unique_traders_24h,
          price_change_24h_pct = EXCLUDED.price_change_24h_pct,
          locked_liquidity_pct = COALESCE(EXCLUDED.locked_liquidity_pct, tokens.locked_liquidity_pct),
          security_and_holders_json = COALESCE(EXCLUDED.security_and_holders_json, tokens.security_and_holders_json),
          data_source = EXCLUDED.data_source`,
        params,
      );
    }
  }

  async insertSnapshots(snapshots: TokenSnapshotPoint[]): Promise<void> {
    if (snapshots.length === 0) return;
    await this.init();

    const cols = 11;
    for (const batch of chunkArray(snapshots, 80)) {
      const params: unknown[] = [];
      const placeholders: string[] = [];
      for (let i = 0; i < batch.length; i++) {
        const s = batch[i];
        const base = i * cols;
        const rowSlots = Array.from({ length: cols }, (_, k) => `$${base + k + 1}`);
        placeholders.push(`(${rowSlots.join(",")})`);
        params.push(
          s.tokenAddress,
          s.poolAddress,
          s.capturedAt,
          s.priceUsd,
          s.fdvUsd,
          s.marketCapUsd,
          s.reserveUsd,
          s.volume24hUsd,
          s.txBuys24h,
          s.txSells24h,
          s.uniqueTraders24h,
        );
      }

      await this.queryRows(
        `INSERT INTO token_snapshots (
          token_address, pool_address, captured_at, price_usd, fdv_usd,
          market_cap_usd, reserve_usd, volume_24h_usd, tx_buys_24h,
          tx_sells_24h, unique_traders_24h
        ) VALUES ${placeholders.join(",")}
        ON CONFLICT (token_address, captured_at) DO UPDATE SET
          pool_address = EXCLUDED.pool_address,
          price_usd = EXCLUDED.price_usd,
          fdv_usd = EXCLUDED.fdv_usd,
          market_cap_usd = EXCLUDED.market_cap_usd,
          reserve_usd = EXCLUDED.reserve_usd,
          volume_24h_usd = EXCLUDED.volume_24h_usd,
          tx_buys_24h = EXCLUDED.tx_buys_24h,
          tx_sells_24h = EXCLUDED.tx_sells_24h,
          unique_traders_24h = EXCLUDED.unique_traders_24h`,
        params,
      );
    }
  }

  async upsertOhlcvCandles(
    poolAddress: string,
    timeframe: "day" | "hour",
    candles: OhlcvCandle[],
  ): Promise<void> {
    if (candles.length === 0) return;
    await this.init();

    const cols = 8;
    for (const batch of chunkArray(candles, 120)) {
      const params: unknown[] = [];
      const placeholders: string[] = [];
      for (let i = 0; i < batch.length; i++) {
        const c = batch[i];
        const base = i * cols;
        const rowSlots = Array.from({ length: cols }, (_, k) => `$${base + k + 1}`);
        placeholders.push(`(${rowSlots.join(",")})`);
        params.push(
          poolAddress,
          timeframe,
          c.timestampSec,
          c.open,
          c.high,
          c.low,
          c.close,
          c.volumeUsd,
        );
      }

      await this.queryRows(
        `INSERT INTO ohlcv_candles (
          pool_address, timeframe, timestamp_sec, open, high, low, close, volume_usd
        ) VALUES ${placeholders.join(",")}
        ON CONFLICT (pool_address, timeframe, timestamp_sec) DO UPDATE SET
          open = EXCLUDED.open,
          high = EXCLUDED.high,
          low = EXCLUDED.low,
          close = EXCLUDED.close,
          volume_usd = EXCLUDED.volume_usd`,
        params,
      );
    }
  }

  async upsertScoredOutcomes(outcomes: ScoredTokenOutcome[]): Promise<void> {
    if (outcomes.length === 0) return;
    await this.init();

    const cols = 23;
    for (const batch of chunkArray(outcomes, 40)) {
      const params: unknown[] = [];
      const placeholders: string[] = [];
      for (let i = 0; i < batch.length; i++) {
        const o = batch[i];
        const base = i * cols;
        const rowSlots = Array.from({ length: cols }, (_, k) => `$${base + k + 1}`);
        placeholders.push(`(${rowSlots.join(",")})`);
        params.push(
          o.tokenAddress,
          o.poolAddress,
          o.launchpadSlug,
          o.cohortDay,
          o.cohortWeek,
          o.ageDays,
          o.outcomeClass,
          o.score,
          JSON.stringify(o.components),
          o.reweighted,
          o.peakPriceUsd,
          o.launchPriceUsd,
          o.athDrawdownPct,
          o.returnSinceLaunchPct,
          o.peakValuationUsd,
          o.survived1d,
          o.survived7d,
          o.survived30d,
          o.estimatedDaysToDeath,
          o.hitMcap100k,
          o.hitMcap1m,
          o.hitMcap10m,
          o.scoredAt,
        );
      }

      await this.queryRows(
        `INSERT INTO scored_outcomes (
          token_address, pool_address, launchpad_slug, cohort_day, cohort_week,
          age_days, outcome_class, score, components_json, reweighted,
          peak_price_usd, launch_price_usd, ath_drawdown_pct,
          return_since_launch_pct, peak_valuation_usd,
          survived_1d, survived_7d, survived_30d, estimated_days_to_death,
          hit_mcap_100k, hit_mcap_1m, hit_mcap_10m, scored_at
        ) VALUES ${placeholders.join(",")}
        ON CONFLICT (token_address) DO UPDATE SET
          pool_address = EXCLUDED.pool_address,
          launchpad_slug = EXCLUDED.launchpad_slug,
          cohort_day = EXCLUDED.cohort_day,
          cohort_week = EXCLUDED.cohort_week,
          age_days = EXCLUDED.age_days,
          outcome_class = EXCLUDED.outcome_class,
          score = EXCLUDED.score,
          components_json = EXCLUDED.components_json,
          reweighted = EXCLUDED.reweighted,
          peak_price_usd = EXCLUDED.peak_price_usd,
          launch_price_usd = EXCLUDED.launch_price_usd,
          ath_drawdown_pct = EXCLUDED.ath_drawdown_pct,
          return_since_launch_pct = EXCLUDED.return_since_launch_pct,
          peak_valuation_usd = EXCLUDED.peak_valuation_usd,
          survived_1d = EXCLUDED.survived_1d,
          survived_7d = EXCLUDED.survived_7d,
          survived_30d = EXCLUDED.survived_30d,
          estimated_days_to_death = EXCLUDED.estimated_days_to_death,
          hit_mcap_100k = EXCLUDED.hit_mcap_100k,
          hit_mcap_1m = EXCLUDED.hit_mcap_1m,
          hit_mcap_10m = EXCLUDED.hit_mcap_10m,
          scored_at = EXCLUDED.scored_at`,
        params,
      );
    }
  }

  async recordSyncRun(run: SyncRunRecord): Promise<void> {
    await this.init();
    await this.queryRows(
      `INSERT INTO sync_runs (
        started_at, finished_at, tier, status, tokens_synced,
        ohlcv_pools_synced, token_infos_synced, launchpads_covered_json,
        sol_price_usd, notes
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        run.startedAt,
        run.finishedAt,
        run.tier,
        run.status,
        run.tokensSynced,
        run.ohlcvPoolsSynced,
        run.tokenInfosSynced,
        JSON.stringify(run.launchpadsCovered),
        run.solPriceUsd,
        run.notes,
      ],
    );
  }

  async setMetadata(key: string, value: string): Promise<void> {
    await this.init();
    await this.queryRows(
      `INSERT INTO app_metadata (key, value) VALUES ($1, $2)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
      [key, value],
    );
  }

  async getMetadata(key: string): Promise<string | null> {
    await this.init();
    const rows = await this.queryRows(
      `SELECT value FROM app_metadata WHERE key = $1`,
      [key],
    );
    return rows[0] ? toNullableString(rows[0].value) : null;
  }


  async upsertTokenHoldersChart(
    tokenAddress: string,
    days: "7" | "30" | "max",
    points: HolderChartPoint[],
    fetchedAt: string,
  ): Promise<void> {
    await this.init();
    await this.queryRows(
      `INSERT INTO token_holders_chart (token_address, days, points_json, fetched_at)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (token_address, days) DO UPDATE SET
         points_json = excluded.points_json, fetched_at = excluded.fetched_at
       WHERE excluded.fetched_at >= token_holders_chart.fetched_at`,
      [tokenAddress, days, JSON.stringify(points), fetchedAt],
    );
  }

  async getTokenHoldersChart(
    tokenAddress: string,
    days: "7" | "30" | "max",
  ): Promise<{ points: HolderChartPoint[]; fetchedAt: string } | null> {
    await this.init();
    const [row] = await this.queryRows(
      `SELECT points_json, fetched_at FROM token_holders_chart WHERE token_address = $1 AND days = $2`,
      [tokenAddress, days],
    );
    return row ? {
      points: JSON.parse(String(row.points_json)) as HolderChartPoint[],
      fetchedAt: String(row.fetched_at),
    } : null;
  }

  async upsertTokenTopTraders(
    tokenAddress: string,
    traders: TokenTopTraderEntry[],
    fetchedAt: string,
  ): Promise<void> {
    await this.init();
    await this.queryRows(
      `INSERT INTO token_top_traders (token_address, traders_json, fetched_at)
       VALUES ($1, $2, $3)
       ON CONFLICT (token_address) DO UPDATE SET
         traders_json = excluded.traders_json, fetched_at = excluded.fetched_at
       WHERE excluded.fetched_at >= token_top_traders.fetched_at`,
      [tokenAddress, JSON.stringify(traders), fetchedAt],
    );
  }

  async getTokenTopTraders(
    tokenAddress: string,
  ): Promise<{ traders: TokenTopTraderEntry[]; fetchedAt: string } | null> {
    await this.init();
    const [row] = await this.queryRows(
      `SELECT traders_json, fetched_at FROM token_top_traders WHERE token_address = $1`,
      [tokenAddress],
    );
    return row ? {
      traders: JSON.parse(String(row.traders_json)) as TokenTopTraderEntry[],
      fetchedAt: String(row.fetched_at),
    } : null;
  }

  async searchTokens(query: string, limit = 10): Promise<TokenDirectoryEntry[]> {
    const term = query.trim().toLowerCase();
    if (!term || !Number.isFinite(limit) || limit < 1) return [];
    await this.init();
    const sql = `${TOKEN_SEARCH_SELECT}
      WHERE strpos(lower(t.symbol), $1) > 0
         OR strpos(lower(t.name), $1) > 0
         OR strpos(lower(t.token_address), $1) > 0
      ORDER BY o.score DESC, t.reserve_usd DESC, t.token_address ASC
      LIMIT $2`;
    const rows = await this.queryRows(sql, [term, Math.trunc(limit)]);
    return toTokenSearchResults(rows.map((row) => ({
      ...mapRowToTokenPool(row),
      outcome: mapRowToOutcome(row),
    })));
  }

  async getTokenPool(tokenAddress: string): Promise<TokenPoolRecord | null> {
    await this.init();
    const rows = await this.queryRows(
      `SELECT * FROM tokens WHERE token_address = $1`,
      [tokenAddress],
    );
    return rows[0] ? mapRowToTokenPool(rows[0]) : null;
  }

  async listTokenPools(filter?: {
    launchpadSlug?: LaunchpadSlug;
    limit?: number;
    offset?: number;
  }): Promise<TokenPoolRecord[]> {
    await this.init();
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (filter?.launchpadSlug) {
      params.push(filter.launchpadSlug);
      conditions.push(`launchpad_slug = $${params.length}`);
    }

    let query = `SELECT * FROM tokens`;
    if (conditions.length > 0) {
      query += ` WHERE ${conditions.join(" AND ")}`;
    }
    query += ` ORDER BY reserve_usd DESC, token_address ASC`;

    if (typeof filter?.limit === "number" && filter.limit > 0) {
      params.push(Math.trunc(filter.limit));
      query += ` LIMIT $${params.length}`;
    }
    if (typeof filter?.offset === "number" && filter.offset > 0) {
      params.push(Math.trunc(filter.offset));
      query += ` OFFSET $${params.length}`;
    }

    const rows = await this.queryRows(query, params);
    return rows.map(mapRowToTokenPool);
  }

  async getTokenWithOutcome(
    tokenAddress: string,
  ): Promise<TokenWithOutcome | null> {
    await this.init();
    const rows = await this.queryRows(
      `SELECT
        t.*,
        o.token_address AS o_token_address,
        o.pool_address AS o_pool_address,
        o.launchpad_slug AS o_launchpad_slug,
        o.cohort_day,
        o.cohort_week,
        o.age_days,
        o.outcome_class,
        o.score,
        o.components_json,
        o.reweighted,
        o.peak_price_usd,
        o.launch_price_usd,
        o.ath_drawdown_pct,
        o.return_since_launch_pct,
        o.peak_valuation_usd,
        o.survived_1d,
        o.survived_7d,
        o.survived_30d,
        o.estimated_days_to_death,
        o.hit_mcap_100k,
        o.hit_mcap_1m,
        o.hit_mcap_10m,
        o.scored_at
      FROM tokens t
      INNER JOIN scored_outcomes o ON o.token_address = t.token_address
      WHERE t.token_address = $1`,
      [tokenAddress],
    );
    if (!rows[0]) return null;
    return {
      ...mapRowToTokenPool(rows[0]),
      outcome: mapRowToOutcome(rows[0]),
    };
  }

  async listTokensWithOutcomes(
    filter?: TokenQueryFilter,
  ): Promise<TokenWithOutcome[]> {
    await this.init();
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (filter?.launchpadSlug) {
      params.push(filter.launchpadSlug);
      conditions.push(`t.launchpad_slug = $${params.length}`);
    }
    if (filter?.outcomeClass) {
      params.push(filter.outcomeClass);
      conditions.push(`o.outcome_class = $${params.length}`);
    }
    if (filter?.cohortWeek) {
      params.push(filter.cohortWeek);
      conditions.push(`o.cohort_week = $${params.length}`);
    }

    let query = `SELECT
      t.*,
      o.token_address AS o_token_address,
      o.pool_address AS o_pool_address,
      o.launchpad_slug AS o_launchpad_slug,
      o.cohort_day,
      o.cohort_week,
      o.age_days,
      o.outcome_class,
      o.score,
      o.components_json,
      o.reweighted,
      o.peak_price_usd,
      o.launch_price_usd,
      o.ath_drawdown_pct,
      o.return_since_launch_pct,
      o.peak_valuation_usd,
      o.survived_1d,
      o.survived_7d,
      o.survived_30d,
      o.estimated_days_to_death,
      o.hit_mcap_100k,
      o.hit_mcap_1m,
      o.hit_mcap_10m,
      o.scored_at
    FROM tokens t
    INNER JOIN scored_outcomes o ON o.token_address = t.token_address`;

    if (conditions.length > 0) {
      query += ` WHERE ${conditions.join(" AND ")}`;
    }
    query += ` ORDER BY o.score DESC, t.reserve_usd DESC, t.token_address ASC`;

    if (typeof filter?.limit === "number" && filter.limit > 0) {
      params.push(Math.trunc(filter.limit));
      query += ` LIMIT $${params.length}`;
    }
    if (typeof filter?.offset === "number" && filter.offset > 0) {
      params.push(Math.trunc(filter.offset));
      query += ` OFFSET $${params.length}`;
    }

    const rows = await this.queryRows(query, params);
    return rows.map((row) => ({
      ...mapRowToTokenPool(row),
      outcome: mapRowToOutcome(row),
    }));
  }

  async getOhlcvCandles(
    poolAddress: string,
    timeframe: "day" | "hour",
  ): Promise<OhlcvCandle[]> {
    await this.init();
    const rows = await this.queryRows(
      `SELECT timestamp_sec, open, high, low, close, volume_usd
       FROM ohlcv_candles
       WHERE pool_address = $1 AND timeframe = $2
       ORDER BY timestamp_sec ASC`,
      [poolAddress, timeframe],
    );
    return rows.map((row) => ({
      timestampSec: toNumber(row.timestamp_sec, 0),
      open: toNumber(row.open, 0),
      high: toNumber(row.high, 0),
      low: toNumber(row.low, 0),
      close: toNumber(row.close, 0),
      volumeUsd: toNumber(row.volume_usd, 0),
    }));
  }

  async countOhlcvCandlesByPool(
    timeframe: "day" | "hour",
  ): Promise<Map<string, number>> {
    await this.init();
    const rows = await this.queryRows(
      `SELECT pool_address, COUNT(*) AS candle_count
       FROM ohlcv_candles
       WHERE timeframe = $1
       GROUP BY pool_address`,
      [timeframe],
    );
    return new Map(
      rows.map((row) => [
        String(row.pool_address),
        toNumber(row.candle_count, 0),
      ]),
    );
  }

  async getSnapshots(tokenAddress: string): Promise<TokenSnapshotPoint[]> {
    await this.init();
    const rows = await this.queryRows(
      `SELECT token_address, pool_address, captured_at, price_usd, fdv_usd,
              market_cap_usd, reserve_usd, volume_24h_usd, tx_buys_24h,
              tx_sells_24h, unique_traders_24h
       FROM token_snapshots
       WHERE token_address = $1
       ORDER BY captured_at ASC`,
      [tokenAddress],
    );
    return rows.map((row) => ({
      tokenAddress: String(row.token_address),
      poolAddress: String(row.pool_address),
      capturedAt: String(row.captured_at),
      priceUsd: toNullableNumber(row.price_usd),
      fdvUsd: toNullableNumber(row.fdv_usd),
      marketCapUsd: toNullableNumber(row.market_cap_usd),
      reserveUsd: toNumber(row.reserve_usd, 0),
      volume24hUsd: toNumber(row.volume_24h_usd, 0),
      txBuys24h: Math.trunc(toNumber(row.tx_buys_24h, 0)),
      txSells24h: Math.trunc(toNumber(row.tx_sells_24h, 0)),
      uniqueTraders24h: toNullableNumber(row.unique_traders_24h),
    }));
  }

  async getLatestSyncRun(dataOnly = false): Promise<SyncRunRecord | null> {
    await this.init();
    const rows = await this.queryRows(
      `SELECT * FROM sync_runs ${dataOnly ? "WHERE status IN ('success', 'partial') AND tokens_synced > 0 AND (notes IS NULL OR notes NOT LIKE 'Local rescore%')" : ""} ORDER BY id DESC LIMIT 1`,
    );
    return rows[0] ? mapRowToSyncRun(rows[0]) : null;
  }

  async listRecentSyncRuns(limit = 10): Promise<SyncRunRecord[]> {
    await this.init();
    const rows = await this.queryRows(
      `SELECT * FROM sync_runs ORDER BY id DESC LIMIT $1`,
      [Math.max(1, Math.trunc(limit))],
    );
    return rows.map(mapRowToSyncRun);
  }

  async getCacheEntry(cacheKey: string): Promise<CacheEntryRecord | null> {
    await this.init();
    const rows = await this.queryRows(
      `SELECT cache_key, payload_json, fetched_at, expires_at
       FROM api_cache
       WHERE cache_key = $1`,
      [cacheKey],
    );
    if (!rows[0]) return null;
    return {
      cacheKey: String(rows[0].cache_key),
      payloadJson: String(rows[0].payload_json),
      fetchedAt: String(rows[0].fetched_at),
      expiresAt: String(rows[0].expires_at),
    };
  }

  async setCacheEntry(
    cacheKey: string,
    payloadJson: string,
    fetchedAt: string,
    expiresAt: string,
  ): Promise<void> {
    await this.init();
    await this.queryRows(
      `INSERT INTO api_cache (cache_key, payload_json, fetched_at, expires_at)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (cache_key) DO UPDATE SET
         payload_json = EXCLUDED.payload_json,
         fetched_at = EXCLUDED.fetched_at,
         expires_at = EXCLUDED.expires_at`,
      [cacheKey, payloadJson, fetchedAt, expiresAt],
    );
  }
}

const globalForPostgres = globalThis as typeof globalThis & {
  __launchpadPostgresStorage?: PostgresStorageAdapter;
};

export function createPostgresStorage(
  connectionUrl?: string,
): PostgresStorageAdapter {
  return new PostgresStorageAdapter(connectionUrl);
}

export function getPostgresStorage(): PostgresStorageAdapter {
  if (!globalForPostgres.__launchpadPostgresStorage) {
    globalForPostgres.__launchpadPostgresStorage = new PostgresStorageAdapter();
  }
  return globalForPostgres.__launchpadPostgresStorage;
}
