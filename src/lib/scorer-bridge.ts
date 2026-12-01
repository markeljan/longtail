import type {
  OhlcvCandle,
  ScoredTokenOutcome,
  TokenPoolRecord,
} from "./contracts";

/**
 * Bridge between `scripts/sync.ts` (`@data`) and `src/lib/scoring` (`@scoring`).
 *
 * Phase 2 Gate stub: allows `@data` to compile and test cleanly in parallel;
 * Coordinator replaces the implementation with a direct re-export of
 * `scoreTokenOutcome` from `./scoring` at Phase 3 integration.
 */
export type ScoreTokenFn = (
  record: TokenPoolRecord,
  ohlcvDaily: readonly OhlcvCandle[],
  asOfIso?: string,
) => ScoredTokenOutcome;

export const scoreTokenWithBridge: ScoreTokenFn = (
  record,
  _ohlcvDaily,
  asOfIso,
) => {
  const nowIso = asOfIso ?? record.snapshotAt;
  const createdMs = Date.parse(record.poolCreatedAt);
  const nowMs = Date.parse(nowIso);
  const ageDays = Number.isFinite(createdMs) && Number.isFinite(nowMs)
    ? Math.max(0, (nowMs - createdMs) / 86_400_000)
    : 0;
  const cohortDay = record.poolCreatedAt.slice(0, 10);
  return {
    tokenAddress: record.tokenAddress,
    poolAddress: record.poolAddress,
    launchpadSlug: record.launchpadSlug,
    cohortDay,
    cohortWeek: cohortDay,
    ageDays,
    outcomeClass: "zombie",
    score: 0,
    components: [],
    reweighted: true,
    peakPriceUsd: null,
    launchPriceUsd: null,
    athDrawdownPct: null,
    returnSinceLaunchPct: null,
    peakValuationUsd: null,
    survived1d: null,
    survived7d: null,
    survived30d: null,
    estimatedDaysToDeath: null,
    hitMcap100k: (record.effectiveValuationUsd ?? 0) >= 100_000,
    hitMcap1m: (record.effectiveValuationUsd ?? 0) >= 1_000_000,
    hitMcap10m: (record.effectiveValuationUsd ?? 0) >= 10_000_000,
    scoredAt: nowIso,
  };
};
