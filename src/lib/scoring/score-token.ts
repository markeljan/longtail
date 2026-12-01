import type {
  OhlcvCandle,
  ScoreComponentBreakdown,
  ScoreComponentKey,
  ScoredTokenOutcome,
  TokenPoolRecord,
} from "../contracts";
import {
  SCORING_FORMULA_SPEC,
  clamp,
  classifyOutcome,
  getTotalTx24h,
  isAliveNow,
  logScale,
  roundTo,
} from "./formula";

interface ComponentDraft {
  key: ScoreComponentKey;
  label: string;
  rawValueLabel: string;
  available: boolean;
  baseWeight: number;
  subScore: number | null;
  missingReason?: string;
}

const BASE_WEIGHT_BY_KEY: Record<ScoreComponentKey, { label: string; baseWeight: number }> =
  Object.fromEntries(
    SCORING_FORMULA_SPEC.components.map((c) => [
      c.key,
      { label: c.label, baseWeight: c.baseWeight },
    ]),
  ) as Record<ScoreComponentKey, { label: string; baseWeight: number }>;

function parseIsoTimestampMs(isoDate: string): number {
  const ms = Date.parse(isoDate);
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Returns the UTC calendar day (`YYYY-MM-DD`) for an ISO-8601 timestamp.
 */
export function getUtcCohortDay(isoDate: string): string {
  const ms = Date.parse(isoDate);
  if (!Number.isFinite(ms)) {
    return isoDate.slice(0, 10);
  }
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Returns the UTC Monday (`YYYY-MM-DD`) representing the ISO launch cohort week.
 */
export function getUtcCohortWeek(isoDate: string): string {
  const ms = Date.parse(isoDate);
  if (!Number.isFinite(ms)) {
    return isoDate.slice(0, 10);
  }
  const d = new Date(ms);
  const daysSinceMonday = (d.getUTCDay() + 6) % 7;
  const mondayMs = Date.UTC(
    d.getUTCFullYear(),
    d.getUTCMonth(),
    d.getUTCDate() - daysSinceMonday,
  );
  return new Date(mondayMs).toISOString().slice(0, 10);
}

function formatCompactUsd(value: number): string {
  if (!Number.isFinite(value)) return "$0";
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(1)}k`;
  if (value >= 1) return `$${value.toFixed(0)}`;
  return `$${value.toFixed(2)}`;
}

function scoreLiquidityComponent(record: TokenPoolRecord): ComponentDraft {
  const meta = BASE_WEIGHT_BY_KEY.liquidity;
  const reserve = Number.isFinite(record.reserveUsd) ? Math.max(0, record.reserveUsd) : 0;
  const subScore = roundTo(logScale(reserve, 100, 1_000_000, 1.05), 2);
  return {
    key: "liquidity",
    label: meta.label,
    rawValueLabel: `${formatCompactUsd(reserve)} reserve`,
    available: true,
    baseWeight: meta.baseWeight,
    subScore,
  };
}

function scoreVolumeComponent(record: TokenPoolRecord): ComponentDraft {
  const meta = BASE_WEIGHT_BY_KEY.volume;
  const reserve = Number.isFinite(record.reserveUsd) ? Math.max(0, record.reserveUsd) : 0;
  const volume24h = Number.isFinite(record.volume24hUsd)
    ? Math.max(0, record.volume24hUsd)
    : 0;
  const txTotal = getTotalTx24h(record);
  const traders =
    record.uniqueTraders24h !== null && Number.isFinite(record.uniqueTraders24h)
      ? Math.max(0, record.uniqueTraders24h)
      : null;

  if (volume24h <= 0 && txTotal <= 0) {
    return {
      key: "volume",
      label: meta.label,
      rawValueLabel: "$0 24h vol · 0 tx",
      available: true,
      baseWeight: meta.baseWeight,
      subScore: 0,
    };
  }

  const volumeDepthScore = logScale(volume24h, 100, 1_000_000);
  const txScore = logScale(txTotal, 3, 25_000);
  const participationScore =
    traders !== null
      ? 0.7 * logScale(traders, 3, 5_000) + 0.3 * txScore
      : txScore;

  // Volume-to-liquidity health: penalize empty pools and extreme wash turnover.
  let volLiqHealth = 0;
  if (reserve >= 100) {
    const volToLiq = volume24h / reserve;
    if (volToLiq < 0.25) {
      volLiqHealth = clamp((volToLiq / 0.25) * 100, 0, 100);
    } else if (volToLiq <= 25) {
      volLiqHealth = 100;
    } else {
      const excessDecades = Math.log10(volToLiq) - Math.log10(25);
      volLiqHealth = clamp(100 * (1 - excessDecades / 2.5), 10, 100);
    }

    if (traders !== null && traders > 0 && txTotal / traders > 200) {
      volLiqHealth *= 0.75;
    }
  }

  let combined =
    0.5 * volumeDepthScore + 0.3 * participationScore + 0.2 * volLiqHealth;

  // Dampen volume credit for drained/illiquid pools (< $1,000 reserve).
  if (reserve < 1000) {
    combined *= clamp(reserve / 1000, 0, 1);
  }

  const traderSuffix = traders !== null ? ` · ${traders.toLocaleString("en-US")} traders` : "";
  return {
    key: "volume",
    label: meta.label,
    rawValueLabel: `${formatCompactUsd(volume24h)} 24h · ${txTotal.toLocaleString("en-US")} tx${traderSuffix}`,
    available: true,
    baseWeight: meta.baseWeight,
    subScore: roundTo(clamp(combined, 0, 100), 2),
  };
}

function getEffectiveValuation(record: TokenPoolRecord): number | null {
  const candidates = [
    record.effectiveValuationUsd,
    record.marketCapUsd,
    record.fdvUsd,
  ];
  for (const candidate of candidates) {
    if (candidate !== null && Number.isFinite(candidate) && candidate > 0) {
      return candidate;
    }
  }
  return null;
}

function scoreValuationComponent(record: TokenPoolRecord): ComponentDraft {
  const meta = BASE_WEIGHT_BY_KEY.valuation;
  const effectiveVal = getEffectiveValuation(record);
  const reserve = Number.isFinite(record.reserveUsd) ? Math.max(0, record.reserveUsd) : 0;

  const valScore = effectiveVal !== null ? logScale(effectiveVal, 2_500, 10_000_000) : 0;

  const sec = record.securityAndHolders;
  const gradScore =
    sec?.graduationCompleted === true
      ? 100
      : sec?.graduationPct !== null && sec?.graduationPct !== undefined && Number.isFinite(sec.graduationPct)
        ? clamp(sec.graduationPct, 0, 100)
        : null;

  let blended = gradScore !== null ? 0.85 * valScore + 0.15 * gradScore : valScore;

  // Drained pools cannot sustain high valuation scores on stale FDV alone.
  if (reserve < 1000) {
    blended *= clamp(0.25 + 0.75 * (reserve / 1000), 0, 1);
  }

  const valLabel = effectiveVal !== null ? formatCompactUsd(effectiveVal) : "N/A";
  const gradLabel =
    sec?.graduationCompleted === true
      ? " · graduated"
      : gradScore !== null
        ? ` · ${roundTo(gradScore, 1)}% curve`
        : "";

  return {
    key: "valuation",
    label: meta.label,
    rawValueLabel: `${valLabel}${gradLabel}`,
    available: true,
    baseWeight: meta.baseWeight,
    subScore: roundTo(clamp(blended, 0, 100), 2),
  };
}

interface DrawdownAnalysis {
  component: ComponentDraft;
  peakPriceUsd: number | null;
  launchPriceUsd: number | null;
  athDrawdownPct: number | null;
  returnSinceLaunchPct: number | null;
  peakValuationUsd: number | null;
}

function analyzeDrawdown(
  record: TokenPoolRecord,
  ohlcvDaily: readonly OhlcvCandle[],
): DrawdownAnalysis {
  const meta = BASE_WEIGHT_BY_KEY.drawdown;
  const validCandles = ohlcvDaily
    .filter(
      (c) =>
        Number.isFinite(c.timestampSec) &&
        Number.isFinite(c.high) &&
        Number.isFinite(c.close) &&
        c.high > 0 &&
        c.close > 0,
    )
    .slice()
    .sort((a, b) => a.timestampSec - b.timestampSec);

  if (validCandles.length === 0) {
    return {
      component: {
        key: "drawdown",
        label: meta.label,
        rawValueLabel: "No OHLCV history",
        available: false,
        baseWeight: meta.baseWeight,
        subScore: null,
        missingReason: "OHLCV history not yet synced for this pool",
      },
      peakPriceUsd: null,
      launchPriceUsd: null,
      athDrawdownPct: null,
      returnSinceLaunchPct: null,
      peakValuationUsd: null,
    };
  }

  const firstCandle = validCandles[0];
  const lastCandle = validCandles[validCandles.length - 1];
  const launchPriceUsd =
    Number.isFinite(firstCandle.open) && firstCandle.open > 0
      ? firstCandle.open
      : firstCandle.close;

  const snapshotPrice =
    record.priceUsd !== null && Number.isFinite(record.priceUsd) && record.priceUsd > 0
      ? record.priceUsd
      : lastCandle.close;

  let maxHigh = snapshotPrice;
  for (const candle of validCandles) {
    if (candle.high > maxHigh) {
      maxHigh = candle.high;
    }
  }
  const peakPriceUsd = maxHigh;

  const athDrawdownPct = roundTo(((snapshotPrice - peakPriceUsd) / peakPriceUsd) * 100, 2);
  const returnSinceLaunchPct = roundTo(
    ((snapshotPrice - launchPriceUsd) / launchPriceUsd) * 100,
    2,
  );

  const effectiveVal = getEffectiveValuation(record);
  const peakValuationUsd =
    effectiveVal !== null && snapshotPrice > 0
      ? roundTo(effectiveVal * (peakPriceUsd / snapshotPrice), 2)
      : null;

  const retentionRatio = clamp(snapshotPrice / peakPriceUsd, 0, 1);
  const retentionScore = 100 * Math.pow(retentionRatio, 0.55);

  const returnMult = launchPriceUsd > 0 ? snapshotPrice / launchPriceUsd : 0;
  const returnScore =
    returnMult > 0 ? clamp(((Math.log10(returnMult) + 1) / 3) * 100, 0, 100) : 0;

  const subScore = roundTo(clamp(0.7 * retentionScore + 0.3 * returnScore, 0, 100), 2);
  const sign = returnSinceLaunchPct >= 0 ? "+" : "";

  return {
    component: {
      key: "drawdown",
      label: meta.label,
      rawValueLabel: `${athDrawdownPct.toFixed(1)}% from ATH · ${sign}${returnSinceLaunchPct.toFixed(0)}% vs launch (${validCandles.length}d)`,
      available: true,
      baseWeight: meta.baseWeight,
      subScore,
    },
    peakPriceUsd,
    launchPriceUsd,
    athDrawdownPct,
    returnSinceLaunchPct,
    peakValuationUsd,
  };
}

function scoreHoldersSecurityComponent(record: TokenPoolRecord): ComponentDraft {
  const meta = BASE_WEIGHT_BY_KEY.holdersSecurity;
  const sec = record.securityAndHolders;

  if (!sec) {
    return {
      key: "holdersSecurity",
      label: meta.label,
      rawValueLabel: "Unavailable",
      available: false,
      baseWeight: meta.baseWeight,
      subScore: null,
      missingReason: "Token security/holder info unavailable",
    };
  }

  const signals: Array<{ weight: number; score: number }> = [];
  const labelParts: string[] = [];

  if (sec.holdersCount !== null && Number.isFinite(sec.holdersCount) && sec.holdersCount >= 0) {
    const holderScore = logScale(Math.max(1, sec.holdersCount), 1, 10_000);
    signals.push({ weight: 30, score: holderScore });
    labelParts.push(`${sec.holdersCount.toLocaleString("en-US")} holders`);
  }

  if (sec.top10HolderPct !== null && Number.isFinite(sec.top10HolderPct)) {
    const concScore = clamp(((95 - sec.top10HolderPct) / (95 - 15)) * 100, 0, 100);
    signals.push({ weight: 25, score: concScore });
    labelParts.push(`Top10 ${sec.top10HolderPct.toFixed(1)}%`);
  }

  if (sec.developerHoldingPct !== null && Number.isFinite(sec.developerHoldingPct)) {
    const devScore = clamp(((25 - sec.developerHoldingPct) / 24) * 100, 0, 100);
    signals.push({ weight: 15, score: devScore });
    labelParts.push(`Dev ${sec.developerHoldingPct.toFixed(1)}%`);
  }

  const authScores: number[] = [];
  if (sec.mintAuthority !== null) {
    authScores.push(sec.mintAuthority === "no" ? 100 : 0);
  }
  if (sec.freezeAuthority !== null) {
    authScores.push(sec.freezeAuthority === "no" ? 100 : 0);
  }
  if (authScores.length > 0) {
    const authAvg = authScores.reduce((acc, s) => acc + s, 0) / authScores.length;
    signals.push({ weight: 15, score: authAvg });
    if (authAvg === 100) {
      labelParts.push("Mint/Freeze revoked");
    } else if (authAvg === 0) {
      labelParts.push("Authority active");
    } else {
      labelParts.push("Partial authority revoked");
    }
  }

  if (sec.gtScore !== null && Number.isFinite(sec.gtScore)) {
    signals.push({ weight: 15, score: clamp(sec.gtScore, 0, 100) });
    labelParts.push(`GT ${sec.gtScore.toFixed(0)}`);
  }

  if (signals.length === 0) {
    return {
      key: "holdersSecurity",
      label: meta.label,
      rawValueLabel: "Unavailable",
      available: false,
      baseWeight: meta.baseWeight,
      subScore: null,
      missingReason: "Token security/holder info unavailable",
    };
  }

  const totalSignalWeight = signals.reduce((acc, s) => acc + s.weight, 0);
  const subScore = roundTo(
    signals.reduce((acc, s) => acc + s.score * s.weight, 0) / totalSignalWeight,
    2,
  );

  return {
    key: "holdersSecurity",
    label: meta.label,
    rawValueLabel: labelParts.join(" · "),
    available: true,
    baseWeight: meta.baseWeight,
    subScore,
  };
}

function reweightAndFinalizeComponents(drafts: readonly ComponentDraft[]): {
  components: ScoreComponentBreakdown[];
  score: number;
  reweighted: boolean;
} {
  const availableDrafts = drafts.filter(
    (d): d is ComponentDraft & { subScore: number } =>
      d.available && d.subScore !== null,
  );
  const reweighted = drafts.some((d) => !d.available);

  const totalAvailableBaseWeight = availableDrafts.reduce(
    (acc, d) => acc + d.baseWeight,
    0,
  );

  if (availableDrafts.length === 0 || totalAvailableBaseWeight <= 0) {
    return {
      components: drafts.map((d) => ({
        key: d.key,
        label: d.label,
        rawValueLabel: d.rawValueLabel,
        available: false,
        baseWeight: d.baseWeight,
        effectiveWeight: 0,
        subScore: null,
        weightedContribution: 0,
        ...(d.missingReason ? { missingReason: d.missingReason } : {}),
      })),
      score: 0,
      reweighted: true,
    };
  }

  const effectiveWeightsByKey = new Map<ScoreComponentKey, number>();
  let assignedSum = 0;
  let largestKey = availableDrafts[0].key;
  let largestBaseWeight = -1;

  for (const draft of availableDrafts) {
    if (draft.baseWeight > largestBaseWeight) {
      largestBaseWeight = draft.baseWeight;
      largestKey = draft.key;
    }
  }

  for (const draft of availableDrafts) {
    if (draft.key === largestKey) continue;
    const weight = roundTo((draft.baseWeight / totalAvailableBaseWeight) * 100, 2);
    effectiveWeightsByKey.set(draft.key, weight);
    assignedSum += weight;
  }
  effectiveWeightsByKey.set(largestKey, roundTo(100 - assignedSum, 2));

  let rawTotal = 0;
  const components: ScoreComponentBreakdown[] = drafts.map((d) => {
    if (!d.available || d.subScore === null) {
      return {
        key: d.key,
        label: d.label,
        rawValueLabel: d.rawValueLabel,
        available: false,
        baseWeight: d.baseWeight,
        effectiveWeight: 0,
        subScore: null,
        weightedContribution: 0,
        ...(d.missingReason ? { missingReason: d.missingReason } : {}),
      };
    }

    const effectiveWeight = effectiveWeightsByKey.get(d.key) ?? 0;
    const exactContribution = (d.subScore * effectiveWeight) / 100;
    rawTotal += exactContribution;
    return {
      key: d.key,
      label: d.label,
      rawValueLabel: d.rawValueLabel,
      available: true,
      baseWeight: d.baseWeight,
      effectiveWeight,
      subScore: d.subScore,
      weightedContribution: roundTo(exactContribution, 2),
    };
  });

  return {
    components,
    score: roundTo(clamp(rawTotal, 0, 100), 1),
    reweighted,
  };
}

function computeEstimatedDaysToDeath(
  outcomeClass: ScoredTokenOutcome["outcomeClass"],
  poolCreatedAt: string,
  ohlcvDaily: readonly OhlcvCandle[],
): number | null {
  if (outcomeClass !== "dead" || ohlcvDaily.length === 0) {
    return null;
  }
  const createdMs = Date.parse(poolCreatedAt);
  if (!Number.isFinite(createdMs)) {
    return null;
  }
  const poolCreatedTs = Math.floor(createdMs / 1000);

  let lastActiveTs: number | null = null;
  for (const candle of ohlcvDaily) {
    if (
      Number.isFinite(candle.timestampSec) &&
      Number.isFinite(candle.volumeUsd) &&
      candle.volumeUsd >= 100
    ) {
      if (lastActiveTs === null || candle.timestampSec > lastActiveTs) {
        lastActiveTs = candle.timestampSec;
      }
    }
  }

  if (lastActiveTs === null) {
    return null;
  }

  return roundTo(Math.max(0, (lastActiveTs - poolCreatedTs) / 86_400), 1);
}

/**
 * Pure, deterministic scorer for a Solana launchpad pool snapshot + optional daily OHLCV history.
 */
export function scoreTokenOutcome(
  record: TokenPoolRecord,
  ohlcvDaily: readonly OhlcvCandle[],
  asOfIso?: string,
): ScoredTokenOutcome {
  const scoredAt = asOfIso ?? record.snapshotAt;
  const createdMs = parseIsoTimestampMs(record.poolCreatedAt);
  const asOfMs = parseIsoTimestampMs(scoredAt);
  const ageDays =
    createdMs > 0 && asOfMs > 0
      ? roundTo(Math.max(0, (asOfMs - createdMs) / 86_400_000), 2)
      : 0;

  const liquidityDraft = scoreLiquidityComponent(record);
  const volumeDraft = scoreVolumeComponent(record);
  const valuationDraft = scoreValuationComponent(record);
  const drawdownAnalysis = analyzeDrawdown(record, ohlcvDaily);
  const holdersDraft = scoreHoldersSecurityComponent(record);

  const { components, score, reweighted } = reweightAndFinalizeComponents([
    liquidityDraft,
    volumeDraft,
    valuationDraft,
    drawdownAnalysis.component,
    holdersDraft,
  ]);

  const outcomeClass = classifyOutcome(record, score);
  const aliveNow = isAliveNow(record);

  const effectiveVal = getEffectiveValuation(record);
  const maxObservedValuation = Math.max(
    effectiveVal ?? 0,
    drawdownAnalysis.peakValuationUsd ?? 0,
  );

  return {
    tokenAddress: record.tokenAddress,
    poolAddress: record.poolAddress,
    launchpadSlug: record.launchpadSlug,
    cohortDay: getUtcCohortDay(record.poolCreatedAt),
    cohortWeek: getUtcCohortWeek(record.poolCreatedAt),
    ageDays,
    outcomeClass,
    score,
    components,
    reweighted,
    peakPriceUsd: drawdownAnalysis.peakPriceUsd,
    launchPriceUsd: drawdownAnalysis.launchPriceUsd,
    athDrawdownPct: drawdownAnalysis.athDrawdownPct,
    returnSinceLaunchPct: drawdownAnalysis.returnSinceLaunchPct,
    peakValuationUsd: drawdownAnalysis.peakValuationUsd,
    survived1d: ageDays >= 1 ? aliveNow : null,
    survived7d: ageDays >= 7 ? aliveNow : null,
    survived30d: ageDays >= 30 ? aliveNow : null,
    estimatedDaysToDeath: computeEstimatedDaysToDeath(
      outcomeClass,
      record.poolCreatedAt,
      ohlcvDaily,
    ),
    hitMcap100k: maxObservedValuation >= 100_000,
    hitMcap1m: maxObservedValuation >= 1_000_000,
    hitMcap10m: maxObservedValuation >= 10_000_000,
    scoredAt,
  };
}
