# Launchpad Survival — Cohort & Scoring Methodology

This document specifies the exact cohort definitions, launchpad deduplication rules, deterministic **0–100 Composite Success Score**, proportional weight re-normalization, outcome classification thresholds, and survival horizon calculations implemented in:

- [`src/lib/contracts.ts`](../src/lib/contracts.ts)
- [`src/lib/scoring/formula.ts`](../src/lib/scoring/formula.ts)
- [`src/lib/scoring/score-token.ts`](../src/lib/scoring/score-token.ts)
- [`src/lib/scoring/aggregations.ts`](../src/lib/scoring/aggregations.ts)
- [`src/lib/scoring/trench.ts`](../src/lib/scoring/trench.ts) (headline survivor rules, data-quality warnings, sample label)
- [`scripts/sync.ts`](../scripts/sync.ts)

**Formula Version:** `1.0.0` (`SCORING_FORMULA_SPEC.version`)

---

## 1. Cohort Definitions & Age

Every token pool is assigned to UTC time cohorts derived strictly from its pool creation timestamp (`poolCreatedAt`, mapped from `attributes.pool_created_at`):

- **`cohortDay` (`getUtcCohortDay`):** UTC calendar date formatted as `YYYY-MM-DD` (e.g., `2026-12-01`).
- **`cohortWeek` (`getUtcCohortWeek`):** UTC Monday `YYYY-MM-DD` of the ISO week containing `poolCreatedAt`:
  ```text
  daysSinceMonday = (utcDayOfWeek + 6) % 7   // Sunday (0) -> 6, Monday (1) -> 0
  cohortWeek      = UTC midnight of (poolCreatedAt - daysSinceMonday days) formatted as YYYY-MM-DD
  ```
- **`ageDays`:** Elapsed days between `poolCreatedAt` and `asOfIso` (defaults to `record.snapshotAt`), clamped at `>= 0` and rounded to 2 decimals:
  ```text
  ageDays = roundTo(max(0, (asOfMs - createdMs) / 86_400_000), 2)
  ```

---

## 2. Launchpad Taxonomy & Pool Deduplication

### Authoritative Venue Attribution

Live probes in [`docs/api-matrix.md`](./api-matrix.md) showed that `gt_category_ids` can be noisy across launchpads (for example, a `bags-fm` token tagged under `["pump-fun"]`). Therefore, launchpad attribution uses **`relationships.dex.data.id`** exclusively, matched against the 13 verified active Solana launchpad definitions in `SOLANA_LAUNCHPADS`:

| Venue Type | Launchpad Slugs |
| --- | --- |
| `bonding_curve` (12) | `pump-fun`, `raydium-launchlab`, `letsbonk-fun`, `meteora-dbc`, `bags-fm`, `moonshot`, `moonit`, `stonkfun`, `boop-fun`, `daos-fun`, `virtuals-solana`, `printr-v2` |
| `graduated_amm` (1) | `pumpswap` (`parentLaunchpadSlug: "pump-fun"`) |

Five additional Solana launchpad DEX IDs returned by `GET /networks/solana/dexes` (`heaven`, `clanker-solana`, `wavebreak`, `token-mill`, `memefun`) yielded `0` pools in live top-pool probes and are tracked transparently in `INACTIVE_SOLANA_LAUNCHPADS`.

### Canonical Pool Deduplication (`dedupePoolsByToken` / `isPreferredPool`)

Because a single Solana token mint can appear on both its initial bonding curve (e.g., `pump-fun`) and its graduated AMM (`pumpswap`), `scripts/sync.ts` deduplicates collected pools by `tokenAddress` using `isPreferredPool(candidate, existing)`:

1. **Graduated AMM priority:** If one pool has `venueType === "graduated_amm"` with `reserveUsd >= 100` and the other is a `bonding_curve`, the `graduated_amm` pool wins—ensuring graduated tokens are evaluated on their live AMM liquidity rather than their drained bonding curve.
2. **Higher liquidity:** Otherwise, the pool with strictly higher `reserveUsd` wins.
3. **Higher 24h volume:** If reserves tie, higher `volume24hUsd` wins.
4. **Deterministic tie-breaker:** Lexicographically smaller `poolAddress` wins.

### Enrichment Selection (`selectEnrichmentSample`)

Up to `--enrich-limit` tokens (default `26` on public/demo tier, `80` on analyst tier) are enriched with daily OHLCV (`limit=90`), hourly OHLCV (`limit=168` for the first 10 enriched pools), and `/networks/solana/tokens/{address}/info`. Within each launchpad, `selectEnrichmentSample` interleaves **oldest-created pools** (`poolCreatedAt` ascending) and **highest-reserve pools** (`reserveUsd` descending), then pulls round-robin across launchpads so both aged 7d/30d cohorts and top liquidity leaders receive historical & security enrichment.

---

## 3. Composite Success Score (`0–100`)

`scoreTokenOutcome` evaluates up to 5 components: 3 required market-snapshot components (`75%` combined base weight) and 2 optional enrichment components (`25%` combined base weight).

### Shared Helper: `logScale(value, minValue, maxValue, exponent = 1)`

```text
if value <= minValue (or non-finite) -> 0
if value >= maxValue                 -> 100
t = clamp((log10(value) - log10(minValue)) / (log10(maxValue) - log10(minValue)), 0, 1)
return clamp(100 * (t ^ exponent), 0, 100)
```

### Component Summary

| Key | Label | Base Weight | Optional? | Primary Inputs |
| --- | --- | --- | --- | --- |
| `liquidity` | Pool Liquidity Depth | `30%` | No | `reserveUsd` |
| `volume` | Volume & Organic Participation | `25%` | No | `volume24hUsd`, `txBuys24h + txSells24h`, `uniqueTraders24h`, `reserveUsd` |
| `valuation` | Valuation & Graduation Progress | `20%` | No | `marketCapUsd ?? fdvUsd`, `graduationCompleted`, `graduationPct`, `reserveUsd` |
| `drawdown` | ATH Retention & Launch Return | `15%` | **Yes** | Daily `ohlcv_candles`, `priceUsd` |
| `holdersSecurity` | Holders & Security Structure | `10%` | **Yes** | `holdersCount`, `top10HolderPct`, `developerHoldingPct`, `mintAuthority`, `freezeAuthority`, `gtScore` |

### Exact Component Formulas

#### 1. `liquidity` — Pool Liquidity Depth (`30%`)

```text
subScore = roundTo(logScale(max(0, reserveUsd), 100, 1_000_000, 1.05), 2)
```

Reference anchors: `< $100 = 0` · `$1k ≈ 23` · `$10k ≈ 48` · `$50k ≈ 66` · `$250k ≈ 84` · `$1M+ = 100`.

#### 2. `volume` — Volume & Organic Participation (`25%`)

Let `txTotal = max(0, txBuys24h) + max(0, txSells24h)`. If `volume24hUsd <= 0 && txTotal <= 0`, `subScore = 0`. Otherwise:

1. **Volume depth:** `volumeDepthScore = logScale(volume24hUsd, 100, 1_000_000)`
2. **Participation:**
   - `txScore = logScale(txTotal, 3, 25_000)`
   - If `uniqueTraders24h` is present: `participationScore = 0.7 * logScale(uniqueTraders24h, 3, 5_000) + 0.3 * txScore`
   - Otherwise: `participationScore = txScore`
3. **Volume-to-liquidity health (`volLiqHealth`):**
   - If `reserveUsd < 100`: `volLiqHealth = 0`.
   - Else let `volToLiq = volume24hUsd / reserveUsd`:
     - `volToLiq < 0.25`: `clamp((volToLiq / 0.25) * 100, 0, 100)`
     - `0.25 <= volToLiq <= 25`: `100`
     - `volToLiq > 25` (extreme turnover / wash-trade dampening): `excessDecades = log10(volToLiq) - log10(25)`, `volLiqHealth = clamp(100 * (1 - excessDecades / 2.5), 10, 100)`
   - **Bot-churn penalty:** if `uniqueTraders24h > 0` and `txTotal / uniqueTraders24h > 200`, `volLiqHealth *= 0.75`.
4. **Blend & drained-pool dampening:**
   ```text
   combined = 0.5 * volumeDepthScore + 0.3 * participationScore + 0.2 * volLiqHealth
   if reserveUsd < 1000:
     combined *= clamp(reserveUsd / 1000, 0, 1)
   subScore = roundTo(clamp(combined, 0, 100), 2)
   ```

#### 3. `valuation` — Valuation & Graduation Progress (`20%`)

Let `effectiveVal` be the first positive finite value among `effectiveValuationUsd`, `marketCapUsd`, `fdvUsd` (or `null` if none).

1. **Valuation score:** `valScore = effectiveVal !== null ? logScale(effectiveVal, 2_500, 10_000_000) : 0`
   - Anchors: `<= $2.5k = 0` · `$5k ≈ 8` · `$100k ≈ 45` · `$1M ≈ 72` · `$10M+ = 100`.
2. **Graduation blend:**
   - `gradScore = 100` if `graduationCompleted === true`, else `clamp(graduationPct, 0, 100)` if present, else `null`.
   - `blended = gradScore !== null ? 0.85 * valScore + 0.15 * gradScore : valScore`.
3. **Drained-pool dampening** (prevents dead pools from scoring high on stale FDV):
   ```text
   if reserveUsd < 1000:
     blended *= clamp(0.25 + 0.75 * (reserveUsd / 1000), 0, 1)
   subScore = roundTo(clamp(blended, 0, 100), 2)
   ```

#### 4. `drawdown` — ATH Retention & Launch Return (`15%`, Optional)

Uses daily OHLCV candles with `high > 0` and `close > 0`, sorted ascending by `timestampSec`. If zero valid candles exist, `available = false`, `subScore = null`, `effectiveWeight = 0`.

- `launchPriceUsd = firstCandle.open > 0 ? firstCandle.open : firstCandle.close`
- `snapshotPrice = record.priceUsd > 0 ? record.priceUsd : lastCandle.close`
- `peakPriceUsd = max(snapshotPrice, max(candle.high))`
- `athDrawdownPct = roundTo(((snapshotPrice - peakPriceUsd) / peakPriceUsd) * 100, 2)` (negative percentage, e.g. `-45.00`)
- `returnSinceLaunchPct = roundTo(((snapshotPrice - launchPriceUsd) / launchPriceUsd) * 100, 2)`
- `peakValuationUsd = effectiveVal !== null && snapshotPrice > 0 ? roundTo(effectiveVal * (peakPriceUsd / snapshotPrice), 2) : null`
- Sub-scores:
  ```text
  retentionScore = 100 * (clamp(snapshotPrice / peakPriceUsd, 0, 1) ^ 0.55)
  returnMult     = launchPriceUsd > 0 ? snapshotPrice / launchPriceUsd : 0
  returnScore    = returnMult > 0 ? clamp(((log10(returnMult) + 1) / 3) * 100, 0, 100) : 0
  subScore       = roundTo(clamp(0.7 * retentionScore + 0.3 * returnScore, 0, 100), 2)
  ```
  (`returnScore` maps `0.1x -> 0`, `1x -> 33.33`, `10x -> 66.67`, `100x+ -> 100`.)

#### 5. `holdersSecurity` — Holders & Security Structure (`10%`, Optional)

If `securityAndHolders` is `null` or none of the 5 sub-signals below are non-null, `available = false`, `subScore = null`, `effectiveWeight = 0`. Otherwise, only present sub-signals are averaged by their signal weights (`sum(score * weight) / sum(weight)`, rounded to 2 decimals):

| Sub-Signal | Signal Weight | Formula |
| --- | --- | --- |
| `holdersCount` | `30` | `logScale(max(1, holdersCount), 1, 10_000)` |
| `top10HolderPct` | `25` | `clamp(((95 - top10HolderPct) / (95 - 15)) * 100, 0, 100)` (`<=15% -> 100`, `>=95% -> 0`) |
| `developerHoldingPct` | `15` | `clamp(((25 - developerHoldingPct) / 24) * 100, 0, 100)` (`<=1% -> 100`, `>=25% -> 0`) |
| `mintAuthority` / `freezeAuthority` | `15` | Mean of non-null fields where `"no" -> 100`, `"yes" -> 0` |
| `gtScore` | `15` | `clamp(gtScore, 0, 100)` |

---

## 4. Transparent Proportional Re-Weighting

When optional components (`drawdown` or `holdersSecurity`) are unavailable, **no missing metric is ever imputed or defaulted to zero**. Instead, `reweightAndFinalizeComponents` excludes unavailable components (`effectiveWeight = 0`, `subScore = null`) and re-normalizes available components proportionally:

1. Compute `totalAvailableBaseWeight = sum(d.baseWeight)` over all available components.
2. Identify the available component with the largest `baseWeight` (e.g. `liquidity`, `baseWeight = 30`).
3. For every other available component:
   `effectiveWeight = roundTo((baseWeight / totalAvailableBaseWeight) * 100, 2)`
4. For the largest-weight component:
   `effectiveWeight = roundTo(100 - sum(other effectiveWeights), 2)` — guaranteeing `sum(effectiveWeight) === 100.00%`.
5. Compute total score:
   `score = roundTo(clamp(sum((subScore * effectiveWeight) / 100), 0, 100), 1)`.
6. Set `reweighted = true` whenever any component is unavailable.

### Worked Example (OHLCV Missing, Security Info Present)

Suppose a token has:
- `liquidity`: `subScore = 60.00` (`baseWeight = 30`)
- `volume`: `subScore = 50.00` (`baseWeight = 25`)
- `valuation`: `subScore = 40.00` (`baseWeight = 20`)
- `drawdown`: **unavailable** (no daily OHLCV synced yet; `baseWeight = 15`, excluded)
- `holdersSecurity`: `subScore = 70.00` (`baseWeight = 10`)

Then `totalAvailableBaseWeight = 30 + 25 + 20 + 10 = 85`:

| Component | `subScore` | `baseWeight` | `effectiveWeight` Calculation | `effectiveWeight` | Contribution |
| --- | --- | --- | --- | --- | --- |
| `liquidity` (largest) | `60.00` | `30%` | `100 - (29.41 + 23.53 + 11.76)` | `35.30%` | `60.00 × 35.30% = 21.180` |
| `volume` | `50.00` | `25%` | `roundTo(25 / 85 × 100, 2)` | `29.41%` | `50.00 × 29.41% = 14.705` |
| `valuation` | `40.00` | `20%` | `roundTo(20 / 85 × 100, 2)` | `23.53%` | `40.00 × 23.53% = 9.412` |
| `drawdown` | `null` | `15%` | excluded | `0.00%` | `0.000` |
| `holdersSecurity` | `70.00` | `10%` | `roundTo(10 / 85 × 100, 2)` | `11.76%` | `70.00 × 11.76% = 8.232` |
| **Total** | — | `100%` | — | **`100.00%`** | **`53.529` → `53.5`** (`reweighted: true`) |

*(If both `drawdown` and `holdersSecurity` are unavailable, `totalAvailableBaseWeight = 75`, giving effective weights of `40.00%` / `33.33%` / `26.67%`.)*

---

## 5. Outcome Classification, Survival Horizons & Death Estimation

### Snapshot Liveness (`isAliveNow`)

A pool is considered **alive** at snapshot time if and only if:

```text
reserveUsd >= $1,000  AND  (volume24hUsd >= $100  OR  (txBuys24h + txSells24h) >= 3)
```

### Outcome Classes (`classifyOutcome`)

Evaluated deterministically in this exact order:

| Class | Exact Rule |
| --- | --- |
| **`dead`** | `reserveUsd < $1,000` OR `(volume24hUsd < $100 AND txTotal <= 2)` OR `score < 15` |
| **`thriving`** | Not dead, AND `score >= 70` AND `reserveUsd >= $25,000` AND `volume24hUsd >= $10,000` |
| **`surviving`** | Not dead or thriving, AND `score >= 45` AND `reserveUsd >= $5,000` AND `volume24hUsd >= $500` |
| **`zombie`** | Alive (not dead), but fails one or more `surviving` thresholds |

All outcome thresholds live in `OUTCOME_THRESHOLDS` ([`src/lib/contracts.ts`](../src/lib/contracts.ts)). `classifyOutcome` reads them, and the UI copy (outcome badges, the formula panel) is generated from them, so the stated numbers cannot drift from the classifier. `tests/scoring/thresholds.test.ts` fails if this table, the UI text and the constants disagree.

Outcome class and score are computed at **sync time** and stored in `scored_outcomes`.

### Trench Verdicts (`classifyTrenchTokens`)

The five verdicts shown in the Day Replay and Trench Report are computed **when a page is read**, from the stored token fields and outcome. A change to these rules shows on the next page load; no data is rewritten. Thresholds live in `RUG_RULES` ([`src/lib/scoring/trench.ts`](../src/lib/scoring/trench.ts)), and the "How We Classify" copy (`VERDICT_META`) is generated from them.

Evaluated in this order:

1. **Crash check (every token):** `athDrawdownPct <= -80` OR `priceChange24hPct <= -75` → **`rug`** ("Crashed …% from ATH" / "Dumped …% in 24h").
2. **`survivor`**: outcome class `thriving` or `surviving`, and the crash check did not fire.
3. **`rug`** (non-survivors only), first match wins:
   - drained: `reserveUsd < $500` AND (`volume24hUsd >= $500` OR `txTotal >= 20` OR `peakValuationUsd >= $15,000`)
   - the crash check above
   - thin: `reserveUsd < $2,500` AND `volume24hUsd >= $50,000`
   - concentration: `top10HolderPct >= 60` OR `developerHoldingPct >= 15`
4. **`copycat`**: shares a normalised ticker (2+ alphanumeric characters) with another tracked launch and is not the cluster's original (the surviving launch, else the earliest).
5. **`dead`**: outcome class `dead`.
6. **`zombie`**: everything else.

#### Why a deep drawdown lands in `rug`

Before 2026-12-05 survivor-class pools skipped the rug check entirely, so a pool could be 96% below its peak and still read "survivor". We apply the same crash thresholds the rug rule already used for every other token, and the same verdict:

- **Consistent:** the rug definition shown to users was already "crashed 75%+ in 24h or 80%+ from ATH". Survivor-class pools were the only exemption. The drain and thin-pool signals cannot fire on a pool with survivor-level liquidity, and holder concentration is a "while the pool stalled" signal, so only the crash signal is applied to them.
- **Real trading flow:** a survivor-class pool has at least `$5,000` liquidity and `$500` 24h volume by definition, which is the "real volume" the rug rule asks for.
- **Not zombie or dead:** those verdicts mean thin liquidity and fading volume. A crashed pool usually still has deep liquidity and heavy volume (holders exiting), so calling it a zombie would misdescribe it. Its outcome class and score are kept as stored; only the verdict changes.

Inputs are the stored API values: `athDrawdownPct` comes from synced daily OHLCV and the snapshot price (§3.4), and `priceChange24hPct` is GeckoTerminal's `price_change_percentage.h24` at the snapshot. A pool without OHLCV is judged on the 24h change alone.

Example from the 2026-12-05 06:00 UTC sync: `$VIDA` (`13qp25B4TbLcFeYY1Rs27mug1fYKDmfCqkzfj9uwpump`) was stored `thriving` with score `89.6`, `$503.6K` liquidity, `athDrawdownPct = -83.84` and `priceChange24hPct = -87.92`. It is now `rug` ("Crashed -83.8% from ATH").

### 1d / 7d / 30d Survival Horizons & Honest `null` Handling

Horizon survival flags are evaluated strictly against pool age (`ageDays`):

```text
survived1d  = ageDays >= 1  ? isAliveNow(record) : null
survived7d  = ageDays >= 7  ? isAliveNow(record) : null
survived30d = ageDays >= 30 ? isAliveNow(record) : null
```

When aggregating a launchpad or cohort (`computeSurvivalHorizonStat` in [`src/lib/scoring/aggregations.ts`](../src/lib/scoring/aggregations.ts)):
- Tokens with `null` for a horizon are **excluded** from `eligibleCount`.
- If `eligibleCount === 0`, **`ratePct` is `null`** (displayed as `—` / `N/A`, never `0%`).
- Otherwise `ratePct = roundTo((survivedCount / eligibleCount) * 100, 1)`.

### Estimated Days to Death (`computeEstimatedDaysToDeath`)

Computed only when `outcomeClass === "dead"` and daily OHLCV candles are available (otherwise `null`):
- Finds the latest daily candle timestamp with `volumeUsd >= 100` (`lastActiveTs`).
- If no candle had `volumeUsd >= 100`, returns `null`.
- Otherwise returns `roundTo(max(0, (lastActiveTs - poolCreatedTs) / 86_400), 1)`.

### Valuation Milestones

Using `maxObservedValuation = max(effectiveVal ?? 0, peakValuationUsd ?? 0)`:
- `hitMcap100k`: `maxObservedValuation >= 100_000`
- `hitMcap1m`: `maxObservedValuation >= 1_000_000`
- `hitMcap10m`: `maxObservedValuation >= 10_000_000`

---

## 6. Headline Top Survivor, "Too New to Call" & Data-Quality Warnings

This section does not change any verdict or count (the crash rule in §5 does). It only decides which single survivor the Trench Report, Day Summary, X recap and share cards name as **top survivor**, and which caveats a token page shows.

### Why

On the 2026-12-04 06:01 UTC sync the highest-scoring survivor was `$VIDA` (`13qp25B4TbLcFeYY1Rs27mug1fYKDmfCqkzfj9uwpump`, PumpSwap), score `99.6`. Every input was a real API value, but it was the wrong token to headline:

- The pool was created `2026-12-03T00:30:05Z`, so it was `1.23` days old with **one** daily candle. The snapshot price (`$0.5157`) was above that candle's high, so it was its own peak (`athDrawdownPct = 0`) and `drawdown` scored near 100, and the ~17,500× move from the first candle's open (`$0.0000294`) maxed out `returnScore`.
- It was the **second** `$VIDA` in the sample; another `$VIDA` launched `2026-12-02T08:17:09Z`. Because both were alive, the clone ranking (alive first, then earliest) correctly called it clone #2, but survivors are classified before copycats, so it stayed a survivor and won on score.
- FDV `$515.69M` against `$1.56M` liquidity (331×). GeckoTerminal computes FDV as price × total supply (`~1B` tokens × `$0.5157`), so the number is what the API returned, but almost none of it could be sold at that price.
- 39 unlabelled top-40 wallets each held about `0.05%` of supply, a pattern typical of one buyer split across wallets.
- A day later the public GeckoTerminal API showed it down `-88%` in 24h (price `$0.0616`, FDV `$61.6M`).

### Rules (`HEADLINE_SURVIVOR_RULES`)

A survivor can be named top survivor only if `getHeadlineSurvivorBlockers` returns nothing:

| Rule | Threshold | Reason |
| --- | --- | --- |
| Minimum age | `ageDays >= 3` | One- or two-day-old pools are still in the launch spike; "survived" means little yet. |
| Minimum observations | `>= 3` synced daily OHLCV candles (`countOhlcvCandlesByPool("day")`) | Drawdown and return need more than one bar. No candles at all also blocks. |
| First launch of its ticker | not blocked only if it is the earliest-created member of its clone cluster (`firstLaunchedAddress`) | A later copy of an existing ticker should not headline, even when it outlives the first. |
| No data-quality warning | none of the warnings below | An implausible value should not carry the headline. |

`selectTopSurvivor` then picks the highest score (liquidity breaks ties) among eligible survivors. If none qualifies, the top survivor is shown as "None qualifies yet". The report adds one line stating how many survivors were too new to call.

### Too new to call

`getTooNewToCallReasons(ageDays, dailyCandleCount)` flags a token when `ageDays < 3` or when it has `1–2` daily candles. The token page shows a **TOO NEW TO CALL** chip, marks the score "(provisional)" and lists the reasons. The stored score is not changed or capped.

### Data-quality warnings (`detectDataQualityWarnings`)

Warnings quote the API values unchanged and never edit them:

- **`fdv_liquidity_ratio`**: `fdvUsd / reserveUsd > 100`. Most survivors in the 2026-12-04 sample sat between 1× and 30×; above 100× a small sale would move the price far below the FDV implied price.
- **`uniform_top_holders`**: among unlabelled `topHoldersDetailed` wallets (Analyst tier; labelled wallets such as `LP` are ignored), at least `10` wallets whose shares fall within a 5% band (`max <= min × 1.05`), and they make up at least half of the listed unlabelled wallets.

### Token chart

The chart is titled "Price & Volume". Below 3 candles it says there is too little history to read a trend or a drawdown. The ATH-drawdown badge is grey above `-25%`, amber from `-25%` to `-60%`, and red below `-60%`.

---

## 7. Known Sample Scope & Analyst-Key Limitations

**The rates are of the launches we tracked, not of every Solana launch.** Every survival percentage is shown with its sample: how many launches, their launch-date range, how many launched in the 24h before the latest sync, and the snapshot time(s) (`buildTrenchSample` / `formatTrenchSampleLabel`).

How launches enter the sample (`scripts/sync.ts`): each sync fetches page 1 (20 pools) of `/networks/solana/dexes/{dex}/pools` for each of the 13 launchpads in GeckoTerminal's default order, plus page 1 of `/networks/solana/new_pools`; with an Analyst key it also fetches page 1 of `megafilter` for four pool-age windows. Pools are deduplicated by token and **upserted**, so the stored sample is the union of every sync so far, and each token keeps the values from the last sync that saw it. The sample therefore leans toward active and brand-new pools.

1. **Keyless Top-Pool Selection Bias:** Without `COINGECKO_API_KEY`, `scripts/sync.ts` collects `page=1` (20 pools/page) from per-DEX `/networks/solana/dexes/{dex}/pools` and `/networks/solana/new_pools`. Per-DEX default listings surface currently active/top-liquidity or brand-new pools rather than exhaustive historical launches, which introduces **survivorship / top-pool selection bias** and can leave 7d or 30d `eligibleCount` small or `0` on newer launchpads.
2. **Unbiased Cohort Sweeps via Analyst `megafilter`:** Configuring an Analyst/Pro `COINGECKO_API_KEY` unlocks `GET /onchain/pools/megafilter`, which `scripts/sync.ts` sweeps across explicit pool-age windows (`0-24h`, `1d-7d`, `7d-30d`, `30d-90d`, sorted by `pool_created_at_desc`) for representative cohort denominators.
3. **Additional Analyst-Gated Holder Telemetry:**
   - `GET /onchain/networks/solana/tokens/{address}/top_holders` (top 40 individual wallet addresses, labels, USD values) is `null` in keyless mode; token pages transparently display the aggregate `{ top_10, 11_20, 21_40, rest }` distribution buckets from `/tokens/{address}/info` instead.
   - `GET /onchain/networks/solana/tokens/{address}/holders_chart` (7d/30d/max holder count curve) and `GET /onchain/categories` are similarly Analyst-gated; keyless snapshots record point-in-time holder counts only.
4. **Solana-Specific Upstream Field Nulls:**
   - `market_cap_usd` is `null` for most unverified or bonding-curve tokens (`effectiveValuationUsd` falls back to `fdvUsd`).
   - `is_honeypot` is `"unknown"` on Solana (GoPlus/De.Fi honeypot scans do not cover Solana).
   - `mint_authority`, `freeze_authority`, and `developer_address` can be `null` on certain venues (observed on Raydium Launchlab, Moonshot, and Boop.fun fixtures).
   - `OHLCV` history on keyless GeckoTerminal covers up to 6 months; CoinGecko Analyst+ extends coverage back to September 2021.
