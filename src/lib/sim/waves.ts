import { LAUNCHPAD_BY_SLUG, type LaunchpadSlug } from "../contracts";
import { buildTrenchDaySummary, type TrenchToken } from "../scoring/trench";
import type { SimSectorId, SimSectorSummary } from "./contracts";

export function formatClockMinute(minute: number): string {
  const clamped = Math.max(0, Math.min(1440, Math.floor(minute)));
  const hh = Math.floor(clamped / 60);
  const mm = clamped % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

export function filterSectorTokens(
  allTokens: readonly TrenchToken[],
  sectorId: SimSectorId,
): TrenchToken[] {
  if (sectorId === "all") return [...allTokens];
  return allTokens.filter((t) => t.launchpadSlug === sectorId);
}

export function getSectorLabel(sectorId: SimSectorId): string {
  if (sectorId === "all") return "All Solana Trenches";
  return LAUNCHPAD_BY_SLUG[sectorId as LaunchpadSlug]?.name ?? sectorId;
}

export function buildSectorSummaries(
  allTokens: readonly TrenchToken[],
): SimSectorSummary[] {
  const makeSummary = (
    id: SimSectorId,
    label: string,
    shortLabel: string,
    tokens: readonly TrenchToken[],
  ): SimSectorSummary => {
    const s = buildTrenchDaySummary(tokens, { scopeLabel: label });
    return {
      id,
      label,
      shortLabel,
      totalTokens: s.totalTokens,
      survivorsCount: s.counts.survivor,
      rugsCount: s.counts.rug,
      copycatsCount: s.counts.copycat,
      deadCount: s.counts.dead,
      zombiesCount: s.counts.zombie,
      survivalRatePct: s.survivalRatePct,
    };
  };

  const summaries: SimSectorSummary[] = [
    makeSummary("all", "All Solana Trenches", "All Trenches", allTokens),
  ];

  const bySlug = new Map<LaunchpadSlug, TrenchToken[]>();
  for (const t of allTokens) {
    const arr = bySlug.get(t.launchpadSlug);
    if (arr) arr.push(t);
    else bySlug.set(t.launchpadSlug, [t]);
  }

  const sectorEntries = [...bySlug.entries()].sort(
    (a, b) => b[1].length - a[1].length,
  );
  for (const [slug, group] of sectorEntries) {
    const lp = LAUNCHPAD_BY_SLUG[slug];
    summaries.push(
      makeSummary(slug, lp?.name ?? slug, lp?.shortName ?? slug, group),
    );
  }

  return summaries;
}
