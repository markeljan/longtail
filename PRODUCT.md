# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Immediate evaluators:** Long Tail hackathon judges (CoinGecko API × Superteam, Analytics, Data & Media track) reviewing the live demo at `https://dayinthetrenches.xyz`, 3-minute walkthrough, README setup, CoinGecko API depth, Solana wallet UX, and shareable outputs.
- **Target audience:** Solana memecoin traders checking their own Daily/Weekly/Monthly PnL and worst trade receipts, CT analysts auditing KOL/whale wallets, and newsletter/media writers quoting launchpad survival and trader boards.

## Product Purpose

**Day in the Trenches** (`https://dayinthetrenches.xyz`) is **Spotify Wrapped for the Solana Trenches** — pairing a **Personal Wallet Trench Wrapped & Forensic Dossier** (paste any Solana wallet or connect read-only → CoinGecko Wallet PnL, SPL balances, FIFO DEX trade ledger, **trade-annotated OHLCV candlesticks with `BUY ▲ / SELL ▼` markers**, holder curves, deterministic Trench Callsign & Grade `S`–`KIA`, and shareable `1200×630` OG PNG cards) with **Daily / Weekly / Monthly Market Trench Wrapped**, **Best & Worst Trench Traders**, and **13-Venue Launchpad Survival Intelligence**.

## Positioning

Unlike passive launchpad screeners that only report impersonal mortality rates, Day in the Trenches joins **both halves of the CoinGecko Analyst API** (token/pool candles, holder curves, and launchpad cohorts + wallet PnL, balances, trades, and top traders) into one personal, shareable war-room experience.

## Operating Context

- Live production deployment at **`https://dayinthetrenches.xyz`** on Vercel + Neon Postgres (`longtail-db`), with 6-hour ISR on all market/wrapped/traders/token/launchpad/sitemap routes, CDN caching on all 6 `1200×630` OG PNG routes, and daily `06:00 UTC` `/api/cron/sync` with targeted path revalidation.
- Dual `StorageAdapter` (`src/lib/storage/index.ts`): automatically uses Neon Postgres when `DATABASE_URL` is configured and zero-config local SQLite (`node:sqlite`) locally.
- Supports CoinGecko Analyst/Pro mode (`COINGECKO_API_KEY` on `pro-api.coingecko.com/api/v3` unlocking Wallet PnL/Balances/Trades, Top Traders, Holders Chart, Megafilter, Onchain Categories, and Top-40 Holders with PnL), keyless public mode (`api.geckoterminal.com/api/v2` + `api.coingecko.com/api/v3`) for local reproduction, and optional `x4o2.com` trader handle enrichment (`X4O2_API_KEY`).

## Capabilities and Constraints

- **Zero fabricated data (hard rule):** Every metric comes strictly from real CoinGecko/GeckoTerminal API responses (and optional `x4o2.com` identities when keyed). Missing data shows `—` or honest coverage caveats; zero-buy insider sells are never counted as `$0`-cost profit.
- **Mandatory CoinGecko attribution (hard rule):** Every page, chart, Wrapped slide, and `1200×630` OG PNG visibly attributes CoinGecko API & GeckoTerminal per `https://brand.coingecko.com/resources/attribution-guide` without altered logos or implied endorsement.
- **Zero leaked secrets (hard rule):** `COINGECKO_API_KEY`, `X4O2_API_KEY`, and `DATABASE_URL` live exclusively server-side in gitignored `.env`; `.env.example` holds variable names only.
- **Meaningful Solana integration (hard rule):** Read-only browser Solana wallet connect (zero signing), universal Solana base58 wallet lookup, Solana DEX FIFO trade ledger (`WSOL`/`SOL`/`USDC`/`USDT`), 13 Solana launchpads, SPL mint/freeze security, and Solscan deep links.

## Brand Commitments

- Name: **Day in the Trenches** (`dayinthetrenches.xyz`).
- Voice: War-Room Telemetry × Trench Dispatch — sharp, empirical, zero hype, transparent about sample scope, bot filtering, and API-tier coverage.

## Product Principles

1. **Evidence over decoration:** Every headline, grade, and trade marker traces directly to real CoinGecko/Solana data and Solscan links.
2. **Honest incompleteness:** Disclose truncated trade tapes, unmatched pre-window sells, bot-filtered counts, and Analyst-key gates openly.
3. **Methodology in plain sight:** Keep FIFO PnL rules, archetype thresholds, bot filters, and 0–100 survival weights inspectable alongside the numbers.
4. **Built to be quoted and shared:** Every wallet dossier, period wrapped, trader board, token autopsy, and launchpad view ships a dedicated `1200×630` OG PNG card.
