"use client";

import Link from "next/link";
import { ArrowDown, ArrowUp, ArrowUpDown, ExternalLink } from "lucide-react";
import { useMemo, useState } from "react";
import {
  OUTCOME_CLASS_META,
  type LaunchpadLeaderboardRow,
  type LaunchpadVenueType,
  type OutcomeClass,
} from "@/lib/contracts";
import { BarricadeBar } from "./BarricadeBar";
import {
  formatCount,
  formatDays,
  formatPct,
  formatScore,
  formatUsd,
  getSectorCode,
  getSectorStatusStamp,
  type SectorStatusStamp,
} from "./Formatters";

type VenueFilter = "all" | LaunchpadVenueType;
type SortKey =
  | "sector"
  | "totalTokens"
  | "survival1d"
  | "survival7d"
  | "survival30d"
  | "medianScore"
  | "milestone100k"
  | "medianDaysToDeath"
  | "medianReserveUsd";

interface LeaderboardTableProps {
  rows: LaunchpadLeaderboardRow[];
}

const OUTCOME_ORDER: OutcomeClass[] = [
  "thriving",
  "surviving",
  "zombie",
  "dead",
];

const STAMP_CLASSES: Record<SectorStatusStamp["tone"], string> = {
  thriving:
    "border-status-thriving/80 bg-status-thriving/15 text-status-thriving",
  surviving:
    "border-status-surviving/80 bg-status-surviving/15 text-status-surviving",
  zombie: "border-status-zombie/80 bg-status-zombie/15 text-status-zombie",
  dead: "border-status-dead/85 bg-status-dead/15 text-status-dead",
  muted: "border-border-strong bg-bg-recessed text-text-muted",
};

function getSortValue(
  row: LaunchpadLeaderboardRow,
  key: SortKey,
  sectorOrderIndex: number,
): number {
  switch (key) {
    case "sector":
      return sectorOrderIndex;
    case "totalTokens":
      return row.totalTokens;
    case "survival1d":
      return row.survival1d.ratePct ?? -1;
    case "survival7d":
      return row.survival7d.ratePct ?? -1;
    case "survival30d":
      return row.survival30d.ratePct ?? -1;
    case "medianScore":
      return row.medianScore ?? -1;
    case "milestone100k":
      return row.milestoneShare100kPct ?? -1;
    case "medianDaysToDeath":
      return row.medianDaysToDeath ?? -1;
    case "medianReserveUsd":
      return row.medianReserveUsd ?? -1;
  }
}

function SortHeader({
  label,
  column,
  sortKey,
  sortDir,
  onSort,
  align = "right",
}: {
  label: string;
  column: SortKey;
  sortKey: SortKey;
  sortDir: "asc" | "desc";
  onSort: (column: SortKey) => void;
  align?: "left" | "right";
}) {
  const active = sortKey === column;
  return (
    <button
      type="button"
      onClick={() => onSort(column)}
      className={`inline-flex items-center gap-1 font-numeric text-[11px] uppercase tracking-wider transition-colors hover:text-text-primary ${
        align === "right" ? "justify-end" : "justify-start"
      } ${active ? "text-accent-amber" : "text-text-muted"}`}
    >
      <span>{label}</span>
      {active ? (
        sortDir === "desc" ? (
          <ArrowDown className="h-3 w-3" aria-hidden="true" />
        ) : (
          <ArrowUp className="h-3 w-3" aria-hidden="true" />
        )
      ) : (
        <ArrowUpDown className="h-3 w-3 opacity-50" aria-hidden="true" />
      )}
    </button>
  );
}

export function LeaderboardTable({ rows }: LeaderboardTableProps) {
  const [venueFilter, setVenueFilter] = useState<VenueFilter>("all");
  const [sortKey, setSortKey] = useState<SortKey>("totalTokens");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const sectorIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    rows.forEach((row, index) => {
      map.set(row.launchpadSlug, index);
    });
    return map;
  }, [rows]);

  const venueCounts = useMemo(() => {
    let bonding = 0;
    let graduated = 0;
    for (const r of rows) {
      if (r.venueType === "bonding_curve") bonding += 1;
      else graduated += 1;
    }
    return { all: rows.length, bonding, graduated };
  }, [rows]);

  const filteredAndSorted = useMemo(() => {
    const filtered = rows.filter((r) =>
      venueFilter === "all" ? true : r.venueType === venueFilter,
    );
    return [...filtered].sort((a, b) => {
      const aIdx = sectorIndexMap.get(a.launchpadSlug) ?? 0;
      const bIdx = sectorIndexMap.get(b.launchpadSlug) ?? 0;
      const av = getSortValue(a, sortKey, aIdx);
      const bv = getSortValue(b, sortKey, bIdx);
      if (av === bv) {
        return b.totalTokens - a.totalTokens;
      }
      return sortDir === "desc" ? bv - av : av - bv;
    });
  }, [rows, venueFilter, sortKey, sortDir, sectorIndexMap]);

  function toggleSort(nextKey: SortKey) {
    if (sortKey === nextKey) {
      setSortDir((prev) => (prev === "desc" ? "asc" : "desc"));
    } else {
      setSortKey(nextKey);
      setSortDir(nextKey === "sector" ? "asc" : "desc");
    }
  }

  return (
    <div className="border border-border-strong bg-bg-surface">
      <div className="flex flex-col gap-3 border-b border-border-strong bg-bg-elevated px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Filter by launchpad venue type"
        >
          {(
            [
              { id: "all", label: `All (${venueCounts.all})` },
              {
                id: "bonding_curve",
                label: `Bonding Curves (${venueCounts.bonding})`,
              },
              {
                id: "graduated_amm",
                label: `Graduated AMM (${venueCounts.graduated})`,
              },
            ] as const
          ).map((tab) => {
            const isActive = venueFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setVenueFilter(tab.id)}
                className={`border px-2.5 py-1 font-display text-xs font-semibold uppercase tracking-[0.08em] transition-colors ${
                  isActive
                    ? "border-accent-amber bg-accent-amber text-bg-canvas"
                    : "border-border-strong bg-bg-recessed text-text-secondary hover:border-accent-amber/60 hover:text-text-primary"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-numeric text-[11px] uppercase tracking-wider text-text-secondary">
          {OUTCOME_ORDER.map((outcome) => (
            <span key={outcome} className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-2 w-2"
                style={{ backgroundColor: OUTCOME_CLASS_META[outcome].colorHex }}
                aria-hidden="true"
              />
              <span>{OUTCOME_CLASS_META[outcome].label}</span>
            </span>
          ))}
        </div>
      </div>

      {filteredAndSorted.length === 0 ? (
        <div className="px-5 py-10 text-center text-sm text-text-secondary">
          No launchpad sectors match this venue filter.
        </div>
      ) : (
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left">
            <thead>
              <tr className="border-b border-border-strong bg-bg-recessed">
                <th className="px-2 py-2.5 text-left sm:pl-3">
                  <SortHeader
                    label="Sector"
                    column="sector"
                    sortKey={sortKey}
                    sortDir={sortDir}
                    onSort={toggleSort}
                    align="left"
                  />
                </th>
                <th className="px-2 py-2.5 font-numeric text-[10px] uppercase tracking-wider text-text-muted">
                  Launchpad
                </th>
                <th className="px-1.5 py-2.5 text-right">
                  <SortHeader
                    label="Tokens"
                    column="totalTokens"
                    sortKey={sortKey}
                    sortDir={sortDir}
                    onSort={toggleSort}
                  />
                </th>
                <th className="px-1.5 py-2.5 text-right">
                  <SortHeader
                    label="1d"
                    column="survival1d"
                    sortKey={sortKey}
                    sortDir={sortDir}
                    onSort={toggleSort}
                  />
                </th>
                <th className="px-1.5 py-2.5 text-right">
                  <SortHeader
                    label="7d"
                    column="survival7d"
                    sortKey={sortKey}
                    sortDir={sortDir}
                    onSort={toggleSort}
                  />
                </th>
                <th className="px-1.5 py-2.5 text-right">
                  <SortHeader
                    label="30d"
                    column="survival30d"
                    sortKey={sortKey}
                    sortDir={sortDir}
                    onSort={toggleSort}
                  />
                </th>
                <th className="px-1.5 py-2.5 text-right">
                  <SortHeader
                    label="Score"
                    column="medianScore"
                    sortKey={sortKey}
                    sortDir={sortDir}
                    onSort={toggleSort}
                  />
                </th>
                <th className="px-2 py-2.5 font-numeric text-[10px] uppercase tracking-wider text-text-muted">
                  Barricade
                </th>
                <th className="px-1.5 py-2.5 text-right">
                  <SortHeader
                    label="$100k+"
                    column="milestone100k"
                    sortKey={sortKey}
                    sortDir={sortDir}
                    onSort={toggleSort}
                  />
                </th>
                <th className="px-1.5 py-2.5 text-right">
                  <SortHeader
                    label="Death"
                    column="medianDaysToDeath"
                    sortKey={sortKey}
                    sortDir={sortDir}
                    onSort={toggleSort}
                  />
                </th>
                <th className="px-2 py-2.5 text-right sm:pr-3 font-numeric text-[10px] uppercase tracking-wider text-text-muted">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-hairline">
              {filteredAndSorted.map((row) => {
                const sectorIndex = sectorIndexMap.get(row.launchpadSlug) ?? 0;
                const sectorCode = getSectorCode(sectorIndex);
                const statusStamp = getSectorStatusStamp(row);
                const aliveCount =
                  row.outcomeCounts.thriving + row.outcomeCounts.surviving;
                const scoreColorClass =
                  row.medianOutcomeClass === "thriving"
                    ? "text-status-thriving"
                    : row.medianOutcomeClass === "surviving"
                      ? "text-status-surviving"
                      : row.medianOutcomeClass === "zombie"
                        ? "text-status-zombie"
                        : row.medianOutcomeClass === "dead"
                          ? "text-status-dead"
                          : "text-text-muted";

                return (
                  <tr
                    key={row.launchpadSlug}
                    className="transition-colors hover:bg-bg-elevated/60"
                  >
                    <td className="px-2 py-2.5 sm:pl-3">
                      <span className="inline-block whitespace-nowrap border border-border-strong bg-bg-recessed px-1.5 py-0.5 font-numeric text-[10px] font-semibold text-accent-amber">
                        {sectorCode}
                      </span>
                    </td>

                    <td className="px-2 py-2.5">
                      <Link
                        href={`/launchpad/${row.launchpadSlug}`}
                        className="group inline-flex items-center gap-2"
                      >
                        <span
                          className="h-2.5 w-2.5 shrink-0"
                          style={{ backgroundColor: row.accentColor }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 text-sm font-medium text-text-primary transition-colors group-hover:text-accent-amber">
                            <span className="leading-tight">{row.shortName}</span>
                            <ExternalLink
                              className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-90"
                              aria-hidden="true"
                            />
                          </div>
                          <div className="font-numeric text-[10px] uppercase tracking-wide text-text-muted">
                            {row.venueType === "graduated_amm"
                              ? "Grad AMM"
                              : "Curve"}
                            {row.medianReserveUsd !== null
                              ? ` · ${formatUsd(row.medianReserveUsd)}`
                              : ""}
                          </div>
                        </div>
                      </Link>
                    </td>

                    <td className="px-1.5 py-2.5 text-right font-numeric text-xs font-semibold text-text-primary">
                      {formatCount(row.totalTokens)}
                    </td>

                    <SurvivalCell stat={row.survival1d} horizon="1d" />
                    <SurvivalCell stat={row.survival7d} horizon="7d" />
                    <SurvivalCell stat={row.survival30d} horizon="30d" />

                    <td className="px-1.5 py-2.5 text-right font-numeric whitespace-nowrap">
                      <span className={`text-xs font-semibold ${scoreColorClass}`}>
                        {formatScore(row.medianScore)}
                      </span>
                      {row.medianScore !== null ? (
                        <span className="text-[10px] text-text-muted">/100</span>
                      ) : null}
                    </td>

                    <td className="px-2 py-2.5">
                      <div className="w-24 space-y-1">
                        <BarricadeBar counts={row.outcomeCounts} size="sm" />
                        <div className="flex justify-between font-numeric text-[9.5px] text-text-muted">
                          <span>{formatCount(aliveCount)} ok</span>
                          <span>{formatCount(row.outcomeCounts.dead)} dead</span>
                        </div>
                      </div>
                    </td>

                    <td className="px-1.5 py-2.5 text-right font-numeric text-xs text-text-secondary whitespace-nowrap">
                      <div className="font-medium text-text-primary">
                        {formatPct(row.milestoneShare100kPct)}
                      </div>
                      <div className="text-[10px] text-text-muted">
                        1M: {formatPct(row.milestoneShare1mPct)}
                      </div>
                    </td>

                    <td
                      className="px-1.5 py-2.5 text-right font-numeric text-xs text-text-secondary whitespace-nowrap"
                      title={
                        row.medianDaysToDeath === null
                          ? "No dead tokens with OHLCV death-age estimate yet"
                          : "Median days from launch to last active candle for dead tokens"
                      }
                    >
                      {formatDays(row.medianDaysToDeath)}
                    </td>

                    <td className="px-2 py-2.5 text-right sm:pr-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center border px-1.5 py-0.5 font-display text-[11px] font-bold uppercase tracking-[0.08em] ${STAMP_CLASSES[statusStamp.tone]}`}
                      >
                        {statusStamp.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function SurvivalCell({
  stat,
  horizon,
}: {
  stat: LaunchpadLeaderboardRow["survival1d"];
  horizon: string;
}) {
  const isUnavailable = stat.ratePct === null;
  return (
    <td
      className="px-1.5 py-2.5 text-right font-numeric whitespace-nowrap"
      title={
        isUnavailable
          ? `Sample too young: 0 tokens reached ${horizon} age threshold`
          : `${stat.survivedCount} of ${stat.eligibleCount} eligible tokens alive at ${horizon}`
      }
    >
      <div
        className={`text-xs font-semibold ${
          isUnavailable
            ? "text-text-muted"
            : (stat.ratePct ?? 0) >= 50
              ? "text-status-thriving"
              : (stat.ratePct ?? 0) >= 25
                ? "text-status-surviving"
                : "text-status-zombie"
        }`}
      >
        {formatPct(stat.ratePct)}
      </div>
      <div className="text-[10px] text-text-muted">
        n={formatCount(stat.eligibleCount)}
      </div>
    </td>
  );
}
