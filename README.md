# Day in the Trenches — Solana Trench Warfare Visualizer & Wallet Journey

**An art-driven, game-like visual explorer of the Solana Memecoin Trenches** — an entry for the **Long Tail** hackathon (CoinGecko API × Superteam), **Analytics, Data & Media** track.

Day in the Trenches unites **both halves of the CoinGecko Analyst API** (onchain pool/token telemetry, live pool trades, OHLCV, holder curves **and** wallet/trader PnL & trade tapes) with **Pump.fun / FOMO identity enrichment (`x4o2.com`)** inside a bespoke WW1-meets-obsidian visual battlefield at **[https://dayinthetrenches.xyz](https://dayinthetrenches.xyz)**:

- **1. The Trench Map (`/` & `/day/[date]` — Day-Only Spatial Visualizer + Calendar):** Explore Solana tokens day by day starting with the **latest indexed day** and jump back via an interactive **Indexed Days Calendar** to any fully indexed UTC day (unindexed past/future days are locked). Every token sits across four topographic battlefield elevation zones laid over bespoke trench warfare artwork — **High Ground (`$1M+`)**, **No Man's Land (`$100K–$1M`)**, **Bonding Trench (`$10K–$100K`)**, and **The Mud Pit (`<$10K` / Drained Rugs)** — with real CoinGecko token icons, live pulsing sonar ripples, dashed amber **Clone Swarm tripwires**, launchpad sector filters, a floating Recon Target HUD, and clickable **Live Top Trader Dog Tags** (`@Aurelius`, `@kv4rl`, etc.).
- **2. Live Token Traders Battlefield (`/token/[address]`):** Pro-grade **TradingView `lightweight-charts` v5** candlesticks & volume paired with live CoinGecko pool trades (`/api/token/[address]/live` → `/pools/{pool}/trades`), Top-30 Token Traders (`/top_traders`), and batch Pump.fun / FOMO PFPs & `@handles`. Click any trader avatar (or cycle `Prev / Next Trader`) to light up their exact **`BUY ▲ / SELL ▼`** markers and **`Avg Entry / Avg Exit`** price lines on the chart, inspect their PnL Dog Tag, and jump straight into their Wallet Journey.
- **3. Personal Wallet Trench Journey (`/wallet/[address]` & `?day=YYYY-MM-DD`):** Search any Solana wallet or `@pump` / `@fomo` handle, or click **Connect Wallet (Read-Only)** (Phantom / Solflare / Backpack — zero signature prompts) to visualize their chronological day in the trenches over a command-bunker panorama — with the same **Indexed Days Calendar** to jump between ready days, real Pump/FOMO PFP + Rank Medal (`S · Field Marshal` → `KIA`), an auto-gliding **Cumulative PnL Elevation Trail**, an interactive **Token Battles Constellation**, and TradingView `BUY ▲ / SELL ▼` receipt charts.
- **4. Trench Command Board (`/traders`) & Collector-Grade OpenGraph Cards:** Soldier Dog-Tag leaderboard of **Commanders vs. Casualties** with MEV/bot filtering, transparent 0-buy insider flags, and six `1200×630` art-backed OG PNG cards featuring live SVG Topography Radars, PnL Elevation Trails, and OHLCV price terrains.

Every number shown across the app and all six `1200×630` OG PNG cards comes strictly from real CoinGecko / GeckoTerminal API responses (and optional `x4o2.com` identities when keyed) — zero fabricated or placeholder metrics.

- **Live Production App (Today's Trench Map):** [https://dayinthetrenches.xyz](https://dayinthetrenches.xyz)
- **Past Indexed Day Example:** [https://dayinthetrenches.xyz/day/2026-12-08](https://dayinthetrenches.xyz/day/2026-12-08)
- **Trench Command Board (`/traders`):** [https://dayinthetrenches.xyz/traders](https://dayinthetrenches.xyz/traders)
- **Sample Live Wallet Journey (`@Aurelius`):** [https://dayinthetrenches.xyz/wallet/9BMzTpSo4URse1oN666pmexhdjpU1vA5p7LtroCFQdLU](https://dayinthetrenches.xyz/wallet/9BMzTpSo4URse1oN666pmexhdjpU1vA5p7LtroCFQdLU)
- **Sample Live Token Traders Arena (`$VIDA`):** [https://dayinthetrenches.xyz/token/13qp25B4TbLcFeYY1Rs27mug1fYKDmfCqkzfj9uwpump](https://dayinthetrenches.xyz/token/13qp25B4TbLcFeYY1Rs27mug1fYKDmfCqkzfj9uwpump)
- **Hackathon brief & judging rules:** [docs/BRIEF.md](docs/BRIEF.md)
- **Verified endpoint & tier matrix:** [docs/api-matrix.md](docs/api-matrix.md)
- **Scoring & cohort methodology:** [docs/METHODOLOGY.md](docs/METHODOLOGY.md)

---

## Screenshots

### 1. The Trench Map (`/` — Day-Only Spatial Visualizer, Indexed Days Calendar, Clone Swarm Tripwires & Live Top Traders)
![The Trench Map Visualizer](docs/screenshots/01-trench-wrapped-home.png)

### 2. Personal Wallet Trench Journey (`/wallet/[address]` — `@Aurelius`, Field Marshal Medal, Command Bunker Backdrop & PnL Patrol Trail)
![Personal Wallet Trench Journey](docs/screenshots/02-wallet-wrapped-dossier.png)

### 3. Trench Command Board (`/traders` — Commanders vs. Casualties Dog Tags, Pump.fun / FOMO Handles & Bot/Insider Filters)
![Trench Command Board](docs/screenshots/03-best-worst-traders.png)

### 4. Live Token Traders Battlefield (`/token/[address]` — TradingView Candlesticks, Trader Avg Entry/Exit Lines & Clickable Live Traders)
![Live Token Traders Battlefield](docs/screenshots/04-token-autopsy-charts.png)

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

The hosted app is a historical demo. Automatic ingestion is disabled, public indexed database reads and ISR pages are cached for seven days, and the live trade radar is opt-in (5-minute polling). The displayed snapshot date remains the date of the source data.

Run an intentional live sync:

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
| [`/`](src/app/page.tsx) & [`/wrapped/[period]`](src/app/wrapped/%5Bperiod%5D/page.tsx) | ISR `7d` | **War-Room Trench Wrapped**: Wallet lookup + Read-Only Connect, 3 live sample traders, Daily/Weekly/Monthly 5-card story deck, SOL 30d chart, featured Survivor & Casualty OHLCV candlestick + holder curves, cohort survival curves, Clone Swarms, and Launchpad table. |
| [`/wallet/[address]`](src/app/wallet/%5Baddress%5D/page.tsx) & [`/[period]`](src/app/wallet/%5Baddress%5D/%5Bperiod%5D/page.tsx) | Dynamic + `1h` in-process TTL | **Personal Wallet Trench Wrapped**: 6-card story deck + full receipt dossier with live CoinGecko Wallet PnL, Balances, bounded FIFO DEX trade ledger, **OHLCV candlesticks with `BUY ▲ / SELL ▼` markers**, holder curve, SPL bag audit, Trench Callsign & Grade (`S`–`KIA`), and Versus #1 Trader comparison. |
| [`/traders`](src/app/traders/page.tsx) | Dynamic; shared data `7d` | **Best & Worst Trench Traders**: CoinGecko Analyst `/top_traders` + `/top_holders` PnL leaderboard with published bot filter, 0-buy insider flags, observed unrealized/realized casualties, and optional `x4o2` handles. |
| [`/token/[address]`](src/app/token/%5Baddress%5D/page.tsx) | On-demand ISR `7d` | **Token Forensic Autopsy**: On-demand CoinGecko hydration (OHLCV candlesticks, 30d `holders_chart`, Top-30 Token Traders, Top-40 Solana Wallets with PnL), Clone Swarm alerts, SPL security, and 0–100 score breakdown. |
| [`/launchpad/[slug]`](src/app/launchpad/%5Bslug%5D/page.tsx) | On-demand ISR `7d` | **Launchpad Intelligence**: Per-launchpad `CohortSurvivalChart`, bonding-curve ↔ graduated-AMM lineage links, trench buckets explorer, and launchpad OG card. |
| [`/api/search`](src/app/api/search/route.ts) | CDN `1h` | Fast SQL token search + instant Solana base58 wallet address detection (replaces heavy SSR directory serialization). |
| `/api/og/{wrapped,wallet,traders,token,launchpad,cohort}/[...]` | CDN `7d` + `24h` SWR | Six `1200×630` PNG share cards (`nodejs` runtime `ImageResponse`) with CoinGecko attribution and `dayinthetrenches.xyz` canonical footer. |
| [`/api/cron/sync`](src/app/api/cron/sync/route.ts) | Authenticated Cron | Manual only (`CRON_SECRET` Bearer auth). The Vercel schedule is disabled. An authorized sync invalidates the shared demo-data tag and refreshes pages. |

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
