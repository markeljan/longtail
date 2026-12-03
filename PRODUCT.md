# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Immediate evaluators:** Long Tail hackathon judges (CoinGecko API × Superteam, Analytics, Data & Media track) reviewing the live demo, 3-minute walkthrough, README setup, methodology rigor, and shareable outputs.
- **Target audience:** Crypto researchers, newsletter writers, X/CT analysts, and Solana traders comparing launchpad survival odds, checking cohort trends, grading individual Solana tokens, and sharing data cards.

## Product Purpose

Launchpad Survival turns Solana onchain launchpad pool data from CoinGecko and GeckoTerminal into a live cohort mortality and token-outcome index. It measures 1-, 7-, and 30-day survival across every distinguishable Solana launchpad, grades individual tokens beyond simple liquidity pulls, and produces ready-to-share Open Graph cards and an auto-written weekly insight note. Success means a judge or analyst can verify the data, understand what the numbers mean in seconds, and share accurate charts and notes without fabricating or extrapolating missing figures.

## Positioning

Unlike token screeners that show only live winners or raw price feeds, Launchpad Survival tracks cohort-level survival and outcome classes (`thriving`, `surviving`, `zombie`, `dead`) across all 13 active Solana launchpads (including bonding-curve venues like `pump-fun` alongside graduated AMMs like `pumpswap`) using a transparent, live-rendered 0–100 formula that proportionally re-weights when optional fields are absent instead of inventing defaults.

## Operating Context

- Evaluated from the live web app (`/`, `/launchpad/[slug]`, `/token/[address]`, `/api/og/launchpad/[slug]`, `/api/og/cohort/[cohort]`), local reproduction via `bun run sync` + `bun run dev`, and a 3-minute demo video.
- Server-side CoinGecko/GeckoTerminal sync writes snapshots, OHLCV candles, and scored outcomes to local SQLite behind an async `StorageAdapter` (swappable to hosted Postgres for deployment) so page loads never refetch upstream APIs.
- Currently operates on the keyless public tier (`api.geckoterminal.com/api/v2` + `api.coingecko.com/api/v3`); automatically upgrades to CoinGecko Analyst/Pro endpoints (`megafilter`, `top_holders`, `holders_chart`, `categories`) once `COINGECKO_API_KEY` is supplied in `.env`.

## Capabilities and Constraints

- **Zero fabricated data (hard rule):** Every displayed metric must come from a real CoinGecko/GeckoTerminal API response. Horizons with zero eligible tokens display `—` rather than `0%`; missing optional components re-weight proportionally and disclose what is absent.
- **Mandatory CoinGecko attribution (hard rule):** Every data view and share card must visibly attribute CoinGecko / GeckoTerminal per `https://brand.coingecko.com/resources/attribution-guide`, without implying partnership or endorsement.
- **Zero leaked secrets (hard rule):** `COINGECKO_API_KEY` stays server-side in gitignored `.env` only; `.env.example` contains variable names only.
- **Meaningful Solana integration (hard rule):** Core dataset is Solana onchain (`network = solana`) launchpad pools, SPL mint/freeze authorities, graduation tracking, and Solscan/GeckoTerminal links.
- **Open decisions / optional future work:** Read-only Solana wallet connect (to grade launchpad tokens a wallet bought or holds) is an optional stretch goal after core proof; hosted deployment target and Postgres swap are pending final submission; Analyst API key features remain honestly disclosed until the key is claimed and configured.

## Brand Commitments

- Name: **Launchpad Survival** (entered in the Long Tail hackathon, Analytics, Data & Media track).
- Voice: Editorial, empirical, data-journalism clarity ("Show what the numbers mean, not just the numbers") with blunt honesty about sample scope and API-tier limitations.

## Evidence on Hand

- Live synced local SQLite database (`data/launchpad-survival.db`, gitignored) populated from real Solana onchain endpoints (183 tokens across 12 active launchpads as of 2026-12-01).
- 63 sanitized real CoinGecko/GeckoTerminal JSON fixtures and manifest in `fixtures/coingecko/`.
- Verified API tier matrix in `docs/api-matrix.md`, scoring specification in `docs/METHODOLOGY.md`, and hackathon brief in `docs/BRIEF.md`.
- **Absences that must not be fabricated:** No Analyst-tier `megafilter` exhaustive cohort sweeps, no Top-40 individual wallet tables, no historical holder-count curves, and no testimonials, user counts, or partnership claims.

## Product Principles

1. **Evidence over decoration:** Every headline, score, and weekly bullet must trace directly to real stored API data.
2. **Honest incompleteness:** Surface missing horizons, sample sizes (`n`), and Analyst-key gates openly rather than papering over gaps.
3. **Methodology in plain sight:** Keep the 0–100 scoring weights, re-weighting math, and outcome thresholds inspectable alongside the numbers.
4. **Built to be quoted and shared:** Make launchpad cards, cohort cards, and weekly notes immediately legible to judges, writers, and readers.
