# Launchpad Survival

**Solana Token Cohort & Liquidity Mortality Index** — an entry for the **Long Tail** hackathon (CoinGecko API × Superteam), **Analytics, Data & Media** track.

Launchpad Survival tracks Solana token launches across bonding curves and graduated AMMs from pool creation (`pool_created_at`) to measure **1-day, 7-day, and 30-day survival rates**, liquidity retention, peak ATH drawdown, graduation rates, and deterministic **0–100 composite outcome scores** (`Thriving`, `Surviving`, `Zombie`, `Dead`). Every metric comes strictly from verified CoinGecko / GeckoTerminal API responses persisted in local SQLite—never fabricated baselines.

- Hackathon brief & judging rules: [docs/BRIEF.md](docs/BRIEF.md)
- Verified endpoint & tier matrix: [docs/api-matrix.md](docs/api-matrix.md)
- Scoring & cohort methodology: [docs/METHODOLOGY.md](docs/METHODOLOGY.md)

---

## Quick Start / Setup

### Prerequisites

- **Bun** `>= 1.4` (test runner, script runtime, and package manager)
- **Node.js** `>= 22.5` (provides built-in `node:sqlite` `DatabaseSync` with zero native C++ compilation)

### 1. Install Dependencies

```sh
bun install
```

### 2. Configure Environment (Optional API Key)

```sh
cp .env.example .env
```

- **Keyless Public Mode (works out of the box):** With `COINGECKO_API_KEY=` left blank in `.env`, the app automatically runs in `public` mode—routing onchain Solana requests to **GeckoTerminal Public v2** (`https://api.geckoterminal.com/api/v2`) and market requests to **CoinGecko Public v3** (`https://api.coingecko.com/api/v3`).
- **CoinGecko Analyst / Pro Mode:** Add your hackathon Analyst key (`COINGECKO_API_KEY=...`) to `.env`. `CoinGeckoClient` automatically detects the key, switches to `https://pro-api.coingecko.com/api/v3` (`x-cg-pro-api-key`) at 500 req/min, and unlocks `/onchain/pools/megafilter` age-window sweeps, `/top_holders` (up to 40 wallets), and deep OHLCV history.
- **Demo Mode:** If using a CoinGecko Demo key, set `COINGECKO_API_TIER=demo` in `.env` (or let `CoinGeckoClient` fall back automatically on error code `10011`).
- **Never commit `.env`:** `.env` is gitignored; a leaked API key disqualifies the hackathon entry.

### 3. Sync Data into SQLite

Run a live sync (keyless public or Analyst/Pro depending on `.env`):

```sh
bun run sync
```

Useful CLI flags supported by [`scripts/sync.ts`](scripts/sync.ts):

| Flag | Description |
| --- | --- |
| `--enrich-limit=<n>` | Max pools enriched with daily/hourly OHLCV and `/tokens/{address}/info` (default: `26` on public/demo, `80` on analyst) |
| `--limit-launchpads=<n>` | Cap the number of Solana launchpad DEXes queried (handy for fast local checks) |
| `--rescore-only` | Recompute `scored_outcomes` from existing SQLite `tokens` and `ohlcv_candles` with zero HTTP requests |
| `--db=<path>` | Override the SQLite database path (default: `data/launchpad-survival.db`, or set `LAUNCHPAD_DB_PATH`) |
| `--from-fixtures` | Ingest saved real CoinGecko/GeckoTerminal payloads from [`fixtures/coingecko/`](fixtures/coingecko/MANIFEST.json) for offline verification |

Example offline smoke sync (using captured real API fixtures into a custom SQLite path):

```sh
bun run sync --from-fixtures --db=data/fixtures-preview.db
```

### 4. Start the App

Development server:

```sh
bun run dev
```

Or production build & start:

```sh
bun run build && bun run start
```

Open [http://localhost:3000](http://localhost:3000).

### 5. Verification Commands

```sh
bun test            # Unit, parser, client, storage, scoring, and fixture-sync smoke tests
bun run typecheck   # tsc --noEmit
bun run lint        # eslint .
bun run build       # next build (App Router pages + OG image routes)
```

---

## Routes & Shareables

| Route | Purpose |
| --- | --- |
| [`/`](src/app/page.tsx) | Main Survival Index dashboard (`force-dynamic`): overall KPI strip, zero-sync onboarding guide when DB is empty, launchpad leaderboard, weekly/daily cohort survival chart, automated Weekly Insight Note, thriving & notable-dead spotlights, scoring formula explainer, and Analyst-tier feature matrix. |
| [`/launchpad/[slug]`](src/app/launchpad/%5Bslug%5D/page.tsx) | Per-launchpad cohort deep dive (`force-dynamic` + dynamic metadata): bonding-curve ↔ graduated-AMM cross-links (e.g., `pump-fun` ↔ `pumpswap`), venue KPIs, cohort survival chart, sortable/filterable token roster, and live OG card preview. |
| [`/token/[address]`](src/app/token/%5Baddress%5D/page.tsx) | Token outcome analysis (`force-dynamic` + dynamic metadata): 0–100 score breakdown with proportional re-weighting disclosures, daily/hourly OHLCV chart, security/holder/graduation panel (with Analyst-gated Top-40 wallet callout), and Solscan / GeckoTerminal deep links. |
| [`/api/og/launchpad/[slug]`](src/app/api/og/launchpad/%5Bslug%5D/route.tsx) | Dynamic `1200×630` PNG share card (`nodejs` runtime `ImageResponse`) for any active launchpad slug. |
| [`/api/og/cohort/[cohort]`](src/app/api/og/cohort/%5Bcohort%5D/route.tsx) | Dynamic `1200×630` PNG share card (`nodejs` runtime `ImageResponse`) for `latest` or any `YYYY-MM-DD` UTC cohort day/week key. |

---

## How CoinGecko API Is Used

All CoinGecko and GeckoTerminal traffic runs exclusively server-side through [`CoinGeckoClient`](src/lib/coingecko/client.ts) and Zod payload parsers in [`src/lib/coingecko/parsers.ts`](src/lib/coingecko/parsers.ts). Client components (`src/components/**`) never call upstream APIs or read `COINGECKO_API_KEY`.

- **Snapshot & Cache Architecture:** [`scripts/sync.ts`](scripts/sync.ts) fetches upstream market/onchain data, caches raw JSON responses in the SQLite `api_cache` table (5-minute default TTL keyed by tier, kind, path, and query), stores normalized records in `tokens`, `token_snapshots`, `ohlcv_candles`, `scored_outcomes`, and `sync_runs`, and exits. App Router pages read solely from local SQLite via [`src/lib/app-data.ts`](src/lib/app-data.ts), so page loads never trigger upstream refetches.
- **Public / Keyless Endpoints (`COINGECKO_API_KEY` unset):**
  - `GET /simple/price?ids=solana&vs_currencies=usd` (`api.coingecko.com/api/v3`) for SOL spot price context.
  - `GET /networks/solana/dexes/{dex}/pools` (`api.geckoterminal.com/api/v2`) across active Solana launchpad DEXes (`page=1`, `include=base_token,quote_token,dex`).
  - `GET /networks/solana/new_pools` (`api.geckoterminal.com/api/v2`) for newly created Solana pools.
  - `GET /networks/solana/pools/{address}/ohlcv/{day|hour}` (`api.geckoterminal.com/api/v2`) for peak price, ATH drawdown, launch return, and days-to-death calculations.
  - `GET /networks/solana/tokens/{address}/info` (`api.geckoterminal.com/api/v2`) for bonding-curve graduation (`launchpad_details`), aggregate holder distribution (`top_10`, `11_20`, `21_40`, `rest`), mint/freeze authority, creator holding %, and `gt_score`.
- **CoinGecko Analyst / Pro Upgrades (`COINGECKO_API_KEY` configured on `pro-api.coingecko.com/api/v3`):**
  - `GET /onchain/pools/megafilter` — swept across explicit pool age windows (`0-24h`, `1d-7d`, `7d-30d`, `30d-90d`, `sort=pool_created_at_desc`) for unbiased cohort sampling across all launchpads.
  - `GET /onchain/networks/solana/tokens/{address}/top_holders` — top 40 Solana holder addresses, labels, percentages, and USD values.
  - `500 req/min` rate budget and extended historical OHLCV depth (plus support for `holders_chart` and `/onchain/categories` documented in [`docs/api-matrix.md`](docs/api-matrix.md)).
- **Rate-Limit & Error Hygiene:** `CoinGeckoClient` serializes requests through an interval queue (`150ms` analyst, `650ms` demo, `2500ms` public), honors `Retry-After` headers alongside exponential backoff + jitter on `429`/`5xx`, redacts API keys from error messages, and gracefully degrades if an Analyst endpoint returns `401`/`403`/`10002`/`10005`.

See [docs/api-matrix.md](docs/api-matrix.md) for the complete verified endpoint, schema, and error-code matrix.

---

## How Solana Is Used

Launchpad Survival is built specifically around Solana's onchain launchpad & SPL token mechanics (`network = solana`):

- **13 Active Solana Launchpads + 5 Zero-Pool Venues:** [`SOLANA_LAUNCHPADS`](src/lib/contracts.ts#L50-L194) separates launches via the authoritative onchain DEX relationship (`relationships.dex.data.id`) rather than noisy category tags:
  - **Bonding Curves (12):** `pump-fun`, `raydium-launchlab`, `letsbonk-fun`, `meteora-dbc`, `bags-fm`, `moonshot`, `moonit`, `stonkfun`, `boop-fun`, `daos-fun`, `virtuals-solana`, `printr-v2`.
  - **Graduated AMM (1):** `pumpswap` (`parentLaunchpadSlug: "pump-fun"`, tracking post-graduation survival separately from pre-graduation curves; pool deduplication also prefers graduated AMMs with `>= $100` liquidity over bonding curves).
  - **Zero-Pool Launchpad DEX IDs (5):** [`INACTIVE_SOLANA_LAUNCHPADS`](src/lib/contracts.ts#L200-L209) (`heaven`, `clanker-solana`, `wavebreak`, `token-mill`, `memefun`) returned `200 OK` with empty pool lists in live `GET /networks/solana/dexes` probes and are surfaced transparently on the dashboard.
- **SPL Token Security & Holder Structure:** Extracts Solana-specific `mint_authority` (`yes`/`no`), `freeze_authority` (`yes`/`no`), `developer_address`, `developer_holding_percentage`, and Solana's `{ top_10, 11_20, 21_40, rest }` holder distribution buckets from `/tokens/{address}/info`.
- **Bonding-Curve Graduation Tracking:** Parses `launchpad_details` (`graduation_percentage`, `completed`, `completed_at`, `migrated_destination_pool_address`) to distinguish tokens still on bonding curves from tokens that migrated to AMMs (`pumpswap`, `meteora-damm-v2`, etc.).
- **Onchain Deep Links:** Every token page links directly to **Solscan** (`https://solscan.io/token/<mint>`) and **GeckoTerminal** (`https://www.geckoterminal.com/solana/pools/<pool>`).

---

## Architecture & Storage Swappability

- **Contracts (`src/lib/contracts.ts`):** Runtime-agnostic TypeScript interfaces (`TokenPoolRecord`, `ScoredTokenOutcome`, `StorageAdapter`, page DTOs) shared across ingestion, scoring, and UI.
- **Pure Scoring Engine (`src/lib/scoring/`):** Zero I/O or framework dependencies; deterministically computes 0–100 scores, proportional re-weighting, survival horizons (`1d`/`7d`/`30d`), leaderboard rows, cohort curves, and the editorial `WeeklyInsightNote`.
- **Swappable Persistence (`src/lib/storage/sqlite.ts`):** `SqliteStorageAdapter` implements the async `StorageAdapter` interface using Node's built-in `node:sqlite` (`WAL` mode + `busy_timeout = 5000`), allowing a future hosted Postgres adapter to drop in without modifying `scripts/` or `src/app/`.
- **Server-Only Read Layer (`src/lib/app-data.ts`):** Enforces `import "server-only"`, loads SQLite state, runs pure aggregations, and passes typed DTOs to App Router server components and OG image routes.

---

## Screenshots

Per [`docs/BRIEF.md`](docs/BRIEF.md), 2–4 screenshots / GIFs of the live synced dashboard (overall leaderboard, cohort survival chart, token 0–100 breakdown, and generated `/api/og/*` share cards) will be captured and linked here prior to final public hackathon submission.

---

## Attribution

Market data and on-chain DEX data are powered by [CoinGecko API](https://www.coingecko.com/en/api) and [GeckoTerminal](https://www.geckoterminal.com), attributed across the UI and generated share cards in accordance with the [CoinGecko Brand Attribution Guide](https://brand.coingecko.com/resources/attribution-guide). Launchpad Survival is an independent hackathon project and is not affiliated with, sponsored by, or endorsed by CoinGecko.
