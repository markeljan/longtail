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
import {
  formatCount,
  formatDays,
  formatPct,
  formatUsd,
} from "./Formatters";
import { OutcomeBadge } from "./OutcomeBadge";

type VenueFilter = "all" | LaunchpadVenueType;
type SortKey =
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

function getSortValue(row: LaunchpadLeaderboardRow, key: SortKey): number {
  switch (key) {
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
      className={`inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-wider transition-colors hover:text-text-primary ${
        align === "right" ? "justify-end" : "justify-start"
      } ${active ? "text-status-surviving" : "text-text-muted"}`}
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

  const filteredAndSorted = useMemo(() => {
    const filtered = rows.filter((r) =>
      venueFilter === "all" ? true : r.venueType === venueFilter,
    );
    return [...filtered].sort((a, b) => {
      const av = getSortValue(a, sortKey);
      const bv = getSortValue(b, sortKey);
      if (av === bv) {
        return b.totalTokens - a.totalTokens;
      }
      return sortDir === "desc" ? bv - av : av - bv;
    });
  }, [rows, venueFilter, sortKey, sortDir]);

  function toggleSort(nextKey: SortKey) {
    if (sortKey === nextKey) {
      setSortDir((prev) => (prev === "desc" ? "asc" : "desc"));
    } else {
      setSortKey(nextKey);
      setSortDir("desc");
    }
  }

  return (
    <div className="rounded-xl border border-border-hairline bg-bg-surface">
      <div className="flex flex-col gap-3 border-b border-border-hairline px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by launchpad venue type">
          {(
            [
              { id: "all", label: "All Venues" },
              { id: "bonding_curve", label: "Bonding Curves" },
              { id: "graduated_amm", label: "Graduated AMM" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setVenueFilter(tab.id)}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                venueFilter === tab.id
                  ? "border-status-surviving/50 bg-status-surviving/15 text-text-primary"
                  : "border-border-hairline bg-bg-elevated/60 text-text-secondary hover:border-border-strong hover:text-text-primary"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-text-muted">
          {OUTCOME_ORDER.map((outcome) => (
            <span key={outcome} className="inline-flex items-center gap-1.5">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: OUTCOME_CLASS_META[outcome].colorHex }}
              />
              <span>{OUTCOME_CLASS_META[outcome].label}</span>
            </span>
          ))}
        </div>
      </div>

      {filteredAndSorted.length === 0 ? (
        <div className="px-5 py-10 text-center text-sm text-text-secondary">
          No launchpad rows match this venue filter yet.
        </div>
      ) : (
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[960px] border-collapse text-left">
            <thead>
              <tr className="border-b border-border-hairline bg-bg-elevated/40">
                <th className="px-4 py-3 font-mono text-[11px] uppercase tracking-wider text-text-muted sm:px-5">
                  Launchpad
                </th>
                <th className="px-3 py-3 text-right">
                  <SortHeader label="Tracked" column="totalTokens" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
                </th>
                <th className="px-3 py-3 text-right">
                  <SortHeader label="1d Surv" column="survival1d" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
                </th>
                <th className="px-3 py-3 text-right">
                  <SortHeader label="7d Surv" column="survival7d" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
                </th>
                <th className="px-3 py-3 text-right">
                  <SortHeader label="30d Surv" column="survival30d" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
                </th>
                <th className="px-3 py-3 text-right">
                  <SortHeader label="Med Score" column="medianScore" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
                </th>
                <th className="px-3 py-3 font-mono text-[11px] uppercase tracking-wider text-text-muted">
                  Outcome Split
                </th>
                <th className="px-3 py-3 text-right">
                  <SortHeader label="$100k+ / $1M+" column="milestone100k" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
                </th>
                <th className="px-3 py-3 text-right">
                  <SortHeader label="Med Death" column="medianDaysToDeath" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
                </th>
                <th className="px-4 py-3 text-right sm:px-5">
                  <SortHeader label="Med Liq" column="medianReserveUsd" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-hairline">
              {filteredAndSorted.map((row) => {
                const totalForBar =
                  row.outcomeCounts.thriving +
                  row.outcomeCounts.surviving +
                  row.outcomeCounts.zombie +
                  row.outcomeCounts.dead;
                return (
                  <tr
                    key={row.launchpadSlug}
                    className="transition-colors hover:bg-bg-elevated/35"
                  >
                    <td className="px-4 py-3.5 sm:px-5">
                      <Link
                        href={`/launchpad/${row.launchpadSlug}`}
                        className="group inline-flex items-center gap-2.5"
                      >
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: row.accentColor }}
                          aria-hidden="true"
                        />
                        <div>
                          <div className="flex items-center gap-1.5 font-medium text-text-primary group-hover:text-status-surviving">
                            <span>{row.launchpadName}</span>
                            <ExternalLink
                              className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-80"
                              aria-hidden="true"
                            />
                          </div>
                          <div className="font-mono text-[10px] uppercase tracking-wider text-text-muted">
                            {row.venueType === "graduated_amm"
                              ? "Graduated AMM"
                              : "Bonding Curve"}
                            {row.graduationRatePct !== null
                              ? ` • Grad ${formatPct(row.graduationRatePct)}`
                              : ""}
                          </div>
                        </div>
                      </Link>
                    </td>

                    <td className="font-numeric px-3 py-3.5 text-right text-sm font-medium text-text-primary">
                      {formatCount(row.totalTokens)}
                    </td>

                    <SurvivalCell stat={row.survival1d} horizon="1d" />
                    <SurvivalCell stat={row.survival7d} horizon="7d" />
                    <SurvivalCell stat={row.survival30d} horizon="30d" />

                    <td className="px-3 py-3.5 text-right">
                      <div className="inline-flex justify-end">
                        <OutcomeBadge
                          outcome={row.medianOutcomeClass}
                          score={row.medianScore}
                        />
                      </div>
                    </td>

                    <td className="px-3 py-3.5">
                      <div className="w-36 space-y-1">
                        <div
                          className="flex h-2 w-full overflow-hidden rounded-full bg-bg-elevated"
                          title={`Thriving: ${row.outcomeCounts.thriving}, Surviving: ${row.outcomeCounts.surviving}, Zombie: ${row.outcomeCounts.zombie}, Dead: ${row.outcomeCounts.dead}`}
                        >
                          {totalForBar > 0 ? (
                            OUTCOME_ORDER.map((key) => {
                              const pct =
                                (row.outcomeCounts[key] / totalForBar) * 100;
                              if (pct <= 0) return null;
                              return (
                                <div
                                  key={key}
                                  style={{
                                    width: `${pct}%`,
                                    backgroundColor:
                                      OUTCOME_CLASS_META[key].colorHex,
                                  }}
                                />
                              );
                            })
                          ) : (
                            <div className="w-full bg-border-hairline" />
                          )}
                        </div>
                        <div className="font-numeric flex justify-between text-[10px] text-text-muted">
                          <span>
                            {row.outcomeCounts.thriving +
                              row.outcomeCounts.surviving}{" "}
                            alive
                          </span>
                          <span>{row.outcomeCounts.dead} dead</span>
                        </div>
                      </div>
                    </td>

                    <td className="font-numeric px-3 py-3.5 text-right text-xs text-text-secondary">
                      <div>{formatPct(row.milestoneShare100kPct)}</div>
                      <div className="text-[10px] text-text-muted">
                        1M+: {formatPct(row.milestoneShare1mPct)}
                      </div>
                    </td>

                    <td
                      className="font-numeric px-3 py-3.5 text-right text-xs text-text-secondary"
                      title={
                        row.medianDaysToDeath === null
                          ? "No dead tokens with OHLCV death-age estimate yet"
                          : "Median days from launch to last active candle for dead tokens"
                      }
                    >
                      {formatDays(row.medianDaysToDeath)}
                    </td>

                    <td className="font-numeric px-4 py-3.5 text-right text-xs font-medium text-text-primary sm:px-5">
                      <div>{formatUsd(row.medianReserveUsd)}</div>
                      <div className="text-[10px] font-normal text-text-muted">
                        Vol {formatUsd(row.medianVolume24hUsd)}
                      </div>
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
      className="font-numeric px-3 py-3.5 text-right"
      title={
        isUnavailable
          ? `Sample too young: 0 tokens reached ${horizon} age threshold`
          : `${stat.survivedCount} of ${stat.eligibleCount} eligible tokens alive at ${horizon}`
      }
    >
      <div
        className={`text-sm font-medium ${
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
