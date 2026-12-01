import type {
  OutcomeClass,
  ScoringFormulaSpec,
  TokenPoolRecord,
} from "../contracts";

/**
 * Canonical scoring formula specification rendered in the UI methodology panel
 * and used deterministically by `scoreTokenOutcome`.
 */
export const SCORING_FORMULA_SPEC: ScoringFormulaSpec = {
  version: "1.0.0",
  scale: { min: 0, max: 100 },
  survivalDefinition: {
    minReserveUsd: 1000,
    minVolume24hUsd: 100,
    minTx24h: 3,
    summary:
      "A token is considered alive at snapshot time if pool reserve liquidity is >= $1,000 USD AND (24h volume is >= $100 USD OR 24h transactions are >= 3).",
  },
  outcomeThresholds: {
    thriving:
      "Not dead, composite score >= 70, pool reserve >= $25,000, and 24h volume >= $10,000.",
    surviving:
      "Not dead or thriving, composite score >= 45, pool reserve >= $5,000, and 24h volume >= $500.",
    zombie:
      "Alive (not dead), but fails surviving composite score, liquidity, or 24h volume thresholds.",
    dead:
      "Pool reserve < $1,000 OR (24h volume < $100 AND 24h transactions <= 2) OR composite score < 15.",
  },
  reweightingPolicy:
    "When optional OHLCV history or token security/holder fields are absent, unavailable components receive subScore = null and effectiveWeight = 0, and remaining available components are re-normalized proportionally so effective weights sum to 100%. No missing metric is ever fabricated.",
  components: [
    {
      key: "liquidity",
      label: "Pool Liquidity Depth",
      baseWeight: 30,
      optional: false,
      description:
        "Smooth log-scale score of active pool reserve USD, measuring real tradable depth.",
      benchmarks:
        "< $100 = 0 | $1k ~ 23 | $10k ~ 48 | $50k ~ 66 | $250k ~ 84 | $1M+ = 100",
    },
    {
      key: "volume",
      label: "Volume & Organic Participation",
      baseWeight: 25,
      optional: false,
      description:
        "Blends 24h USD volume, unique traders / transaction counts, and volume-to-liquidity health so drained or wash-heavy pools cannot score high.",
      benchmarks:
        "0 volume & 0 tx = 0 | healthy 0.25x-25x Vol/Liq turnover & active unique traders score highest; < $1k reserve dampens volume credit",
    },
    {
      key: "valuation",
      label: "Valuation & Graduation Progress",
      baseWeight: 20,
      optional: false,
      description:
        "Effective valuation (marketCapUsd ?? fdvUsd) on a log scale anchored to Solana bonding-curve tiers, blended with graduation progress when reported.",
      benchmarks:
        "<= $2.5k = 0 | $5k ~ 8 | $100k ~ 45 | $1M ~ 72 | $10M+ = 100 (+15% blend when graduation data is present)",
    },
    {
      key: "drawdown",
      label: "ATH Retention & Launch Return",
      baseWeight: 15,
      optional: true,
      description:
        "Peak price retention (current vs ATH high) and return since launch computed strictly from synced daily OHLCV candles.",
      benchmarks:
        "Excluded & re-weighted when OHLCV history is empty; 70% peak retention + 30% log return vs launch",
    },
    {
      key: "holdersSecurity",
      label: "Holders & Security Structure",
      baseWeight: 10,
      optional: true,
      description:
        "Evaluates holder breadth, top-10 concentration, creator holding %, mint/freeze authority revocation, and CoinGecko GT score using only non-null fields.",
      benchmarks:
        "Excluded & re-weighted when all security/holder fields are null; partial fields score only present sub-signals",
    },
  ],
};

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/**
 * Maps a positive value onto a smooth 0-100 log10 scale between `minValue` and `maxValue`.
 */
export function logScale(
  value: number,
  minValue: number,
  maxValue: number,
  exponent = 1,
): number {
  if (!Number.isFinite(value) || value <= minValue) return 0;
  if (value >= maxValue) return 100;
  const minLog = Math.log10(minValue);
  const maxLog = Math.log10(maxValue);
  if (maxLog <= minLog) return 0;
  const t = clamp((Math.log10(value) - minLog) / (maxLog - minLog), 0, 1);
  return clamp(100 * Math.pow(t, exponent), 0, 100);
}

export function getTotalTx24h(record: Pick<TokenPoolRecord, "txBuys24h" | "txSells24h">): number {
  const buys = Number.isFinite(record.txBuys24h) ? Math.max(0, record.txBuys24h) : 0;
  const sells = Number.isFinite(record.txSells24h) ? Math.max(0, record.txSells24h) : 0;
  return buys + sells;
}

/**
 * Snapshot liveness predicate shared by survival horizon checks (`survived1d`, `survived7d`, `survived30d`).
 */
export function isAliveNow(
  record: Pick<TokenPoolRecord, "reserveUsd" | "volume24hUsd" | "txBuys24h" | "txSells24h">,
): boolean {
  const { minReserveUsd, minVolume24hUsd, minTx24h } =
    SCORING_FORMULA_SPEC.survivalDefinition;
  const reserve = Number.isFinite(record.reserveUsd) ? record.reserveUsd : 0;
  const volume = Number.isFinite(record.volume24hUsd) ? record.volume24hUsd : 0;
  const txTotal = getTotalTx24h(record);
  return reserve >= minReserveUsd && (volume >= minVolume24hUsd || txTotal >= minTx24h);
}

/**
 * Deterministic outcome classification from snapshot liquidity, volume, tx count, and composite score.
 */
export function classifyOutcome(
  record: Pick<TokenPoolRecord, "reserveUsd" | "volume24hUsd" | "txBuys24h" | "txSells24h">,
  score: number,
): OutcomeClass {
  const reserve = Number.isFinite(record.reserveUsd) ? record.reserveUsd : 0;
  const volume = Number.isFinite(record.volume24hUsd) ? record.volume24hUsd : 0;
  const txTotal = getTotalTx24h(record);

  if (
    reserve < 1000 ||
    (volume < 100 && txTotal <= 2) ||
    score < 15
  ) {
    return "dead";
  }

  if (score >= 70 && reserve >= 25_000 && volume >= 10_000) {
    return "thriving";
  }

  if (score >= 45 && reserve >= 5_000 && volume >= 500) {
    return "surviving";
  }

  return "zombie";
}
