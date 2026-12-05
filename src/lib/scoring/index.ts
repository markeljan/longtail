export { SCORING_FORMULA_SPEC, isAliveNow, classifyOutcome } from "./formula";
export {
  scoreTokenOutcome,
  getUtcCohortDay,
  getUtcCohortWeek,
} from "./score-token";
export {
  computeSurvivalHorizonStat,
  buildLaunchpadLeaderboard,
  buildCohortSeries,
  summarizeOverallOutcomeCounts,
  computeMedian,
  type LeaderboardOptions,
  type CohortSeriesOptions,
} from "./aggregations";
export {
  generateWeeklyInsightNote,
  type WeeklyInsightNoteInput,
} from "./weekly-note";
export {
  VERDICT_META,
  normalizeTickerSymbol,
  classifyTrenchTokens,
  buildCopycatSwarms,
  buildLaunchpadTrenchRows,
  buildTrenchDaySummary,
  buildTrenchSample,
  formatTrenchSampleLabel,
  detectDataQualityWarnings,
  getTooNewToCallReasons,
  getHeadlineSurvivorBlockers,
  selectTopSurvivor,
  HEADLINE_SURVIVOR_RULES,
  ALL_TRENCHES_SCOPE_LABEL,
  SAMPLE_SELECTION_NOTE,
  type DataQualityWarning,
  type TrenchSample,
  type TrenchVerdict,
  type CopycatClusterInfo,
  type TrenchToken,
  type CopycatSwarm,
  type TrenchHourlyBucket,
  type LaunchpadTrenchRow,
  type TrenchDaySummary,
} from "./trench";
