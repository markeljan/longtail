import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";

import {
  OUTCOME_CLASS_META,
  OUTCOME_THRESHOLDS,
  OUTCOME_THRESHOLD_TEXT,
  formatThresholdUsd,
  type TokenWithOutcome,
} from "../../src/lib/contracts";
import {
  SCORING_FORMULA_SPEC,
  VERDICT_META,
  buildTrenchDaySummary,
  classifyOutcome,
  classifyTrenchTokens,
  isAliveNow,
  scoreTokenOutcome,
} from "../../src/lib/scoring";
import { RUG_RULES, detectCrashSignal } from "../../src/lib/scoring/trench";
import { loadPoolListFixture } from "./fixture-loader";

const T = OUTCOME_THRESHOLDS;
const R = RUG_RULES;
const usd = formatThresholdUsd;
const methodology = fs.readFileSync(
  path.resolve(process.cwd(), "docs", "METHODOLOGY.md"),
  "utf8",
);
const docUsd = (n: number) => `$${n.toLocaleString("en-US")}`;

function record(reserveUsd: number, volume24hUsd: number, tx: number) {
  return { reserveUsd, volume24hUsd, txBuys24h: tx, txSells24h: 0 };
}

describe("displayed thresholds match the classifier", () => {
  test("classifyOutcome switches exactly at the OUTCOME_THRESHOLDS values", () => {
    const s = T.surviving;
    const th = T.thriving;
    expect(classifyOutcome(record(s.minReserveUsd, s.minVolume24hUsd, 10), s.minScore)).toBe("surviving");
    expect(classifyOutcome(record(s.minReserveUsd, s.minVolume24hUsd, 10), s.minScore - 0.1)).toBe("zombie");
    expect(classifyOutcome(record(s.minReserveUsd - 1, s.minVolume24hUsd, 10), s.minScore)).toBe("zombie");
    expect(classifyOutcome(record(s.minReserveUsd, s.minVolume24hUsd - 1, 10), s.minScore)).toBe("zombie");
    expect(classifyOutcome(record(th.minReserveUsd, th.minVolume24hUsd, 10), th.minScore)).toBe("thriving");
    expect(classifyOutcome(record(th.minReserveUsd, th.minVolume24hUsd, 10), th.minScore - 0.1)).toBe("surviving");
    expect(classifyOutcome(record(T.dead.minReserveUsd - 1, 1e6, 100), 99)).toBe("dead");
    expect(classifyOutcome(record(1e6, 1e6, 100), T.dead.minScore - 0.1)).toBe("dead");
    expect(classifyOutcome(record(1e6, T.dead.minVolume24hUsd - 1, T.dead.maxTx24h), 99)).toBe("dead");
    expect(classifyOutcome(record(1e6, T.dead.minVolume24hUsd - 1, T.dead.maxTx24h + 1), 30)).toBe("zombie");
    expect(isAliveNow(record(T.alive.minReserveUsd, T.alive.minVolume24hUsd, 0))).toBe(true);
    expect(isAliveNow(record(T.alive.minReserveUsd - 1, 1e6, 100))).toBe(false);
  });

  test("outcome copy is generated from the same constants", () => {
    expect(SCORING_FORMULA_SPEC.outcomeThresholds).toEqual({ ...OUTCOME_THRESHOLD_TEXT });
    expect(SCORING_FORMULA_SPEC.survivalDefinition.minReserveUsd).toBe(T.alive.minReserveUsd);
    expect(OUTCOME_THRESHOLD_TEXT.thriving).toContain(`score >= ${T.thriving.minScore}`);
    expect(OUTCOME_THRESHOLD_TEXT.thriving).toContain(`liquidity >= ${usd(T.thriving.minReserveUsd)}`);
    expect(OUTCOME_THRESHOLD_TEXT.surviving).toContain(`24h volume >= ${usd(T.surviving.minVolume24hUsd)}`);
    expect(OUTCOME_THRESHOLD_TEXT.dead).toContain(`score < ${T.dead.minScore}`);
    for (const key of ["thriving", "surviving", "zombie", "dead"] as const) {
      expect(OUTCOME_CLASS_META[key].description).toContain(OUTCOME_THRESHOLD_TEXT[key]);
    }
  });

  test("How We Classify copy states the classifier's numbers and nothing stale", () => {
    expect(VERDICT_META.survivor.description).toContain(`score >= ${T.surviving.minScore}`);
    expect(VERDICT_META.survivor.description).toContain(`liquidity >= ${usd(T.surviving.minReserveUsd)}`);
    expect(VERDICT_META.survivor.description).toContain(`${Math.abs(R.athCrashPct)}%+ below its ATH`);
    expect(VERDICT_META.rug.description).toContain(`down ${Math.abs(R.dump24hPct)}%+ in 24h`);
    expect(VERDICT_META.rug.description).toContain(`under ${usd(R.drainedReserveUsd)}`);
    expect(VERDICT_META.rug.description).toContain(`${usd(R.drainMinPeakValuationUsd)}+ peak`);
    expect(VERDICT_META.rug.description).toContain(`top 10 wallets >= ${R.maxTop10HolderPct}%`);
    expect(VERDICT_META.dead.description).toContain(`score < ${T.dead.minScore}`);
    expect(VERDICT_META.zombie.description).toContain(`score >= ${T.surviving.minScore}`);
    const all = Object.values(VERDICT_META).map((m) => m.description).join(" ");
    expect(all).not.toContain("score >= 50");
    expect(all).not.toContain("score < 25");
    expect(all).not.toContain("25–49");
  });

  test("METHODOLOGY states the same numbers", () => {
    expect(methodology).toContain(
      `\`score >= ${T.thriving.minScore}\` AND \`reserveUsd >= ${docUsd(T.thriving.minReserveUsd)}\` AND \`volume24hUsd >= ${docUsd(T.thriving.minVolume24hUsd)}\``,
    );
    expect(methodology).toContain(
      `\`score >= ${T.surviving.minScore}\` AND \`reserveUsd >= ${docUsd(T.surviving.minReserveUsd)}\` AND \`volume24hUsd >= ${docUsd(T.surviving.minVolume24hUsd)}\``,
    );
    expect(methodology).toContain(
      `\`reserveUsd < ${docUsd(T.dead.minReserveUsd)}\` OR \`(volume24hUsd < ${docUsd(T.dead.minVolume24hUsd)} AND txTotal <= ${T.dead.maxTx24h})\` OR \`score < ${T.dead.minScore}\``,
    );
    expect(methodology).toContain(
      `\`athDrawdownPct <= ${R.athCrashPct}\` OR \`priceChange24hPct <= ${R.dump24hPct}\``,
    );
    expect(methodology).toContain(
      `\`reserveUsd < ${docUsd(R.drainedReserveUsd)}\` AND (\`volume24hUsd >= ${docUsd(R.drainMinVolume24hUsd)}\` OR \`txTotal >= ${R.drainMinTx24h}\` OR \`peakValuationUsd >= ${docUsd(R.drainMinPeakValuationUsd)}\`)`,
    );
    expect(methodology).toContain(
      `\`reserveUsd < ${docUsd(R.thinReserveUsd)}\` AND \`volume24hUsd >= ${docUsd(R.thinMinVolume24hUsd)}\``,
    );
    expect(methodology).toContain(
      `\`top10HolderPct >= ${R.maxTop10HolderPct}\` OR \`developerHoldingPct >= ${R.maxDeveloperHoldingPct}\``,
    );
  });
});

// ---------------------------------------------------------------------------
// Crash rule, using values recorded by the production sync of 2026-12-05 06:00 UTC
// (and 2026-12-04 06:00 UTC where noted), read from the live Trench Report payload.
// ---------------------------------------------------------------------------

const AS_OF = "2026-12-05T06:00:43.389Z";
const BASE = (() => {
  const pool = loadPoolListFixture("gt-dex-pumpswap-pools.json", AS_OF)[0];
  return { ...pool, outcome: scoreTokenOutcome(pool, [], AS_OF) };
})();

function recorded(
  symbol: string,
  tokenAddress: string,
  fields: {
    outcomeClass: "thriving" | "surviving";
    score: number;
    reserveUsd: number;
    volume24hUsd: number;
    athDrawdownPct: number | null;
    priceChange24hPct: number | null;
    poolCreatedAt: string;
  },
): TokenWithOutcome {
  return {
    ...BASE,
    tokenAddress,
    poolAddress: `pool-${tokenAddress}`,
    symbol,
    launchpadSlug: "pumpswap",
    poolCreatedAt: fields.poolCreatedAt,
    reserveUsd: fields.reserveUsd,
    volume24hUsd: fields.volume24hUsd,
    priceChange24hPct: fields.priceChange24hPct,
    txBuys24h: 1000,
    txSells24h: 1000,
    securityAndHolders: null,
    outcome: {
      ...BASE.outcome,
      tokenAddress,
      outcomeClass: fields.outcomeClass,
      score: fields.score,
      athDrawdownPct: fields.athDrawdownPct,
    },
  };
}

const VIDA = recorded("VIDA", "13qp25B4TbLcFeYY1Rs27mug1fYKDmfCqkzfj9uwpump", {
  outcomeClass: "thriving",
  score: 89.6,
  reserveUsd: 503_636.79,
  volume24hUsd: 3_818_608,
  athDrawdownPct: -83.84,
  priceChange24hPct: -87.92,
  poolCreatedAt: "2026-12-03T00:30:05Z",
});
// 2026-12-04 sync: deep ATH drawdown, positive 24h change.
const GOTF = recorded("GOTF", "CnNQdDejM1sHi5i6hvSK8ciGw9PvrmSgQnKZANUPpump", {
  outcomeClass: "thriving",
  score: 86.5,
  reserveUsd: 745_306,
  volume24hUsd: 215_019,
  athDrawdownPct: -95.41,
  priceChange24hPct: 53.319,
  poolCreatedAt: "2026-12-02T15:16:56Z",
});
// 2026-12-04 sync: no OHLCV, -76.8% in 24h.
const MARS = recorded("MARS", "DunRxusqQj6xrqyaTEQ55hPVNPxpzYVobpGU5JFYpump", {
  outcomeClass: "surviving",
  score: 69.5,
  reserveUsd: 27_305,
  volume24hUsd: 894_102,
  athDrawdownPct: null,
  priceChange24hPct: -76.809,
  poolCreatedAt: "2026-12-03T03:47:30Z",
});
// 2026-12-04 sync: 56 days old, -72.22% from ATH: below the bar, stays a survivor.
const QI = recorded("QI", "8TiMkgQiOriginal111111111111111111111111pump", {
  outcomeClass: "thriving",
  score: 83.1,
  reserveUsd: 142_642,
  volume24hUsd: 4_663_774,
  athDrawdownPct: -72.22,
  priceChange24hPct: 103.24,
  poolCreatedAt: "2026-10-09T04:48:07Z",
});
// 2026-12-05 sync: -56.86% from ATH, stays a survivor.
const POIS = recorded("Pois", "CM65K3PoisRecorded1111111111111111111111pump", {
  outcomeClass: "thriving",
  score: 83.9,
  reserveUsd: 108_869,
  volume24hUsd: 3_695_907,
  athDrawdownPct: -56.86,
  priceChange24hPct: 18.716,
  poolCreatedAt: "2025-09-25T05:00:00Z",
});

describe("crash rule overrides survivor class", () => {
  const out = classifyTrenchTokens([VIDA, GOTF, MARS, QI, POIS], AS_OF);
  const by = new Map(out.map((t) => [t.symbol, t]));

  test("$VIDA, 83.8% below its ATH and down 87.9% in 24h, is a rug, not a survivor", () => {
    const v = by.get("VIDA")!;
    expect(v.outcomeClass).toBe("thriving");
    expect(v.score).toBe(89.6);
    expect(v.verdict).toBe("rug");
    expect(v.isRug).toBe(true);
    expect(v.verdictReason).toBe("Crashed -83.8% from ATH ($503.6K liquidity left)");
    // Data values are passed through unchanged.
    expect(v.athDrawdownPct).toBe(-83.84);
    expect(v.priceChange24hPct).toBe(-87.92);
    expect(v.reserveUsd).toBe(503_636.79);
  });

  test("ATH crash and 24h dump each trigger on their own", () => {
    expect(by.get("GOTF")?.verdict).toBe("rug");
    expect(by.get("GOTF")?.verdictReason).toContain("Crashed -95.4% from ATH");
    expect(by.get("MARS")?.verdict).toBe("rug");
    expect(by.get("MARS")?.verdictReason).toContain("Dumped -76.8% in 24h");
  });

  test("survivors with drawdowns short of the threshold stay survivors", () => {
    expect(by.get("QI")?.verdict).toBe("survivor");
    expect(by.get("Pois")?.verdict).toBe("survivor");
  });

  test("thresholds are inclusive and match RUG_RULES", () => {
    const at = (dd: number | null, p24: number | null) =>
      detectCrashSignal({
        reserveUsd: 10_000,
        volume24hUsd: 10_000,
        priceChange24hPct: p24,
        outcome: { athDrawdownPct: dd },
      }).isRug;
    expect(at(R.athCrashPct, null)).toBe(true);
    expect(at(R.athCrashPct + 0.01, null)).toBe(false);
    expect(at(null, R.dump24hPct)).toBe(true);
    expect(at(null, R.dump24hPct + 0.01)).toBe(false);
    expect(at(null, null)).toBe(false);
  });

  test("counts move from survivor to rug and still sum to the total", () => {
    const summary = buildTrenchDaySummary(out, { asOfIso: AS_OF });
    expect(summary.counts.survivor).toBe(2);
    expect(summary.counts.rug).toBe(3);
    expect(summary.totalTokens).toBe(5);
  });
});
