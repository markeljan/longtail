---
name: Launchpad Survival
description: Quarantine Command survival-board design system for Solana launchpad cohort mortality analytics.
colors:
  bunker-canvas: "#111410"
  tactical-surface: "#171c15"
  panel-header: "#1f261c"
  recessed-trough: "#0d100c"
  iron-hairline: "#2a3326"
  iron-strong: "#3b4635"
  bone-ink: "#ece8dc"
  olive-secondary: "#a7b19e"
  olive-muted: "#828d79"
  hazard-amber: "#e8a828"
  amber-tint: "#2a2414"
  status-thriving: "#4aba6a"
  status-surviving: "#4a90b8"
  status-zombie: "#d98a22"
  status-dead: "#d13b30"
typography:
  display:
    fontFamily: "Oswald, ui-sans-serif, system-ui, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: "0.04em"
  headline:
    fontFamily: "Oswald, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.06em"
  body:
    fontFamily: "Public Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: "0em"
  numeric:
    fontFamily: "Martian Mono, ui-monospace, SFMono-Regular, monospace"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.35
    letterSpacing: "0em"
    fontFeature: "tnum"
rounded:
  none: "0px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.hazard-amber}"
    textColor: "{colors.bunker-canvas}"
    rounded: "{rounded.none}"
    padding: "8px 16px"
  button-secondary:
    backgroundColor: "{colors.recessed-trough}"
    textColor: "{colors.bone-ink}"
    rounded: "{rounded.none}"
    padding: "6px 12px"
  panel-surface:
    backgroundColor: "{colors.tactical-surface}"
    textColor: "{colors.bone-ink}"
    rounded: "{rounded.none}"
    padding: "16px 20px"
  stamp-thriving:
    backgroundColor: "{colors.tactical-surface}"
    textColor: "{colors.status-thriving}"
    rounded: "{rounded.none}"
    padding: "2px 8px"
  stamp-dead:
    backgroundColor: "{colors.tactical-surface}"
    textColor: "{colors.status-dead}"
    rounded: "{rounded.none}"
    padding: "2px 8px"
---

# Design System: Launchpad Survival

## Overview

**Creative North Star: "Quarantine Command Survival Board"**

Launchpad Survival pairs *The Last Stand* quarantine-command HUD clarity with empirical Solana onchain journalism. Olive-black bunker surfaces, 1px olive-iron seams, hazard-amber command bands, and quarantined semantic inks make 1d/7d/30d launchpad mortality scannable in seconds. It explicitly rejects neon-slate crypto terminals, soft-shadowed card stacks, eyebrow kickers above headings, and decorative glass blur.

**Key Characteristics:**
- Rectilinear `0px` tactical panels separated by 1px iron seams (`#2a3326` / `#3b4635`).
- Signature 8px diagonal `.hazard-stripe` header band and segmented `BarricadeBar` gauges.
- Olive-tinted secondary text (`#a7b19e` / `#828d79`) on bunker surfaces—never cold gray.
- Three-voice typography: `Oswald` display, `Public Sans` body, `Martian Mono` tabular telemetry.

## Colors

Warm olive-black steel (`#111410`) and bone ink (`#ece8dc`), reserving hazard amber (`#e8a828`) for command controls and quarantining four semantic inks for survival status.

### Primary
- **Hazard Amber** (`#e8a828`): Command crest, active filter tabs, focus rings, `.hazard-stripe`, active cohort highlight.
- **Amber Tint** (`#2a2414`): Public-tier badge and re-weighted formula callouts.

### Neutral
- **Bunker Canvas** (`#111410`), **Tactical Surface** (`#171c15`), **Panel Header** (`#1f261c`), **Recessed Trough** (`#0d100c`) in `src/app/globals.css`.
- **Iron Hairline** (`#2a3326`), **Iron Strong** (`#3b4635`), **Bone Ink** (`#ece8dc`), **Olive Secondary** (`#a7b19e`), **Olive Muted** (`#828d79`).

### Semantic Status
- **Status Thriving** (`#4aba6a`), **Status Surviving** (`#4a90b8`), **Status Zombie** (`#d98a22`), **Status Dead** (`#d13b30`).

**The Quarantined State Rule.** Outcome colors appear only inside status stamps, `BarricadeBar` segments, chart series, and direct outcome numerals—never as background floods across tables.

## Typography

Self-hosted via `next/font/google` (`src/app/layout.tsx`): `Oswald` (uppercase display/stamps), `Public Sans` (body/controls, 65–75ch measure), `Martian Mono` (`.font-numeric` tabular figures, sector codes `SEC-01..SEC-12`, mint addresses).

**The Single-Decimal Score Rule.** Composite scores always render via `formatScore` to 1 decimal (`94.7/100`, `14.6/100`) so badges, OG cards, and autopsy sums always match.

## Layout

- `max-w-[1400px]` container; mobile `390×844` (`px-4`) to desktop `1440×900` (`lg:px-8`).
- Full-width `#barricade-wave` above `xl:grid-cols-[minmax(0,1fr)_365px]` uniting the 11-column sortable leaderboard and Weekly Dispatch.
- All grid/flex children wrapping long names or endpoints enforce `min-w-0` + `break-all`; tables stay inside contained `overflow-x-auto` frames.

## Elevation & Depth

**The Flat-Seam Depth Rule.** Hierarchy uses four olive-dark planes (`#0d100c` → `#111410` → `#171c15` → `#1f261c`) bounded by 1px seams. Drop shadows appear only on floating search dropdowns.

## Shapes

- Uniform `0px` square geometry (`rounded-none`).
- Themed browser surfaces in `src/app/globals.css`: amber selection/caret/`:focus-visible`, olive-iron scrollbars, `3px` underline offset.
- Single authored motion: `.barricade-reveal` `clip-path` sweep (`560ms`), disabled under `prefers-reduced-motion`.

## Components

- `SiteHeader` + `GlobalTokenSearch` (`/` shortcut across synced Solana mints)
- `BarricadeBar` (segmented horizontal outcome gauge) & `OutcomeBadge` (1px full-border stamp + 1-decimal score)
- `LeaderboardTable` (`SEC-01..SEC-12` sortable roster) & `SectorComparePanel` (head-to-head launchpad compare)
- `WeeklyInsightCard` (Copy Markdown + Copy X Thread) & `ShareCardPreview` (live `1200×630` OG PNG via plain `<a>`)
- `CoinGeckoAttribution` (`inline` / `compact` / `footer` links to CoinGecko API + GeckoTerminal)

## Do's and Don'ts

- **Do** render `—` for `null` horizons/metrics; never show `0%` when `eligibleCount === 0`.
- **Do** keep CoinGecko + GeckoTerminal attribution visible on every view and OG PNG share card.
- **Do** use plain `<a target="_blank" rel="noopener noreferrer">` for `/api/og/*` PNG links (never Next.js `<Link>`).
- **Do** enforce `min-w-0` on flex/grid containers holding long mints or API paths.
- **Don't** add kickers/eyebrows above headings, nested cards, or one-sided border bars on rounded boxes.
- **Don't** use gradient text, decorative glassmorphism, Unicode emoji icons, or cold grays on olive surfaces.
- **Don't** leak `COINGECKO_API_KEY` or direction-contract text into client bundles, comments, or DOM.
