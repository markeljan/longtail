# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Immediate evaluators:** Long Tail hackathon judges (CoinGecko API × Superteam, Analytics, Data & Media track) reviewing the live demo, 3-minute walkthrough, README setup, methodology rigor, and shareable outputs.
- **Target audience:** Crypto researchers, newsletter writers, X/CT analysts, and Solana traders comparing launchpad survival odds, checking cohort trends, grading individual Solana tokens, and sharing data cards.

## Product Purpose

Launchpad Survival turns Solana onchain launchpad pool data from CoinGecko and GeckoTerminal into a playable *The Last Stand*-inspired barricade survival simulation (default `/` view) paired with an instant **`SIMULATION` ↔ `ANALYST MODE`** switcher (`?mode=analyst`) for deep cohort mortality and token-outcome analytics. Every defender and advancing hostile in the simulation maps 1-to-1 to a real synced Solana launchpad token, while Analyst Mode measures 1-, 7-, and 30-day survival across all 13 active Solana launchpads, grades individual tokens beyond simple liquidity pulls, and produces ready-to-share 1200×630 Open Graph cards and an auto-written weekly insight note.

## Positioning

Unlike token screeners that show only live winners or raw price feeds, Launchpad Survival tracks cohort-level survival and outcome classes (`thriving`, `surviving`, `zombie`, `dead`) across all 13 active Solana launchpads (including bonding-curve venues like `pump-fun` alongside graduated AMMs like `pumpswap`) using a transparent, live-rendered 0–100 formula that proportionally re-weights when optional fields are absent instead of inventing defaults.

## Operating Context

- Evaluated from the live Vercel production deployment (`https://longtail-teal.vercel.app`) across `/`, `/?mode=analyst`, `/launchpad/[slug]`, `/token/[address]`, `/api/og/launchpad/[slug]`, and `/api/og/cohort/[cohort]`, local reproduction via `bun run sync` + `bun run dev`, and a 3-minute demo video.
- Server-side CoinGecko/GeckoTerminal sync writes snapshots, OHLCV candles, and scored outcomes behind an async `StorageAdapter` (`src/lib/storage/index.ts`), automatically selecting Neon Postgres when `DATABASE_URL` is configured (production/Vercel + daily `/api/cron/sync`) and falling back to local SQLite (`node:sqlite`) locally so page loads never refetch upstream APIs.
- Supports both keyless public mode (`api.geckoterminal.com/api/v2` + `api.coingecko.com/api/v3`) and CoinGecko Analyst/Pro mode (`COINGECKO_API_KEY` on `pro-api.coingecko.com/api/v3`), unlocking `megafilter` cohort age-window sweeps and `/top_holders` (Top-40 individual wallets).

## Capabilities and Constraints

- **Zero fabricated data (hard rule):** Every displayed metric must come from a real CoinGecko/GeckoTerminal API response. Horizons with zero eligible tokens display `—` rather than `0%`; missing optional components re-weight proportionally and disclose what is absent.
- **Mandatory CoinGecko attribution (hard rule):** Every data view and share card must visibly attribute CoinGecko / GeckoTerminal per `https://brand.coingecko.com/resources/attribution-guide`, without implying partnership or endorsement.
- **Zero leaked secrets (hard rule):** `COINGECKO_API_KEY` stays server-side in gitignored `.env` only; `.env.example` contains variable names only.
- **Meaningful Solana integration (hard rule):** Core dataset is Solana onchain (`network = solana`) launchpad pools, SPL mint/freeze authorities, graduation tracking, and Solscan/GeckoTerminal links.
- **Open decisions / optional future work:** Read-only Solana wallet connect (to grade launchpad tokens a wallet bought or holds) is an optional stretch goal; hosted Vercel production deployment + Neon Postgres (`longtail-db`) and CoinGecko Analyst API key sync are live (`https://longtail-teal.vercel.app`), while keyless public mode remains fully supported for local reproduction.

## Brand Commitments

- Name: **Launchpad Survival** (entered in the Long Tail hackathon, Analytics, Data & Media track).
- Voice: Editorial, empirical, data-journalism clarity ("Show what the numbers mean, not just the numbers") with blunt honesty about sample scope and API-tier limitations.

## Evidence on Hand

- Live synced Neon Postgres database (`longtail-db`) populated via the CoinGecko Analyst API key (267 tokens across all 13 active Solana launchpads, 80 enriched OHLCV pools, 74 tokens with Top-40 individual wallets unlocked) plus zero-config local SQLite support (`data/launchpad-survival.db`, gitignored).
- 63 sanitized real CoinGecko/GeckoTerminal JSON fixtures and manifest in `fixtures/coingecko/`.
- Verified API tier matrix in `docs/api-matrix.md`, scoring specification in `docs/METHODOLOGY.md`, and hackathon brief in `docs/BRIEF.md`.
- **Absences that must not be fabricated:** No historical holder-count curves where unavailable, no fabricated survival baselines on unmatured horizons (`—`), and no testimonials, user counts, or partnership claims.

## Product Principles

1. **Evidence over decoration:** Every headline, score, and weekly bullet must trace directly to real stored API data.
2. **Honest incompleteness:** Surface missing horizons, sample sizes (`n`), and Analyst-key gates openly rather than papering over gaps.
3. **Methodology in plain sight:** Keep the 0–100 scoring weights, re-weighting math, and outcome thresholds inspectable alongside the numbers.
4. **Built to be quoted and shared:** Make launchpad cards, cohort cards, and weekly notes immediately legible to judges, writers, and readers.
