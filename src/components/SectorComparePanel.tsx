"use client";

import Link from "next/link";
import { ArrowLeftRight, ExternalLink, Swords } from "lucide-react";
import { useMemo, useState } from "react";
import type { LaunchpadLeaderboardRow } from "@/lib/contracts";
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

interface SectorComparePanelProps {
  rows: LaunchpadLeaderboardRow[];
}

const STAMP_CLASSES: Record<SectorStatusStamp["tone"], string> = {
  thriving:
    "border-status-thriving/80 bg-status-thriving/15 text-status-thriving",
  surviving:
    "border-status-surviving/80 bg-status-surviving/15 text-status-surviving",
  zombie: "border-status-zombie/80 bg-status-zombie/15 text-status-zombie",
  dead: "border-status-dead/85 bg-status-dead/15 text-status-dead",
  muted: "border-border-strong bg-bg-recessed text-text-muted",
};

function resolveDefaultSlugs(rows: LaunchpadLeaderboardRow[]): [string, string] {
  if (rows.length === 0) return ["", ""];
  if (rows.length === 1) return [rows[0].launchpadSlug, rows[0].launchpadSlug];
  const hasPumpSwap = rows.some((r) => r.launchpadSlug === "pumpswap");
  const hasPumpFun = rows.some((r) => r.launchpadSlug === "pump-fun");
  if (hasPumpSwap && hasPumpFun) {
    return ["pumpswap", "pump-fun"];
  }
  return [rows[0].launchpadSlug, rows[1].launchpadSlug];
}

function formatSignedDelta(
  left: number | null | undefined,
  right: number | null | undefined,
  unit: "pp" | "pts" | "d" | "count" | "usd",
): { text: string; winner: "left" | "right" | "tie" | "none" } {
  if (
    left === null ||
    left === undefined ||
    right === null ||
    right === undefined ||
    !Number.isFinite(left) ||
    !Number.isFinite(right)
  ) {
    return { text: "—", winner: "none" };
  }
  const diff = left - right;
  if (Math.abs(diff) < 0.05 && unit !== "usd") {
    return { text: "0.0", winner: "tie" };
  }
  const winner: "left" | "right" | "tie" =
    diff > 0 ? "left" : diff < 0 ? "right" : "tie";
  const sign = diff > 0 ? "+" : "-";
  const abs = Math.abs(diff);

  if (unit === "pp") return { text: `${sign}${abs.toFixed(1)}pp`, winner };
  if (unit === "pts") return { text: `${sign}${abs.toFixed(1)}`, winner };
  if (unit === "d") return { text: `${sign}${abs.toFixed(1)}d`, winner };
  if (unit === "count") {
    return { text: `${sign}${formatCount(Math.round(abs))}`, winner };
  }
  return { text: `${sign}${formatUsd(abs)}`, winner };
}

export function SectorComparePanel({ rows }: SectorComparePanelProps) {
  const [defaultLeft, defaultRight] = useMemo(
    () => resolveDefaultSlugs(rows),
    [rows],
  );
  const [leftSlug, setLeftSlug] = useState<string>(defaultLeft);
  const [rightSlug, setRightSlug] = useState<string>(defaultRight);

  const sectorCodeBySlug = useMemo(() => {
    const map = new Map<string, string>();
    rows.forEach((row, idx) => {
      map.set(row.launchpadSlug, getSectorCode(idx));
    });
    return map;
  }, [rows]);

  const leftRow =
    rows.find((r) => r.launchpadSlug === leftSlug) ?? rows[0] ?? null;
  const rightRow =
    rows.find((r) => r.launchpadSlug === rightSlug) ??
    rows[1] ??
    rows[0] ??
    null;

  function swapSectors() {
    if (!leftRow || !rightRow) return;
    setLeftSlug(rightRow.launchpadSlug);
    setRightSlug(leftRow.launchpadSlug);
  }

  if (rows.length < 2 || !leftRow || !rightRow) {
    return (
      <section
        id="compare"
        className="border border-border-strong bg-bg-surface"
      >
        <div className="flex items-center justify-between border-b border-border-strong bg-bg-elevated px-4 py-3 sm:px-5">
          <h2 className="font-display text-lg font-bold uppercase tracking-[0.06em] text-text-primary">
            Head-to-Head Sector Compare
          </h2>
          <span className="font-numeric text-xs text-text-muted">
            {rows.length} active sectors
          </span>
        </div>
        <div className="px-5 py-8 text-sm text-text-secondary">
          Sync at least two active Solana launchpad sectors with{" "}
          <code className="font-numeric text-accent-amber">bun run sync</code>{" "}
          to compare survival rates and barricade integrity side-by-side.
        </div>
      </section>
    );
  }

  const leftStamp = getSectorStatusStamp(leftRow);
  const rightStamp = getSectorStatusStamp(rightRow);
  const leftCode = sectorCodeBySlug.get(leftRow.launchpadSlug) ?? "SEC-01";
  const rightCode = sectorCodeBySlug.get(rightRow.launchpadSlug) ?? "SEC-02";

  const metrics: Array<{
    label: string;
    leftVal: string;
    leftSub?: string;
    rightVal: string;
    rightSub?: string;
    delta: { text: string; winner: "left" | "right" | "tie" | "none" };
  }> = [
    {
      label: "Tracked Tokens",
      leftVal: formatCount(leftRow.totalTokens),
      rightVal: formatCount(rightRow.totalTokens),
      delta: formatSignedDelta(
        leftRow.totalTokens,
        rightRow.totalTokens,
        "count",
      ),
    },
    {
      label: "1d Survival Rate",
      leftVal: formatPct(leftRow.survival1d.ratePct),
      leftSub: `n=${formatCount(leftRow.survival1d.eligibleCount)}`,
      rightVal: formatPct(rightRow.survival1d.ratePct),
      rightSub: `n=${formatCount(rightRow.survival1d.eligibleCount)}`,
      delta: formatSignedDelta(
        leftRow.survival1d.ratePct,
        rightRow.survival1d.ratePct,
        "pp",
      ),
    },
    {
      label: "7d Survival Rate",
      leftVal: formatPct(leftRow.survival7d.ratePct),
      leftSub: `n=${formatCount(leftRow.survival7d.eligibleCount)}`,
      rightVal: formatPct(rightRow.survival7d.ratePct),
      rightSub: `n=${formatCount(rightRow.survival7d.eligibleCount)}`,
      delta: formatSignedDelta(
        leftRow.survival7d.ratePct,
        rightRow.survival7d.ratePct,
        "pp",
      ),
    },
    {
      label: "30d Survival Rate",
      leftVal: formatPct(leftRow.survival30d.ratePct),
      leftSub: `n=${formatCount(leftRow.survival30d.eligibleCount)}`,
      rightVal: formatPct(rightRow.survival30d.ratePct),
      rightSub: `n=${formatCount(rightRow.survival30d.eligibleCount)}`,
      delta: formatSignedDelta(
        leftRow.survival30d.ratePct,
        rightRow.survival30d.ratePct,
        "pp",
      ),
    },
    {
      label: "Median Composite Score",
      leftVal:
        leftRow.medianScore !== null
          ? `${formatScore(leftRow.medianScore)} / 100`
          : "—",
      rightVal:
        rightRow.medianScore !== null
          ? `${formatScore(rightRow.medianScore)} / 100`
          : "—",
      delta: formatSignedDelta(
        leftRow.medianScore,
        rightRow.medianScore,
        "pts",
      ),
    },
    {
      label: "Median Pool Liquidity",
      leftVal: formatUsd(leftRow.medianReserveUsd),
      rightVal: formatUsd(rightRow.medianReserveUsd),
      delta: formatSignedDelta(
        leftRow.medianReserveUsd,
        rightRow.medianReserveUsd,
        "usd",
      ),
    },
    {
      label: "Median 24h Volume",
      leftVal: formatUsd(leftRow.medianVolume24hUsd),
      rightVal: formatUsd(rightRow.medianVolume24hUsd),
      delta: formatSignedDelta(
        leftRow.medianVolume24hUsd,
        rightRow.medianVolume24hUsd,
        "usd",
      ),
    },
    {
      label: "$100k+ / $1M+ Milestones",
      leftVal: formatPct(leftRow.milestoneShare100kPct),
      leftSub: `$1M+: ${formatPct(leftRow.milestoneShare1mPct)}`,
      rightVal: formatPct(rightRow.milestoneShare100kPct),
      rightSub: `$1M+: ${formatPct(rightRow.milestoneShare1mPct)}`,
      delta: formatSignedDelta(
        leftRow.milestoneShare100kPct,
        rightRow.milestoneShare100kPct,
        "pp",
      ),
    },
    {
      label: "Median Days to Death",
      leftVal: formatDays(leftRow.medianDaysToDeath),
      rightVal: formatDays(rightRow.medianDaysToDeath),
      delta: formatSignedDelta(
        leftRow.medianDaysToDeath,
        rightRow.medianDaysToDeath,
        "d",
      ),
    },
  ];

  return (
    <section
      id="compare"
      className="border border-border-strong bg-bg-surface"
    >
      {/* Panel Header */}
      <div className="flex flex-col gap-3 border-b border-border-strong bg-bg-elevated px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div>
          <h2 className="flex items-center gap-2 font-display text-xl font-bold uppercase tracking-[0.05em] text-text-primary">
            <Swords className="h-4 w-4 text-accent-amber" aria-hidden="true" />
            <span>Head-to-Head Sector Compare</span>
          </h2>
          <p className="mt-0.5 text-xs text-text-secondary">
            Pick any two Solana launchpad sectors to compare survival horizons,
            liquidity depth, milestones, and barricade integrity side-by-side.
          </p>
        </div>

        {/* Sector Picker Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="compare-sector-left">
            Select first sector
          </label>
          <select
            id="compare-sector-left"
            value={leftRow.launchpadSlug}
            onChange={(e) => setLeftSlug(e.target.value)}
            className="min-w-0 max-w-full border border-border-strong bg-bg-recessed px-2.5 py-1.5 font-numeric text-xs text-text-primary focus:border-accent-amber focus:outline-none"
          >
            {rows.map((row, idx) => (
              <option key={row.launchpadSlug} value={row.launchpadSlug}>
                {getSectorCode(idx)} · {row.shortName} ({row.totalTokens})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={swapSectors}
            title="Swap compared sectors"
            aria-label="Swap compared sectors"
            className="inline-flex items-center justify-center border border-border-strong bg-bg-recessed p-1.5 text-accent-amber transition-colors hover:border-accent-amber hover:bg-accent-amber hover:text-bg-canvas"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <label className="sr-only" htmlFor="compare-sector-right">
            Select second sector
          </label>
          <select
            id="compare-sector-right"
            value={rightRow.launchpadSlug}
            onChange={(e) => setRightSlug(e.target.value)}
            className="min-w-0 max-w-full border border-border-strong bg-bg-recessed px-2.5 py-1.5 font-numeric text-xs text-text-primary focus:border-accent-amber focus:outline-none"
          >
            {rows.map((row, idx) => (
              <option key={row.launchpadSlug} value={row.launchpadSlug}>
                {getSectorCode(idx)} · {row.shortName} ({row.totalTokens})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Side-by-Side Sector Headers + Barricade Bars */}
      <div className="grid divide-y divide-border-hairline border-b border-border-strong md:grid-cols-[minmax(0,1fr)_84px_minmax(0,1fr)] md:divide-x md:divide-y-0">
        <SectorSummaryColumn
          row={leftRow}
          sectorCode={leftCode}
          stamp={leftStamp}
        />

        <div className="flex items-center justify-center bg-bg-recessed py-2 font-display text-sm font-bold uppercase tracking-[0.14em] text-accent-amber md:py-0">
          VS
        </div>

        <SectorSummaryColumn
          row={rightRow}
          sectorCode={rightCode}
          stamp={rightStamp}
        />
      </div>

      {/* Head-to-Head Metric Matrix */}
      <div className="w-full overflow-x-auto">
        <table className="w-full min-w-[600px] border-collapse">
          <thead>
            <tr className="border-b border-border-hairline bg-bg-recessed font-numeric text-[11px] uppercase tracking-wider text-text-muted">
              <th className="px-4 py-2 text-left sm:px-5">Metric</th>
              <th className="px-4 py-2 text-right text-text-primary">
                {leftCode} · {leftRow.shortName}
              </th>
              <th className="px-3 py-2 text-center">Delta (A−B)</th>
              <th className="px-4 py-2 text-right text-text-primary sm:px-5">
                {rightCode} · {rightRow.shortName}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-hairline">
            {metrics.map((m) => (
              <tr
                key={m.label}
                className="transition-colors hover:bg-bg-elevated/45"
              >
                <td className="px-4 py-2.5 text-xs font-medium text-text-secondary sm:px-5">
                  {m.label}
                </td>
                <td
                  className={`px-4 py-2.5 text-right font-numeric text-sm font-semibold ${
                    m.delta.winner === "left"
                      ? "text-status-thriving"
                      : "text-text-primary"
                  }`}
                >
                  <div>{m.leftVal}</div>
                  {m.leftSub ? (
                    <div className="text-[10px] font-normal text-text-muted">
                      {m.leftSub}
                    </div>
                  ) : null}
                </td>
                <td className="px-3 py-2.5 text-center font-numeric text-xs">
                  <span
                    className={`inline-block border px-2 py-0.5 ${
                      m.delta.winner === "left"
                        ? "border-status-thriving/40 bg-status-thriving/10 text-status-thriving"
                        : m.delta.winner === "right"
                          ? "border-accent-amber/45 bg-accent-amber-soft text-accent-amber"
                          : "border-border-hairline bg-bg-recessed text-text-muted"
                    }`}
                  >
                    {m.delta.text}
                  </span>
                </td>
                <td
                  className={`px-4 py-2.5 text-right font-numeric text-sm font-semibold sm:px-5 ${
                    m.delta.winner === "right"
                      ? "text-status-thriving"
                      : "text-text-primary"
                  }`}
                >
                  <div>{m.rightVal}</div>
                  {m.rightSub ? (
                    <div className="text-[10px] font-normal text-text-muted">
                      {m.rightSub}
                    </div>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function SectorSummaryColumn({
  row,
  sectorCode,
  stamp,
}: {
  row: LaunchpadLeaderboardRow;
  sectorCode: string;
  stamp: SectorStatusStamp;
}) {
  return (
    <div className="min-w-0 space-y-3 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="border border-border-strong bg-bg-recessed px-2 py-0.5 font-numeric text-[11px] font-semibold text-accent-amber">
              {sectorCode}
            </span>
            <Link
              href={`/launchpad/${row.launchpadSlug}`}
              className="group inline-flex items-center gap-1.5 font-display text-lg font-bold uppercase tracking-[0.04em] text-text-primary transition-colors hover:text-accent-amber"
            >
              <span>{row.launchpadName}</span>
              <ExternalLink
                className="h-3.5 w-3.5 text-text-muted transition-colors group-hover:text-accent-amber"
                aria-hidden="true"
              />
            </Link>
          </div>
          <div className="mt-1 font-numeric text-[11px] uppercase tracking-wider text-text-muted">
            {row.venueType === "graduated_amm"
              ? "Graduated AMM"
              : "Bonding Curve"}
            {" · "}
            {formatCount(row.totalTokens)} tokens
            {row.graduationRatePct !== null
              ? ` · Grad ${formatPct(row.graduationRatePct)}`
              : ""}
          </div>
        </div>

        <span
          className={`inline-flex items-center border px-2 py-0.5 font-display text-[11px] font-bold uppercase tracking-[0.09em] ${STAMP_CLASSES[stamp.tone]}`}
        >
          {stamp.label}
        </span>
      </div>

      <BarricadeBar counts={row.outcomeCounts} size="md" showLegend />
    </div>
  );
}
