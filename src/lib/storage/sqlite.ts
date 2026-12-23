import fs from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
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

export function resolveDefaultDbPath(): string {
  const configured = process.env.LAUNCHPAD_DB_PATH?.trim();
  if (configured) {
    return configured === ":memory:" ? ":memory:" : path.resolve(configured);
  }
  return path.join(process.cwd(), "data", "launchpad-survival.db");
}

function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function toNumber(value: unknown, fallback = 0): number {
  const num = toNullableNumber(value);
  return num ?? fallback;
}

function toNullableString(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  return String(value);
}

function boolToInt(value: boolean): number {
  return value ? 1 : 0;
}

function nullableBoolToInt(value: boolean | null): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  return value ? 1 : 0;
}

function intToNullableBool(value: unknown): boolean | null {
  if (value === null || value === undefined) {
    return null;
  }
  return Number(value) !== 0;
}

type SqlRow = Record<string, unknown>;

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
    reweighted: Number(row.reweighted) !== 0,
    peakPriceUsd: toNullableNumber(row.peak_price_usd),
    launchPriceUsd: toNullableNumber(row.launch_price_usd),
    athDrawdownPct: toNullableNumber(row.ath_drawdown_pct),
    returnSinceLaunchPct: toNullableNumber(row.return_since_launch_pct),
    peakValuationUsd: toNullableNumber(row.peak_valuation_usd),
    survived1d: intToNullableBool(row.survived_1d),
    survived7d: intToNullableBool(row.survived_7d),
    survived30d: intToNullableBool(row.survived_30d),
    estimatedDaysToDeath: toNullableNumber(row.estimated_days_to_death),
    hitMcap100k: Number(row.hit_mcap_100k) !== 0,
    hitMcap1m: Number(row.hit_mcap_1m) !== 0,
    hitMcap10m: Number(row.hit_mcap_10m) !== 0,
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

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS tokens (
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
  price_usd REAL,
  fdv_usd REAL,
  market_cap_usd REAL,
  effective_valuation_usd REAL,
  reserve_usd REAL NOT NULL,
  volume_24h_usd REAL NOT NULL,
  volume_6h_usd REAL,
  volume_1h_usd REAL,
  tx_buys_24h INTEGER NOT NULL,
  tx_sells_24h INTEGER NOT NULL,
  unique_traders_24h INTEGER,
  price_change_24h_pct REAL,
  locked_liquidity_pct REAL,
  security_and_holders_json TEXT,
  data_source TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tokens_launchpad
  ON tokens (launchpad_slug);
CREATE INDEX IF NOT EXISTS idx_tokens_pool
  ON tokens (pool_address);

CREATE TABLE IF NOT EXISTS token_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_address TEXT NOT NULL,
  pool_address TEXT NOT NULL,
  captured_at TEXT NOT NULL,
  price_usd REAL,
  fdv_usd REAL,
  market_cap_usd REAL,
  reserve_usd REAL NOT NULL,
  volume_24h_usd REAL NOT NULL,
  tx_buys_24h INTEGER NOT NULL,
  tx_sells_24h INTEGER NOT NULL,
  unique_traders_24h INTEGER,
  UNIQUE (token_address, captured_at),
  FOREIGN KEY (token_address) REFERENCES tokens (token_address) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_snapshots_token_time
  ON token_snapshots (token_address, captured_at);

CREATE TABLE IF NOT EXISTS ohlcv_candles (
  pool_address TEXT NOT NULL,
  timeframe TEXT NOT NULL,
  timestamp_sec INTEGER NOT NULL,
  open REAL NOT NULL,
  high REAL NOT NULL,
  low REAL NOT NULL,
  close REAL NOT NULL,
  volume_usd REAL NOT NULL,
  PRIMARY KEY (pool_address, timeframe, timestamp_sec)
);

CREATE TABLE IF NOT EXISTS scored_outcomes (
  token_address TEXT PRIMARY KEY,
  pool_address TEXT NOT NULL,
  launchpad_slug TEXT NOT NULL,
  cohort_day TEXT NOT NULL,
  cohort_week TEXT NOT NULL,
  age_days REAL NOT NULL,
  outcome_class TEXT NOT NULL,
  score REAL NOT NULL,
  components_json TEXT NOT NULL,
  reweighted INTEGER NOT NULL,
  peak_price_usd REAL,
  launch_price_usd REAL,
  ath_drawdown_pct REAL,
  return_since_launch_pct REAL,
  peak_valuation_usd REAL,
  survived_1d INTEGER,
  survived_7d INTEGER,
  survived_30d INTEGER,
  estimated_days_to_death REAL,
  hit_mcap_100k INTEGER NOT NULL,
  hit_mcap_1m INTEGER NOT NULL,
  hit_mcap_10m INTEGER NOT NULL,
  scored_at TEXT NOT NULL,
  FOREIGN KEY (token_address) REFERENCES tokens (token_address) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_outcomes_launchpad_score
  ON scored_outcomes (launchpad_slug, score DESC);
CREATE INDEX IF NOT EXISTS idx_outcomes_cohort_week
  ON scored_outcomes (cohort_week);

CREATE TABLE IF NOT EXISTS sync_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  started_at TEXT NOT NULL,
  finished_at TEXT NOT NULL,
  tier TEXT NOT NULL,
  status TEXT NOT NULL,
  tokens_synced INTEGER NOT NULL,
  ohlcv_pools_synced INTEGER NOT NULL,
  token_infos_synced INTEGER NOT NULL,
  launchpads_covered_json TEXT NOT NULL,
  sol_price_usd REAL,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS app_metadata (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS api_cache (
  cache_key TEXT PRIMARY KEY,
  payload_json TEXT NOT NULL,
  fetched_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS token_holders_chart (
  token_address TEXT NOT NULL,
  days TEXT NOT NULL,
  points_json TEXT NOT NULL,
  fetched_at TEXT NOT NULL,
  PRIMARY KEY (token_address, days)
);

CREATE TABLE IF NOT EXISTS token_top_traders (
  token_address TEXT NOT NULL PRIMARY KEY,
  traders_json TEXT NOT NULL,
  fetched_at TEXT NOT NULL
);
`;

export class SqliteStorageAdapter implements StorageAdapter {
  readonly dbPath: string;
  private db: DatabaseSync | null = null;
  private initialized = false;

  constructor(dbPath?: string) {
    this.dbPath = dbPath ?? resolveDefaultDbPath();
  }

  private ensureDb(): DatabaseSync {
    if (!this.db) {
      if (this.dbPath !== ":memory:") {
        fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
      }
      this.db = new DatabaseSync(this.dbPath);
      this.db.exec("PRAGMA busy_timeout = 5000;");
      if (this.dbPath !== ":memory:") {
        this.db.exec("PRAGMA journal_mode = WAL;");
      }
      this.db.exec("PRAGMA foreign_keys = ON;");
    }
    if (!this.initialized) {
      this.db.exec(SCHEMA_SQL);
      this.initialized = true;
    }
    return this.db;
  }

  private runInTransaction(db: DatabaseSync, fn: () => void): void {
    db.exec("BEGIN IMMEDIATE;");
    try {
      fn();
      db.exec("COMMIT;");
    } catch (err) {
      try {
        db.exec("ROLLBACK;");
      } catch {
        // Ignore rollback failure after original error.
      }
      throw err;
    }
  }

  async init(): Promise<void> {
    this.ensureDb();
  }

  async close(): Promise<void> {
    if (this.db) {
      this.db.close();
      this.db = null;
      this.initialized = false;
    }
  }

  async upsertTokenPools(records: TokenPoolRecord[]): Promise<void> {
    if (records.length === 0) {
      return;
    }
    const db = this.ensureDb();
    const stmt = db.prepare(`
      INSERT INTO tokens (
        token_address,
        pool_address,
        launchpad_slug,
        dex_id,
        name,
        symbol,
        pool_name,
        image_url,
        quote_token_symbol,
        pool_created_at,
        snapshot_at,
        price_usd,
        fdv_usd,
        market_cap_usd,
        effective_valuation_usd,
        reserve_usd,
        volume_24h_usd,
        volume_6h_usd,
        volume_1h_usd,
        tx_buys_24h,
        tx_sells_24h,
        unique_traders_24h,
        price_change_24h_pct,
        locked_liquidity_pct,
        security_and_holders_json,
        data_source
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      )
      ON CONFLICT(token_address) DO UPDATE SET
        pool_address = excluded.pool_address,
        launchpad_slug = excluded.launchpad_slug,
        dex_id = excluded.dex_id,
        name = excluded.name,
        symbol = excluded.symbol,
        pool_name = excluded.pool_name,
        image_url = COALESCE(excluded.image_url, tokens.image_url),
        quote_token_symbol = excluded.quote_token_symbol,
        pool_created_at = excluded.pool_created_at,
        snapshot_at = excluded.snapshot_at,
        price_usd = excluded.price_usd,
        fdv_usd = excluded.fdv_usd,
        market_cap_usd = excluded.market_cap_usd,
        effective_valuation_usd = excluded.effective_valuation_usd,
        reserve_usd = excluded.reserve_usd,
        volume_24h_usd = excluded.volume_24h_usd,
        volume_6h_usd = excluded.volume_6h_usd,
        volume_1h_usd = excluded.volume_1h_usd,
        tx_buys_24h = excluded.tx_buys_24h,
        tx_sells_24h = excluded.tx_sells_24h,
        unique_traders_24h = excluded.unique_traders_24h,
        price_change_24h_pct = excluded.price_change_24h_pct,
        locked_liquidity_pct = COALESCE(excluded.locked_liquidity_pct, tokens.locked_liquidity_pct),
        security_and_holders_json = COALESCE(excluded.security_and_holders_json, tokens.security_and_holders_json),
        data_source = excluded.data_source
    `);

    this.runInTransaction(db, () => {
      for (const r of records) {
        stmt.run(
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
    });
  }

  async insertSnapshots(snapshots: TokenSnapshotPoint[]): Promise<void> {
    if (snapshots.length === 0) {
      return;
    }
    const db = this.ensureDb();
    const stmt = db.prepare(`
      INSERT INTO token_snapshots (
        token_address,
        pool_address,
        captured_at,
        price_usd,
        fdv_usd,
        market_cap_usd,
        reserve_usd,
        volume_24h_usd,
        tx_buys_24h,
        tx_sells_24h,
        unique_traders_24h
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(token_address, captured_at) DO UPDATE SET
        pool_address = excluded.pool_address,
        price_usd = excluded.price_usd,
        fdv_usd = excluded.fdv_usd,
        market_cap_usd = excluded.market_cap_usd,
        reserve_usd = excluded.reserve_usd,
        volume_24h_usd = excluded.volume_24h_usd,
        tx_buys_24h = excluded.tx_buys_24h,
        tx_sells_24h = excluded.tx_sells_24h,
        unique_traders_24h = excluded.unique_traders_24h
    `);

    this.runInTransaction(db, () => {
      for (const s of snapshots) {
        stmt.run(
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
    });
  }

  async upsertOhlcvCandles(
    poolAddress: string,
    timeframe: "day" | "hour",
    candles: OhlcvCandle[],
  ): Promise<void> {
    if (candles.length === 0) {
      return;
    }
    const db = this.ensureDb();
    const stmt = db.prepare(`
      INSERT INTO ohlcv_candles (
        pool_address,
        timeframe,
        timestamp_sec,
        open,
        high,
        low,
        close,
        volume_usd
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(pool_address, timeframe, timestamp_sec) DO UPDATE SET
        open = excluded.open,
        high = excluded.high,
        low = excluded.low,
        close = excluded.close,
        volume_usd = excluded.volume_usd
    `);

    this.runInTransaction(db, () => {
      for (const c of candles) {
        stmt.run(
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
    });
  }

  async upsertScoredOutcomes(outcomes: ScoredTokenOutcome[]): Promise<void> {
    if (outcomes.length === 0) {
      return;
    }
    const db = this.ensureDb();
    const stmt = db.prepare(`
      INSERT INTO scored_outcomes (
        token_address,
        pool_address,
        launchpad_slug,
        cohort_day,
        cohort_week,
        age_days,
        outcome_class,
        score,
        components_json,
        reweighted,
        peak_price_usd,
        launch_price_usd,
        ath_drawdown_pct,
        return_since_launch_pct,
        peak_valuation_usd,
        survived_1d,
        survived_7d,
        survived_30d,
        estimated_days_to_death,
        hit_mcap_100k,
        hit_mcap_1m,
        hit_mcap_10m,
        scored_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      )
      ON CONFLICT(token_address) DO UPDATE SET
        pool_address = excluded.pool_address,
        launchpad_slug = excluded.launchpad_slug,
        cohort_day = excluded.cohort_day,
        cohort_week = excluded.cohort_week,
        age_days = excluded.age_days,
        outcome_class = excluded.outcome_class,
        score = excluded.score,
        components_json = excluded.components_json,
        reweighted = excluded.reweighted,
        peak_price_usd = excluded.peak_price_usd,
        launch_price_usd = excluded.launch_price_usd,
        ath_drawdown_pct = excluded.ath_drawdown_pct,
        return_since_launch_pct = excluded.return_since_launch_pct,
        peak_valuation_usd = excluded.peak_valuation_usd,
        survived_1d = excluded.survived_1d,
        survived_7d = excluded.survived_7d,
        survived_30d = excluded.survived_30d,
        estimated_days_to_death = excluded.estimated_days_to_death,
        hit_mcap_100k = excluded.hit_mcap_100k,
        hit_mcap_1m = excluded.hit_mcap_1m,
        hit_mcap_10m = excluded.hit_mcap_10m,
        scored_at = excluded.scored_at
    `);

    this.runInTransaction(db, () => {
      for (const o of outcomes) {
        stmt.run(
          o.tokenAddress,
          o.poolAddress,
          o.launchpadSlug,
          o.cohortDay,
          o.cohortWeek,
          o.ageDays,
          o.outcomeClass,
          o.score,
          JSON.stringify(o.components),
          boolToInt(o.reweighted),
          o.peakPriceUsd,
          o.launchPriceUsd,
          o.athDrawdownPct,
          o.returnSinceLaunchPct,
          o.peakValuationUsd,
          nullableBoolToInt(o.survived1d),
          nullableBoolToInt(o.survived7d),
          nullableBoolToInt(o.survived30d),
          o.estimatedDaysToDeath,
          boolToInt(o.hitMcap100k),
          boolToInt(o.hitMcap1m),
          boolToInt(o.hitMcap10m),
          o.scoredAt,
        );
      }
    });
  }

  async recordSyncRun(run: SyncRunRecord): Promise<void> {
    const db = this.ensureDb();
    db.prepare(
      `
      INSERT INTO sync_runs (
        started_at,
        finished_at,
        tier,
        status,
        tokens_synced,
        ohlcv_pools_synced,
        token_infos_synced,
        launchpads_covered_json,
        sol_price_usd,
        notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    ).run(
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
    );
  }

  async setMetadata(key: string, value: string): Promise<void> {
    const db = this.ensureDb();
    db.prepare(
      `
      INSERT INTO app_metadata (key, value) VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `,
    ).run(key, value);
  }

  async getMetadata(key: string): Promise<string | null> {
    const db = this.ensureDb();
    const row = db
      .prepare("SELECT value FROM app_metadata WHERE key = ?")
      .get(key) as SqlRow | undefined;
    return row ? String(row.value) : null;
  }


  async upsertTokenHoldersChart(
    tokenAddress: string,
    days: "7" | "30" | "max",
    points: HolderChartPoint[],
    fetchedAt: string,
  ): Promise<void> {
    const db = this.ensureDb();
    db.prepare(
      `INSERT INTO token_holders_chart (token_address, days, points_json, fetched_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT (token_address, days) DO UPDATE SET
         points_json = excluded.points_json, fetched_at = excluded.fetched_at
       WHERE excluded.fetched_at >= token_holders_chart.fetched_at`,
    ).run(tokenAddress, days, JSON.stringify(points), fetchedAt);
  }

  async getTokenHoldersChart(
    tokenAddress: string,
    days: "7" | "30" | "max",
  ): Promise<{ points: HolderChartPoint[]; fetchedAt: string } | null> {
    const db = this.ensureDb();
    const row = db.prepare(
      `SELECT points_json, fetched_at FROM token_holders_chart WHERE token_address = ? AND days = ?`,
    ).get(tokenAddress, days) as SqlRow | undefined;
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
    const db = this.ensureDb();
    db.prepare(
      `INSERT INTO token_top_traders (token_address, traders_json, fetched_at)
       VALUES (?, ?, ?)
       ON CONFLICT (token_address) DO UPDATE SET
         traders_json = excluded.traders_json, fetched_at = excluded.fetched_at
       WHERE excluded.fetched_at >= token_top_traders.fetched_at`,
    ).run(tokenAddress, JSON.stringify(traders), fetchedAt);
  }

  async getTokenTopTraders(
    tokenAddress: string,
  ): Promise<{ traders: TokenTopTraderEntry[]; fetchedAt: string } | null> {
    const db = this.ensureDb();
    const row = db.prepare(
      `SELECT traders_json, fetched_at FROM token_top_traders WHERE token_address = ?`,
    ).get(tokenAddress) as SqlRow | undefined;
    return row ? {
      traders: JSON.parse(String(row.traders_json)) as TokenTopTraderEntry[],
      fetchedAt: String(row.fetched_at),
    } : null;
  }

  async searchTokens(query: string, limit = 10): Promise<TokenDirectoryEntry[]> {
    const term = query.trim().toLowerCase();
    if (!term || !Number.isFinite(limit) || limit < 1) return [];
    const db = this.ensureDb();
    const sql = `${TOKEN_SEARCH_SELECT}
      WHERE instr(lower(t.symbol), ?) > 0
         OR instr(lower(t.name), ?) > 0
         OR instr(lower(t.token_address), ?) > 0
      ORDER BY o.score DESC, t.reserve_usd DESC, t.token_address ASC
      LIMIT ?`;
    const rows = db.prepare(sql).all(term, term, term, Math.trunc(limit)) as SqlRow[];
    return toTokenSearchResults(rows.map((row) => ({
      ...mapRowToTokenPool(row),
      outcome: mapRowToOutcome(row),
    })));
  }

  async getTokenPool(tokenAddress: string): Promise<TokenPoolRecord | null> {
    const db = this.ensureDb();
    const row = db
      .prepare("SELECT * FROM tokens WHERE token_address = ?")
      .get(tokenAddress) as SqlRow | undefined;
    return row ? mapRowToTokenPool(row) : null;
  }

  async listTokenPools(filter?: {
    launchpadSlug?: LaunchpadSlug;
    limit?: number;
    offset?: number;
  }): Promise<TokenPoolRecord[]> {
    const db = this.ensureDb();
    const conditions: string[] = [];
    const params: SQLInputValue[] = [];

    if (filter?.launchpadSlug) {
      conditions.push("launchpad_slug = ?");
      params.push(filter.launchpadSlug);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    let limitClause = "";
    if (filter?.limit !== undefined) {
      limitClause = " LIMIT ?";
      params.push(filter.limit);
      if (filter.offset !== undefined) {
        limitClause += " OFFSET ?";
        params.push(filter.offset);
      }
    } else if (filter?.offset !== undefined) {
      limitClause = " LIMIT -1 OFFSET ?";
      params.push(filter.offset);
    }

    const rows = db
      .prepare(
        `SELECT * FROM tokens ${whereClause} ORDER BY reserve_usd DESC, token_address ASC${limitClause}`,
      )
      .all(...params) as SqlRow[];

    return rows.map(mapRowToTokenPool);
  }

  async getTokenWithOutcome(
    tokenAddress: string,
  ): Promise<TokenWithOutcome | null> {
    const db = this.ensureDb();
    const row = db
      .prepare(
        `
      SELECT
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
      INNER JOIN scored_outcomes o ON t.token_address = o.token_address
      WHERE t.token_address = ?
    `,
      )
      .get(tokenAddress) as SqlRow | undefined;

    if (!row) {
      return null;
    }

    return {
      ...mapRowToTokenPool(row),
      outcome: mapRowToOutcome(row),
    };
  }

  async listTokensWithOutcomes(
    filter?: TokenQueryFilter,
  ): Promise<TokenWithOutcome[]> {
    const db = this.ensureDb();
    const conditions: string[] = [];
    const params: SQLInputValue[] = [];

    if (filter?.launchpadSlug) {
      conditions.push("t.launchpad_slug = ?");
      params.push(filter.launchpadSlug);
    }
    if (filter?.outcomeClass) {
      conditions.push("o.outcome_class = ?");
      params.push(filter.outcomeClass);
    }
    if (filter?.cohortWeek) {
      conditions.push("o.cohort_week = ?");
      params.push(filter.cohortWeek);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    let limitClause = "";
    if (filter?.limit !== undefined) {
      limitClause = " LIMIT ?";
      params.push(filter.limit);
      if (filter.offset !== undefined) {
        limitClause += " OFFSET ?";
        params.push(filter.offset);
      }
    } else if (filter?.offset !== undefined) {
      limitClause = " LIMIT -1 OFFSET ?";
      params.push(filter.offset);
    }

    const rows = db
      .prepare(
        `
      SELECT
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
      INNER JOIN scored_outcomes o ON t.token_address = o.token_address
      ${whereClause}
      ORDER BY o.score DESC, t.reserve_usd DESC, t.token_address ASC
      ${limitClause}
    `,
      )
      .all(...params) as SqlRow[];

    return rows.map((row) => ({
      ...mapRowToTokenPool(row),
      outcome: mapRowToOutcome(row),
    }));
  }

  async getOhlcvCandles(
    poolAddress: string,
    timeframe: "day" | "hour",
  ): Promise<OhlcvCandle[]> {
    const db = this.ensureDb();
    const rows = db
      .prepare(
        `
      SELECT timestamp_sec, open, high, low, close, volume_usd
      FROM ohlcv_candles
      WHERE pool_address = ? AND timeframe = ?
      ORDER BY timestamp_sec ASC
    `,
      )
      .all(poolAddress, timeframe) as SqlRow[];

    return rows.map((row) => ({
      timestampSec: Math.trunc(toNumber(row.timestamp_sec)),
      open: toNumber(row.open),
      high: toNumber(row.high),
      low: toNumber(row.low),
      close: toNumber(row.close),
      volumeUsd: toNumber(row.volume_usd),
    }));
  }

  async countOhlcvCandlesByPool(
    timeframe: "day" | "hour",
  ): Promise<Map<string, number>> {
    const db = this.ensureDb();
    const rows = db
      .prepare(
        `
      SELECT pool_address, COUNT(*) AS candle_count
      FROM ohlcv_candles
      WHERE timeframe = ?
      GROUP BY pool_address
    `,
      )
      .all(timeframe) as SqlRow[];
    return new Map(
      rows.map((row) => [String(row.pool_address), toNumber(row.candle_count)]),
    );
  }

  async getSnapshots(tokenAddress: string): Promise<TokenSnapshotPoint[]> {
    const db = this.ensureDb();
    const rows = db
      .prepare(
        `
      SELECT
        token_address,
        pool_address,
        captured_at,
        price_usd,
        fdv_usd,
        market_cap_usd,
        reserve_usd,
        volume_24h_usd,
        tx_buys_24h,
        tx_sells_24h,
        unique_traders_24h
      FROM token_snapshots
      WHERE token_address = ?
      ORDER BY captured_at ASC
    `,
      )
      .all(tokenAddress) as SqlRow[];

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
    const db = this.ensureDb();
    const row = db
      .prepare(`SELECT * FROM sync_runs ${dataOnly ? "WHERE status IN ('success', 'partial') AND tokens_synced > 0 AND (notes IS NULL OR notes NOT LIKE 'Local rescore%')" : ""} ORDER BY id DESC LIMIT 1`)
      .get() as SqlRow | undefined;
    return row ? mapRowToSyncRun(row) : null;
  }

  async listRecentSyncRuns(limit = 10): Promise<SyncRunRecord[]> {
    const db = this.ensureDb();
    const rows = db
      .prepare("SELECT * FROM sync_runs ORDER BY id DESC LIMIT ?")
      .all(limit) as SqlRow[];
    return rows.map(mapRowToSyncRun);
  }

  async getCacheEntry(cacheKey: string): Promise<CacheEntryRecord | null> {
    const db = this.ensureDb();
    const row = db
      .prepare("SELECT * FROM api_cache WHERE cache_key = ?")
      .get(cacheKey) as SqlRow | undefined;
    if (!row) {
      return null;
    }
    return {
      cacheKey: String(row.cache_key),
      payloadJson: String(row.payload_json),
      fetchedAt: String(row.fetched_at),
      expiresAt: String(row.expires_at),
    };
  }

  async setCacheEntry(
    cacheKey: string,
    payloadJson: string,
    fetchedAt: string,
    expiresAt: string,
  ): Promise<void> {
    const db = this.ensureDb();
    db.prepare(
      `
      INSERT INTO api_cache (cache_key, payload_json, fetched_at, expires_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(cache_key) DO UPDATE SET
        payload_json = excluded.payload_json,
        fetched_at = excluded.fetched_at,
        expires_at = excluded.expires_at
    `,
    ).run(cacheKey, payloadJson, fetchedAt, expiresAt);
  }
}

export function createSqliteStorage(dbPath?: string): SqliteStorageAdapter {
  return new SqliteStorageAdapter(dbPath);
}

const globalForStorage = globalThis as typeof globalThis & {
  __launchpadSqliteStorage?: SqliteStorageAdapter;
};

export function getSqliteStorage(): SqliteStorageAdapter {
  const targetPath = resolveDefaultDbPath();
  const existing = globalForStorage.__launchpadSqliteStorage;
  if (existing && existing.dbPath === targetPath) {
    return existing;
  }
  const instance = createSqliteStorage(targetPath);
  globalForStorage.__launchpadSqliteStorage = instance;
  return instance;
}
