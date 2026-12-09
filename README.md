# Day in the Trenches — Solana Trench Wrapped & Wallet Dossier

**Spotify Wrapped for the Solana Trenches** — an entry for the **Long Tail** hackathon (CoinGecko API × Superteam), **Analytics, Data & Media** track.

Day in the Trenches unites **both halves of the CoinGecko Analyst API** — onchain token/pool analytics **and** wallet/trader PnL & trade tapes — on one unified war-room canvas at **[https://dayinthetrenches.xyz](https://dayinthetrenches.xyz)**:

- **Personal Wallet Trench Wrapped (`/wallet/[address]` & `/wallet/[address]/[period]`):** Paste any Solana address or click **Connect Wallet (Read-Only)** (Phantom / Solflare / Backpack — zero signature prompts) to generate a **Daily, Weekly, or Monthly Trench Wrapped** deck powered live by CoinGecko Analyst `/wallets/{addr}/pnl`, `/balances`, and `/trades`:
  - FIFO-matched period P&L with explicit coverage/truncation disclosure, Win Rate, and SOL period benchmark (`/coins/solana/market_chart`).
  - **Trade-Annotated CoinGecko OHLCV Candlestick Receipts** plotting your exact green **`BUY ▲`** and red **`SELL ▼`** execution markers + **`AVG BUY` / `AVG SELL`** reference lines + Solscan tx links.
  - **CoinGecko Historical Holder Curves (`/holders_chart`)** paired underneath your worst trade and every token autopsy.
  - **SPL Bag Audit** separating active holdings from drained/dead dust, deterministic **Trench Callsign & Grade (`S`–`KIA`)**, **Versus #1 Top Trader** comparison, and a dedicated **`1200×630` Wallet OG Card** (`/api/og/wallet/[address]`).
- **Daily / Weekly / Monthly Market Trench Wrapped (`/` & `/wrapped/[period]`):** Honest UTC period windows (`Daily`, `Weekly`, `Monthly`), interactive 5-card story deck, 3 clickable live sample traders, interactive **SOL 30d Benchmark Chart**, **Launchpad Cohort Survival Curves**, live featured Survivor vs. Casualty **OHLCV Candlestick + Holder Curve** spotlights, **Clone Swarm Watch**, and **Onchain Narrative Rotation** (`/onchain/categories`).
- **Best & Worst Trench Traders (`/traders`):** Aggregated from CoinGecko Analyst `/top_traders` + `/top_holders` PnL across tracked Solana launchpad tokens, with a published **MEV/wash bot filter**, transparent **0-Buy Insider/Bundler** labeling, and **Trench Casualties** (genuine observed losses) — every row linking straight into that wallet's Wrapped. Optional **x4o2.com** identity enrichment (`fomo.x4o2.com` / `pump.x4o2.com`) activates automatically when `X4O2_API_KEY` is configured and degrades cleanly when absent.
- **Forensic Token Autopsy (`/token/[address]`) & Launchpad Intelligence (`/launchpad/[slug]`):** On-demand CoinGecko hydration (OHLCV candlesticks, 30d holder curves, Top-30 Token Traders, Top-40 Solana Wallets with PnL), Clone Swarm alerts, SPL mint/freeze security, and resurrected launchpad survival curves across 13 Solana venues.

Every number shown across the app and all six `1200×630` OG PNG cards comes strictly from real CoinGecko / GeckoTerminal API responses (and optional `x4o2.com` identities when keyed) — zero fabricated or placeholder metrics.

- **Live Production App:** [https://dayinthetrenches.xyz](https://dayinthetrenches.xyz)
- **Daily / Weekly / Monthly Market Wrapped:** [https://dayinthetrenches.xyz/wrapped/weekly](https://dayinthetrenches.xyz/wrapped/weekly)
- **Best & Worst Trench Traders:** [https://dayinthetrenches.xyz/traders](https://dayinthetrenches.xyz/traders)
- **Sample Live Wallet Wrapped:** [https://dayinthetrenches.xyz/wallet/EHdtPWSEcRNPwDsv78yWauCuJpJveGauaLQso9954Nn1](https://dayinthetrenches.xyz/wallet/EHdtPWSEcRNPwDsv78yWauCuJpJveGauaLQso9954Nn1)
- **Hackathon brief & judging rules:** [docs/BRIEF.md](docs/BRIEF.md)
- **Verified endpoint & tier matrix:** [docs/api-matrix.md](docs/api-matrix.md)
- **Scoring & cohort methodology:** [docs/METHODOLOGY.md](docs/METHODOLOGY.md)

---

## Screenshots

### 1. War-Room Trench Wrapped Home (`/` — Wallet Lookup, Read-Only Connect, Live Sample Traders & 5-Card Story Deck)
![War-Room Trench Wrapped Home](docs/screenshots/01-trench-wrapped-home.png)

### 2. Personal Wallet Trench Wrapped (`/wallet/[address]` — CoinGecko PnL, Grade Stamp & Trade-Annotated OHLCV Candlesticks)
![Personal Wallet Trench Wrapped](docs/screenshots/02-wallet-wrapped-dossier.png)

### 3. Best & Worst Trench Traders (`/traders` — CoinGecko Top Traders, Bot Filter, 0-Buy Insider Flags & Casualties)
![Best and Worst Trench Traders](docs/screenshots/03-best-worst-traders.png)

### 4. Token Forensic Autopsy (`/token/[address]` — OHLCV Candlesticks, CoinGecko Holders Chart & Top Traders)
![Token Forensic Autopsy](docs/screenshots/04-token-autopsy-charts.png)

---

## Quick Start / Setup

### Prerequisites

- **Bun** `>= 1.4` (test runner, script runtime, and package manager)
- **Node.js** `>= 22.5` (provides built-in `node:sqlite` `DatabaseSync` with zero native C++ compilation)

### 1. Install Dependencies

```sh
bun install
```

### 2. Configure Environment

```sh
cp .env.example .env
```

- **CoinGecko Analyst / Pro Mode (Recommended — unlocks full Wallet Wrapped, Top Traders & Holder Curves):** Add `COINGECKO_API_KEY=...` to `.env`. `CoinGeckoClient` automatically routes to `https://pro-api.coingecko.com/api/v3` (`x-cg-pro-api-key`) at 500 req/min.
- **Keyless Public Mode (works out of the box for Market Wrapped & Launchpad Survival):** Leave `COINGECKO_API_KEY=` blank in `.env`. Onchain Solana pool/OHLCV/info calls route to **GeckoTerminal Public v2** (`https://api.geckoterminal.com/api/v2`) and SOL spot/30d chart calls route to **CoinGecko Public v3** (`https://api.coingecko.com/api/v3`). Analyst-only Wallet Wrapped features display an honest key requirement notice rather than mock data.
- **Optional `x4o2.com` Identity Enrichment:** Add `X4O2_API_KEY=...` (from [x4o2.com/keys](https://x4o2.com/keys)) to attach FOMO & pump.fun trader handles alongside CoinGecko wallets. Omit to run 100% natively on CoinGecko.
- **Never commit `.env`:** `.env` is gitignored; `.env.example` contains variable names only.

### 3. Sync Data into Database (Local SQLite or Neon Postgres)

Leaving `DATABASE_URL` unset uses zero-config local SQLite (`data/launchpad-survival.db`). Setting `DATABASE_URL` automatically targets Neon Postgres (`@neondatabase/serverless`) for hosted Vercel deployments.

Run a live sync:

```sh
bun run sync
```

Useful CLI flags supported by [`scripts/sync.ts`](scripts/sync.ts):

| Flag | Description |
| --- | --- |
| `--enrich-limit=<n>` | Max pools enriched with OHLCV, `/tokens/{addr}/info`, `holders_chart`, and `top_traders` (default: `26` on public, `80` on analyst) |
| `--limit-launchpads=<n>` | Cap the number of Solana launchpad DEXes queried for fast local checks |
| `--rescore-only` | Recompute `scored_outcomes` from persisted tokens & candles with zero HTTP requests |
| `--db=<path>` | Override local SQLite path (default: `data/launchpad-survival.db`, or set `LAUNCHPAD_DB_PATH`) |
| `--from-fixtures` | Ingest recorded real CoinGecko/GeckoTerminal payloads from [`fixtures/coingecko/`](fixtures/coingecko/MANIFEST.json) for offline verification |

Example offline smoke sync:

```sh
bun run sync --from-fixtures --db=data/fixtures-preview.db
```

### 4. Start the App

```sh
bun run dev
# or production build & start:
bun run build && bun run start
```

Open [http://localhost:3000](http://localhost:3000).

### 5. Verification Commands

```sh
bun test            # 123 tests across 14 files (FIFO wallet PnL, archetypes, trader boards, scoring, parsers, client, storage, x4o2)
bun run typecheck   # tsc --noEmit
bun run lint        # eslint .
bun run build       # next build (App Router ISR pages + 6 dynamic OG PNG routes)
```

---

## Routes & Shareables

| Route | Caching | Purpose |
| --- | --- | --- |
| [`/`](src/app/page.tsx) & [`/wrapped/[period]`](src/app/wrapped/%5Bperiod%5D/page.tsx) | ISR `6h` | **War-Room Trench Wrapped**: Wallet lookup + Read-Only Connect, 3 live sample traders, Daily/Weekly/Monthly 5-card story deck, SOL 30d chart, featured Survivor & Casualty OHLCV candlestick + holder curves, cohort survival curves, Clone Swarms, and Launchpad table. |
| [`/wallet/[address]`](src/app/wallet/%5Baddress%5D/page.tsx) & [`/[period]`](src/app/wallet/%5Baddress%5D/%5Bperiod%5D/page.tsx) | Dynamic + `10m` in-process TTL | **Personal Wallet Trench Wrapped**: 6-card story deck + full receipt dossier with live CoinGecko Wallet PnL, Balances, bounded FIFO DEX trade ledger, **OHLCV candlesticks with `BUY ▲ / SELL ▼` markers**, holder curve, SPL bag audit, Trench Callsign & Grade (`S`–`KIA`), and Versus #1 Trader comparison. |
| [`/traders`](src/app/traders/page.tsx) | ISR `6h` | **Best & Worst Trench Traders**: CoinGecko Analyst `/top_traders` + `/top_holders` PnL leaderboard with published bot filter, 0-buy insider flags, observed unrealized/realized casualties, and optional `x4o2` handles. |
| [`/token/[address]`](src/app/token/%5Baddress%5D/page.tsx) | On-demand ISR `6h` | **Token Forensic Autopsy**: On-demand CoinGecko hydration (OHLCV candlesticks, 30d `holders_chart`, Top-30 Token Traders, Top-40 Solana Wallets with PnL), Clone Swarm alerts, SPL security, and 0–100 score breakdown. |
| [`/launchpad/[slug]`](src/app/launchpad/%5Bslug%5D/page.tsx) | On-demand ISR `6h` | **Launchpad Intelligence**: Per-launchpad `CohortSurvivalChart`, bonding-curve ↔ graduated-AMM lineage links, trench buckets explorer, and launchpad OG card. |
| [`/api/search`](src/app/api/search/route.ts) | CDN `60s` | Fast SQL token search + instant Solana base58 wallet address detection (replaces heavy SSR directory serialization). |
| `/api/og/{wrapped,wallet,traders,token,launchpad,cohort}/[...]` | CDN `6h` + `24h` SWR | Six `1200×630` PNG share cards (`nodejs` runtime `ImageResponse`) with CoinGecko attribution and `dayinthetrenches.xyz` canonical footer. |
| [`/api/cron/sync`](src/app/api/cron/sync/route.ts) | Authenticated Cron | Daily `06:00 UTC` Vercel Cron (`CRON_SECRET` Bearer auth) refreshing Neon Postgres and selectively revalidating market/wrapped/traders ISR routes. |

---

## How CoinGecko API Is Used

All CoinGecko and GeckoTerminal traffic runs strictly server-side through [`CoinGeckoClient`](src/lib/coingecko/client.ts) and Zod parsers in [`src/lib/coingecko/parsers.ts`](src/lib/coingecko/parsers.ts). Client bundles never access `COINGECKO_API_KEY`.

| CoinGecko / GeckoTerminal Endpoint | Tier | Product Feature Powered |
| --- | --- | --- |
| `GET /onchain/wallets/{address}/pnl?networks=solana` | Analyst+ | All-time realized/unrealized PnL, per-token lifetime avg buy/sell prices, and pre-window FIFO cost-basis fallback on `/wallet/[address]`. |
| `GET /onchain/wallets/{address}/balances?networks=solana` | Analyst+ | Live SPL portfolio value, Active Ammo vs. Dead/Thin Dust bag audit on Card 5 of Wallet Wrapped. |
| `GET /onchain/networks/solana/wallets/{address}/trades` | Analyst+ | Bounded cursor-paginated DEX trade tape sliced into Daily/Weekly/Monthly FIFO PnL + exact `BUY ▲ / SELL ▼` markers plotted on OHLCV candlesticks. |
| `GET /onchain/networks/solana/tokens/{address}/top_traders` | Analyst+ | Best & Worst Trench Traders board (`/traders`), Token Top Traders table (`/token/[address]`), 0-buy Insider detection, and Versus #1 Trader comparison on Wallet Wrapped. |
| `GET /onchain/networks/solana/tokens/{address}/holders_chart` | Analyst+ | Interactive historical holder count curves (`HoldersChart`) on homepage spotlights, worst-trade receipts, and `/token/[address]`. |
| `GET /onchain/networks/solana/tokens/{address}/top_holders?include_pnl_details=true` | Analyst+ | Top-40 Solana wallets with realized/unrealized PnL on `/token/[address]` and observed negative-PnL casualty discovery. |
| `GET /onchain/pools/megafilter` | Analyst+ | Age-windowed Solana launchpad cohort sweeps (`0-24h`, `1d-7d`, `7d-30d`, `30d-90d`) across all launchpads. |
| `GET /onchain/categories` | Analyst+ | Onchain Narrative Rotation movers on Card 05 of Market Wrapped. |
| `GET /onchain/networks/solana/pools/{address}/ohlcv/{day\|hour}` | Public / Analyst+ | Interactive OHLCV candlestick charts (with wicks, volume histogram, Launch/ATH lines, and wallet trade markers). |
| `GET /simple/networks/solana/token_price/{addresses}` | Public / Analyst+ | Batched live reserve & 24h price-change lookup for Card 4 (Trench Survival Sheet) across every token a wallet traded. |
| `GET /coins/solana/market_chart?vs_currency=usd&days=30` | Public / Analyst+ | Interactive 30-day SOL price curve (`SolBenchmarkChart`) and period return benchmark on Market & Wallet Wrapped. |
| `GET /networks/solana/dexes/{dex}/pools`, `/new_pools`, `/tokens/{addr}/info` | Public / Analyst+ | 13 Solana launchpad pool feeds, SPL mint/freeze security, creator holding %, and bonding-curve graduation details. |

See [docs/api-matrix.md](docs/api-matrix.md) for full schema, rate-limit, and error-code documentation.

---

## How Solana Is Used

- **Read-Only Solana Wallet Connect & Universal Lookup:** [`WalletLookupHero`](src/components/wallet/WalletLookupHero.tsx) discovers browser Solana wallets (Phantom, Solflare, Backpack) for read-only public key lookup (zero signing or transactions), validates any pasted base58 Solana public key (`32–44` chars), and saves a zero-auth browser-local watchlist.
- **Per-Wallet Solana DEX Trade Ledger ([`src/lib/wrapped/pnl.ts`](src/lib/wrapped/pnl.ts)):** Reconstructs FIFO matched P&L across Solana DEXes (`pumpswap`, `pump-fun`, `raydium-clmm`, `meteora`, `orca`, etc.) with canonical Solana quote-mint handling (`WSOL`, `SOL`, `USDC`, `USDT`).
- **13 Active Solana Launchpads:** Separates Solana bonding curves (`pump-fun`, `raydium-launchlab`, `letsbonk-fun`, `meteora-dbc`, `bags-fm`, `moonshot`, `moonit`, `stonkfun`, `boop-fun`, `daos-fun`, `virtuals-solana`, `printr-v2`) from graduated AMMs (`pumpswap`) using authoritative `relationships.dex.data.id`.
- **SPL Security, Graduation & Solscan Deep Links:** Inspects `mint_authority`, `freeze_authority`, `developer_holding_percentage`, and `launchpad_details.graduation_percentage`, with direct links to Solscan (`/token/`, `/account/`, `/tx/`) and GeckoTerminal.
- **Optional `x4o2.com` Solana Social Trading Enrichment ([`src/lib/x4o2/client.ts`](src/lib/x4o2/client.ts)):** Cleanly enriches Solana wallet dossiers and trader boards with FOMO / pump.fun handles when `X4O2_API_KEY` is provided.

---

## Attribution

Market data, wallet P&L, trade history, holder curves, and on-chain DEX data are powered by [CoinGecko API](https://www.coingecko.com/en/api?utm_source=day-in-the-trenches&utm_medium=referral) and [GeckoTerminal](https://www.geckoterminal.com?utm_source=day-in-the-trenches&utm_medium=referral), attributed across every page, chart, and generated `1200×630` share card in accordance with the [CoinGecko Brand Attribution Guide](https://brand.coingecko.com/resources/attribution-guide). Day in the Trenches is an independent hackathon project and is not affiliated with, sponsored by, or endorsed by CoinGecko.
