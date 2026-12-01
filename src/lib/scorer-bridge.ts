import type {
  OhlcvCandle,
  ScoredTokenOutcome,
  TokenPoolRecord,
} from "./contracts";
import { scoreTokenOutcome } from "./scoring";

export type ScoreTokenFn = (
  record: TokenPoolRecord,
  ohlcvDaily: readonly OhlcvCandle[],
  asOfIso?: string,
) => ScoredTokenOutcome;

export const scoreTokenWithBridge: ScoreTokenFn = scoreTokenOutcome;
