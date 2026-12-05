# Launchpad Survival — A Day in the Trenches

**A 24-Hour Solana Launchpad Survival Replay & Forensic Trench Report** — an entry for the **Long Tail** hackathon (CoinGecko API × Superteam), **Analytics, Data & Media** track.

Launchpad Survival turns live Solana launchpad pool data from CoinGecko and GeckoTerminal into one unified, watch-first experience on [`/`](src/app/page.tsx):

- **Day Replay (Default Core View):** Watch real Solana token launches enter a *The Last Stand*-inspired trench barricade across a dynamic **24-hour UTC launch clock (`00:00 → 23:59 UTC`)** with a scrubbable hourly histogram bar. A lone Trench Lookout holds watch beside a glowing emerald **Safe Gate** as real launches emerge by their forensic onchain verdict:
  - **Rugs** (crimson brutes — pools that crashed `80%+` below their ATH or `75%+` in 24h, survivors included, or drew real volume and then drained; exact thresholds in [docs/METHODOLOGY.md](docs/METHODOLOGY.md) §5)
  - **Copycats** (flickering amber doppelgängers — duplicate-ticker clone swarms like `$SFC ×7`, `$MAPLE ×4`, `$BUFFETT ×3`)
  - **Dead & Zombies** (flatlined pools and stalled bonding curves)
  - **Survivors** (emerald flare runners carrying signal beacons safely through the Safe Gate)
  Click any token on the battlefield or live feed to inspect its plain-English verdict, liquidity, 24h volume, and full autopsy—or click **Day Summary** for the instant end-of-day tally, X recap copy, and `1200×630` share card.
- **Trench Report (`/?mode=report`):** A clean, editorial intelligence brief designed to be read in 30 seconds and shared—featuring auto-generated daily highlights, a live `1200×630` Daily Trench Card PNG, a 7-column Launchpad Survival Table across 13 Solana venues, Clone Swarm Watch, and transparent classification rules.

Every single token, launch timestamp, clone swarm, rug signal, and survival metric comes strictly from verified CoinGecko / GeckoTerminal API responses persisted in Neon Postgres (production) or local SQLite (zero-config local runs)—never fabricated baselines.

- **Live Production App:** [https://dayinthetrenches.vercel.app](https://dayinthetrenches.vercel.app)
- **Trench Report View:** [https://dayinthetrenches.vercel.app/?mode=report](https://dayinthetrenches.vercel.app/?mode=report)
- **Hackathon brief & judging rules:** [docs/BRIEF.md](docs/BRIEF.md)
- **Verified endpoint & tier matrix:** [docs/api-matrix.md](docs/api-matrix.md)
- **Scoring & cohort methodology:** [docs/METHODOLOGY.md](docs/METHODOLOGY.md)

---

## Screenshots

### 1. 24-Hour Day in the Trenches Replay (`/` — Dusk Sky, Safe Gate, Rugs, Copycats & Survivors)
![24-Hour Day in the Trenches Replay](docs/screenshots/01-day-replay.png)

### 2. End-of-Day Trench Summary (`24:00 UTC` — Verdict Counts, Standouts & X Recap)
![End-of-Day Trench Summary](docs/screenshots/02-day-summary.png)

### 3. Trench Report (`/?mode=report` — Headline, Daily Brief, Live 1200×630 Card & Launchpad Survival Table)
![Trench Report](docs/screenshots/03-trench-report.png)

### 4. Token Forensic Autopsy (`/token/[address]` — Verdict, OHLCV & Top-40 Solana Wallets)
![Token Forensic Autopsy](docs/screenshots/04-token-autopsy.png)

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
- **CoinGecko Analyst / Pro Mode:** Add your Analyst key (`COINGECKO_API_KEY=...`) to `.env`. `CoinGeckoClient` automatically switches to `https://pro-api.coingecko.com/api/v3` (`x-cg-pro-api-key`) at 500 req/min, unlocking `/onchain/pools/megafilter` age-window sweeps, `/top_holders` (up to 40 wallets), and deep OHLCV history.
- **Demo Mode:** If using a CoinGecko Demo key, set `COINGECKO_API_TIER=demo` in `.env` (or let `CoinGeckoClient` fall back automatically on error code `10011`).
- **Never commit `.env`:** `.env` is gitignored; `.env.example` contains variable names only.

### 3. Sync Data into Database (Local SQLite or Neon Postgres)

By default, leaving `DATABASE_URL` unset uses zero-config local SQLite (`data/launchpad-survival.db`). Setting `DATABASE_URL` automatically targets Neon Postgres (`@neondatabase/serverless`) for hosted Vercel deployments.

Run a live sync:

```sh
bun run sync
```

Useful CLI flags supported by [`scripts/sync.ts`](scripts/sync.ts):

| Flag | Description |
| --- | --- |
| `--enrich-limit=<n>` | Max pools enriched with daily/hourly OHLCV and `/tokens/{address}/info` (default: `26` on public/demo, `80` on analyst) |
| `--limit-launchpads=<n>` | Cap the number of Solana launchpad DEXes queried (handy for fast local checks) |
| `--rescore-only` | Recompute `scored_outcomes` from existing persisted `tokens` and `ohlcv_candles` with zero HTTP requests |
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
bun test            # 46 tests (trench forensic classifier, 24h replay engine, scoring, parsers, client, storage)
bun run typecheck   # tsc --noEmit
bun run lint        # eslint .
bun run build       # next build (App Router pages + OG PNG image routes)
```

---

## Routes & Shareables

| Route | Purpose |
| --- | --- |
| [`/`](src/app/page.tsx) | **Day Replay** (default) with instant **`Day Replay` ↔ `Trench Report`** (`/?mode=report`) toggle and Launchpad scope selector. Includes the 24-hour UTC Last Stand replay canvas, scrubbable hourly launch timeline, live Token Forensic Verdict drawer, End-of-Day Summary with Copy X Recap, and 4-tab **What Happened in the Trenches** explorer (`Rugs`, `Copycats`, `Dead & Zombies`, `Survivors`). |
| [`/launchpad/[slug]`](src/app/launchpad/%5Bslug%5D/page.tsx) | Per-launchpad Trench breakdown (`force-dynamic` + dynamic metadata): bonding-curve ↔ graduated-AMM cross-links (e.g., `pump-fun` ↔ `pumpswap`), 4 trench counters, tabbed forensic explorer, and live `1200×630` Sector Trench Card PNG preview. |
| [`/token/[address]`](src/app/token/%5Baddress%5D/page.tsx) | Token Forensic Autopsy (`force-dynamic` + dynamic metadata): bold `SURVIVOR / RUGGED / COPYCAT / DEAD / ZOMBIE` banner with plain-English diagnosis, Clone Swarm sibling alert (when part of a duplicate ticker cluster), 4 KPI tiles, OHLCV chart, SPL Security & Top-40 Solana wallets, expandable 0–100 score breakdown, and Solscan / GeckoTerminal deep links. |
| [`/api/og/cohort/[cohort]`](src/app/api/og/cohort/%5Bcohort%5D/route.tsx) | Dynamic `1200×630` Daily Trench Card PNG (`nodejs` runtime `ImageResponse`) for `latest` or any `YYYY-MM-DD` UTC cohort key. |
| [`/api/og/launchpad/[slug]`](src/app/api/og/launchpad/%5Bslug%5D/route.tsx) | Dynamic `1200×630` Launchpad Trench Card PNG (`nodejs` runtime `ImageResponse`) for any active Solana launchpad slug. |
| [`/api/cron/sync`](src/app/api/cron/sync/route.ts) | Authenticated daily Vercel Cron sync endpoint (`CRON_SECRET` Bearer auth, configured in [`vercel.json`](vercel.json)) that refreshes live CoinGecko/GeckoTerminal snapshots in Neon Postgres. |

---

## How CoinGecko API Is Used

All CoinGecko and GeckoTerminal traffic runs exclusively server-side through [`CoinGeckoClient`](src/lib/coingecko/client.ts) and Zod payload parsers in [`src/lib/coingecko/parsers.ts`](src/lib/coingecko/parsers.ts). Client components (`src/components/**`) never call upstream APIs or read `COINGECKO_API_KEY`.

- **Snapshot & Cache Architecture:** [`scripts/sync.ts`](scripts/sync.ts) (and [`/api/cron/sync`](src/app/api/cron/sync/route.ts)) fetches upstream market/onchain data, caches raw JSON responses in the database `api_cache` table (5-minute default TTL keyed by tier, kind, path, and query), stores normalized records in `tokens`, `token_snapshots`, `ohlcv_candles`, `scored_outcomes`, and `sync_runs`, and exits. App Router pages read solely from Neon Postgres (when `DATABASE_URL` is set) or local SQLite via [`src/lib/app-data.ts`](src/lib/app-data.ts), so page loads never trigger upstream refetches.
- **Public / Keyless Endpoints (`COINGECKO_API_KEY` unset):**
  - `GET /simple/price?ids=solana&vs_currencies=usd` (`api.coingecko.com/api/v3`) for SOL spot price context.
  - `GET /networks/solana/dexes/{dex}/pools` (`api.geckoterminal.com/api/v2`) across active Solana launchpad DEXes (`page=1`, `include=base_token,quote_token,dex`).
  - `GET /networks/solana/new_pools` (`api.geckoterminal.com/api/v2`) for newly created Solana pools.
  - `GET /networks/solana/pools/{address}/ohlcv/{day|hour}` (`api.geckoterminal.com/api/v2`) for peak price, ATH drawdown, launch return, and days-to-death calculations.
  - `GET /networks/solana/tokens/{address}/info` (`api.geckoterminal.com/api/v2`) for bonding-curve graduation (`launchpad_details`), aggregate holder distribution (`top_10`, `11_20`, `21_40`, `rest`), mint/freeze authority, creator holding %, and `gt_score`.
- **CoinGecko Analyst / Pro Upgrades (`COINGECKO_API_KEY` configured on `pro-api.coingecko.com/api/v3`):**
  - `GET /onchain/pools/megafilter` — swept across explicit pool age windows (`0-24h`, `1d-7d`, `7d-30d`, `30d-90d`, `sort=pool_created_at_desc`) for unbiased cohort sampling across all launchpads.
  - `GET /onchain/networks/solana/tokens/{address}/top_holders` — top 40 Solana holder addresses, labels, percentages, and USD values.
  - `500 req/min` rate budget and extended historical OHLCV depth.
- **Rate-Limit & Error Hygiene:** `CoinGeckoClient` serializes requests through an interval queue (`150ms` analyst, `650ms` demo, `2500ms` public), honors `Retry-After` headers alongside exponential backoff + jitter on `429`/`5xx`, redacts API keys from error messages, and gracefully degrades if an Analyst endpoint returns `401`/`403`/`10002`/`10005`.

See [docs/api-matrix.md](docs/api-matrix.md) for the complete verified endpoint, schema, and error-code matrix.

---

## How Solana Is Used

Launchpad Survival is built specifically around Solana's onchain launchpad & SPL token mechanics (`network = solana`):

- **13 Active Solana Launchpads + 5 Zero-Pool Venues:** [`SOLANA_LAUNCHPADS`](src/lib/contracts.ts#L50-L194) separates launches via the authoritative onchain DEX relationship (`relationships.dex.data.id`) rather than noisy category tags:
  - **Bonding Curves (12):** `pump-fun`, `raydium-launchlab`, `letsbonk-fun`, `meteora-dbc`, `bags-fm`, `moonshot`, `moonit`, `stonkfun`, `boop-fun`, `daos-fun`, `virtuals-solana`, `printr-v2`.
  - **Graduated AMM (1):** `pumpswap` (`parentLaunchpadSlug: "pump-fun"`, tracking post-graduation survival separately from pre-graduation curves; pool deduplication prefers graduated AMMs with `>= $100` liquidity over bonding curves).
- **Forensic Trench Classification ([`src/lib/scoring/trench.ts`](src/lib/scoring/trench.ts)):** Deterministically classifies every tracked Solana launchpad token (a sample, see [docs/METHODOLOGY.md](docs/METHODOLOGY.md) §7) into 5 transparent verdicts (`Survivor`, `Rugged`, `Copycat`, `Zombie`, `Dead`) using real onchain liquidity drains, 24h/ATH crash depth, duplicate-ticker clone swarm clustering across Solana venues, creator/top-10 holder concentration, and 0–100 survival scores.
- **SPL Token Security & Holder Structure:** Extracts Solana-specific `mint_authority` (`yes`/`no`), `freeze_authority` (`yes`/`no`), `developer_address`, `developer_holding_percentage`, aggregate holder tiers, and Analyst-tier Top-40 Solana wallets.
- **Bonding-Curve Graduation Tracking:** Parses `launchpad_details` (`graduation_percentage`, `completed`, `completed_at`, `migrated_destination_pool_address`) to distinguish active curves from graduated AMMs.
- **Onchain Deep Links:** Every token autopsy links directly to **Solscan** (`https://solscan.io/token/<mint>`) and **GeckoTerminal** (`https://www.geckoterminal.com/solana/pools/<pool>`).

---

## Architecture & Storage Swappability

- **Contracts (`src/lib/contracts.ts`, `src/lib/sim/contracts.ts`):** Runtime-agnostic TypeScript interfaces shared across ingestion, forensic classification, 24h replay simulation, and UI.
- **Pure Forensic & Simulation Engines (`src/lib/scoring/`, `src/lib/sim/`):** Zero I/O or DOM dependencies; deterministically compute 0–100 scores, 5-verdict trench classifications, clone swarms, 24-hour UTC launch replay schedules, and immutable replay frames.
- **Dual Persistence (`src/lib/storage/index.ts`, `postgres.ts`, `sqlite.ts`):** `getStorage()` automatically selects `PostgresStorageAdapter` (Neon `@neondatabase/serverless`) when `DATABASE_URL` is configured, and falls back to `SqliteStorageAdapter` (`node:sqlite` in `WAL` mode) for zero-config local runs.
- **Server-Only Read Layer (`src/lib/app-data.ts`):** Enforces `import "server-only"`, loads persisted snapshots, runs pure forensic & survival aggregations, and passes typed DTOs to App Router server components and OG PNG routes.

---

## Attribution

Market data and on-chain DEX data are powered by [CoinGecko API](https://www.coingecko.com/en/api) and [GeckoTerminal](https://www.geckoterminal.com), attributed across the UI and generated share cards in accordance with the [CoinGecko Brand Attribution Guide](https://brand.coingecko.com/resources/attribution-guide). Launchpad Survival is an independent hackathon project and is not affiliated with, sponsored by, or endorsed by CoinGecko.
