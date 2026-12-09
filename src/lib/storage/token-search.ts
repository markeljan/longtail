import type { TokenDirectoryEntry, TokenWithOutcome } from "../contracts";
import { classifyTrenchTokens } from "../scoring/trench";

export const TOKEN_SEARCH_SELECT = `
  SELECT t.*, o.cohort_day, o.cohort_week, o.age_days,
    o.outcome_class, o.score, o.components_json, o.reweighted,
    o.peak_price_usd, o.launch_price_usd, o.ath_drawdown_pct,
    o.return_since_launch_pct, o.peak_valuation_usd, o.survived_1d,
    o.survived_7d, o.survived_30d, o.estimated_days_to_death,
    o.hit_mcap_100k, o.hit_mcap_1m, o.hit_mcap_10m, o.scored_at
  FROM tokens t
  INNER JOIN scored_outcomes o ON o.token_address = t.token_address
`;

export function toTokenSearchResults(tokens: TokenWithOutcome[]): TokenDirectoryEntry[] {
  return classifyTrenchTokens(tokens).map((token) => ({
    tokenAddress: token.tokenAddress,
    symbol: token.symbol,
    name: token.name,
    launchpadSlug: token.launchpadSlug,
    outcomeClass: token.outcomeClass,
    verdict: token.verdict,
    score: token.score,
    reserveUsd: token.reserveUsd,
  }));
}
