---
version: 1
slug: "src-app-page-tsx"
primary_target: "src/app/page.tsx"
related_targets: ["src/app/launchpad/[slug]/page.tsx","src/app/token/[address]/page.tsx","src/app/api/og/launchpad/[slug]/route.tsx","src/app/api/og/cohort/[cohort]/route.tsx"]
---

# Launchpad Survival — Quarantine Command Surface Brief

- **Primary target:** `src/app/page.tsx`
- **Related targets:** `src/app/launchpad/[slug]/page.tsx`, `src/app/token/[address]/page.tsx`, `src/app/api/og/launchpad/[slug]/route.tsx`, `src/app/api/og/cohort/[cohort]/route.tsx`
- **Visitor mode:** Operate (live Solana launchpad mortality dashboard, sector drilldowns, token triage, and shareable OG dispatches)
- **Audience & job:** Hackathon judges (3-minute demo evaluation), crypto researchers, newsletter writers, and Solana traders comparing 1d/7d/30d launchpad survival odds, diagnosing individual token health, and exporting accurate share cards and weekly notes.
- **Hard constraints:** Zero fabricated data (`—` for null horizons/missing optional fields), visible CoinGecko + GeckoTerminal attribution on every view and OG card, server-only `COINGECKO_API_KEY`, local SQLite persistence, zero console errors across `1440x900` and `390x844`.

## Direction contract

THESIS: Frame Solana launchpad survival as a high-contrast Quarantine Command survival board ("The Last Stand" tactical emergency HUD)—refusing both generic neon-slate crypto terminals and sterile white SaaS card grids.

OWN-WORLD: Olive-black bunker ground (`#111410`), elevated tactical steel panels (`#171c15` / `#1f261c`) separated by 1px olive-iron seams (`#333c2e`), warm bone foreground (`#ece8dc`), olive-tinted secondary ink (`#a4ae9b`), hazard-amber command accents (`#e8a828`), and quarantined semantic state inks (`#4aba6a` thriving/holding, `#4a90b8` surviving, `#d98a22` zombie/contested, `#d13b30` dead/overrun). Type: Oswald condensed uppercase display, Public Sans body/UI, Martian Mono strictly for tabular measurements and addresses. Signature move: segmented Barricade Integrity survival bars and sector-coded (`SEC-01..SEC-12`) status stamps paired with a Safehouse Radio Weekly Dispatch.

STORY: Within three seconds a judge or analyst sees exact Solana mortality (`82%` dead/zombie across `183` real tokens), compares all `12` active launchpads (bonding curve vs. graduated AMM) on sortable survival & head-to-head metrics, drills into any sector or token's 0–100 re-weighted score + OHLCV decay curve, and copies a verified weekly dispatch or 1200×630 OG card.

FIRST VIEWPORT: Top 8px amber/olive hazard stripe and 64px Quarantine Command navigation bar (with SOL spot price, API tier badge, and live token search/jump), immediately followed by the full-width Barricade Integrity Wave Bar (`82.0% OVERRUN`, proportional segmented thriving/surviving/zombie/dead bar, `27.8/100` median score), opening directly into a two-column working command view: the filterable, sortable Sector Survival Roster table on the left (primary action: filter/sort/compare launchpads or open any sector drilldown) and the Safehouse Radio Weekly Dispatch panel on the right.

FORM: Quarantine Sector Broadcast, position 3 on the Last Stand grounded list, seed:8e4705ca99a71995 (steered by user to The Last Stand zombie apocalypse game UI; raised with vertical survival telemetry bars, sector coordinate codes SEC-01..SEC-12, quarantined state-color plates, duration-scaled survival meters, and monumental headline/tabular contrast).

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
