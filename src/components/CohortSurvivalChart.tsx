"use client";

import Link from "next/link";
import { Share2 } from "lucide-react";
import { useMemo, useState } from "react";
import {
  OUTCOME_CLASS_META,
  type CohortPoint,
  type LaunchpadSlug,
  type OutcomeClass,
} from "@/lib/contracts";
import { CoinGeckoAttribution } from "./CoinGeckoAttribution";
import {
  formatCount,
  formatPct,
  formatScore,
  formatUsd,
} from "./Formatters";

interface CohortSurvivalChartProps {
  weeklyCohorts: CohortPoint[];
  dailyCohorts: CohortPoint[];
  launchpadFilterOptions?: Array<{ slug: LaunchpadSlug; label: string }>;
  lockedLaunchpadLabel?: string;
  launchpadName?: string;
  launchpadSlug?: LaunchpadSlug;
}

const OUTCOME_KEYS: OutcomeClass[] = [
  "thriving",
  "surviving",
  "zombie",
  "dead",
];

const OUTCOME_PALETTE: Record<OutcomeClass, string> = {
  thriving: "#4aba6a",
  surviving: "#4a90b8",
  zombie: "#d98a22",
  dead: "#e0483e",
};

function CohortMixStrip({ counts }: { counts: Record<OutcomeClass, number> }) {
  const total =
    counts.thriving + counts.surviving + counts.zombie + counts.dead;

  return (
    <div className="space-y-1.5">
      <div className="flex h-2.5 w-full overflow-hidden border border-border-hairline bg-bg-recessed">
        {total > 0
          ? OUTCOME_KEYS.map((key) => {
              const count = counts[key];
              if (count <= 0) return null;
              const pct = (count / total) * 100;
              return (
                <div
                  key={key}
                  style={{
                    width: `${pct}%`,
                    backgroundColor: OUTCOME_PALETTE[key],
                  }}
                  title={`${OUTCOME_CLASS_META[key].label}: ${count}`}
                />
              );
            })
          : null}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-numeric text-[10px] text-text-secondary">
        {OUTCOME_KEYS.map((key) => (
          <span key={key} className="inline-flex items-center gap-1">
            <span
              className="inline-block h-1.5 w-1.5"
              style={{ backgroundColor: OUTCOME_PALETTE[key] }}
              aria-hidden="true"
            />
            <span>
              {OUTCOME_CLASS_META[key].shortLabel} {counts[key]}
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

export function CohortSurvivalChart({
  weeklyCohorts,
  dailyCohorts,
  launchpadFilterOptions,
  lockedLaunchpadLabel,
  launchpadName,
}: CohortSurvivalChartProps) {
  const [granularity, setGranularity] = useState<"week" | "day">("week");
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [selectedMetric, setSelectedMetric] = useState<
    "outcomes" | "survival"
  >("outcomes");

  const resolvedSectorLabel = lockedLaunchpadLabel ?? launchpadName;

  const activeCohorts = useMemo(() => {
    const list = granularity === "week" ? weeklyCohorts : dailyCohorts;
    return [...list]
      .sort((a, b) => a.cohortKey.localeCompare(b.cohortKey))
      .slice(-16);
  }, [granularity, weeklyCohorts, dailyCohorts]);

  const activeIndex =
    selectedIndex !== null && selectedIndex < activeCohorts.length
      ? selectedIndex
      : activeCohorts.length > 0
        ? activeCohorts.length - 1
        : null;

  const inspectedCohort =
    activeIndex !== null ? (activeCohorts[activeIndex] ?? null) : null;

  const maxTokens = useMemo(() => {
    const m = Math.max(...activeCohorts.map((c) => c.tokenCount), 0);
    return m > 0 ? m : 1;
  }, [activeCohorts]);

  const width = 760;
  const height = 276;
  const padLeft = 46;
  const padRight = 18;
  const padTop = 20;
  const padBottom = 42;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const yTicks =
    selectedMetric === "outcomes"
      ? [0, 0.25, 0.5, 0.75, 1].map((t) => ({
          val: Math.round(t * maxTokens),
          y: padTop + plotH - t * plotH,
        }))
      : [0, 25, 50, 75, 100].map((pct) => ({
          val: pct,
          y: padTop + plotH - (pct / 100) * plotH,
        }));

  function buildSurvivalPolyline(
    extractor: (c: CohortPoint) => number | null,
  ): string {
    const pts: string[] = [];
    const slotW = activeCohorts.length > 0 ? plotW / activeCohorts.length : plotW;
    activeCohorts.forEach((cohort, i) => {
      const val = extractor(cohort);
      if (val === null || !Number.isFinite(val)) return;
      const x = padLeft + i * slotW + slotW / 2;
      const y =
        padTop + plotH - (Math.max(0, Math.min(100, val)) / 100) * plotH;
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    });
    return pts.join(" ");
  }

  return (
    <div className="border border-border-strong bg-bg-surface">
      {/* Header Bar */}
      <div className="flex flex-col gap-3 border-b border-border-strong bg-bg-elevated px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="font-display text-lg font-bold uppercase tracking-[0.05em] text-text-primary">
              Launch Cohort Survival Waves
            </h3>
            {resolvedSectorLabel ? (
              <span className="border border-accent-amber/70 bg-accent-amber-soft px-2 py-0.5 font-numeric text-[10px] font-semibold uppercase tracking-wider text-accent-amber">
                {resolvedSectorLabel}
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 text-xs text-text-secondary">
            Tokens grouped by UTC pool creation {granularity}. Hover or click a
            wave bar to inspect survival horizons and sample sizes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex border border-border-strong bg-bg-recessed p-0.5"
            role="group"
            aria-label="Chart metric mode"
          >
            <button
              type="button"
              onClick={() => setSelectedMetric("outcomes")}
              className={`px-2.5 py-1 font-display text-xs font-semibold uppercase tracking-[0.08em] transition-colors ${
                selectedMetric === "outcomes"
                  ? "bg-accent-amber text-bg-canvas"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              Outcome Mix
            </button>
            <button
              type="button"
              onClick={() => setSelectedMetric("survival")}
              className={`px-2.5 py-1 font-display text-xs font-semibold uppercase tracking-[0.08em] transition-colors ${
                selectedMetric === "survival"
                  ? "bg-accent-amber text-bg-canvas"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              1d / 7d / 30d Rates
            </button>
          </div>

          <div
            className="inline-flex border border-border-strong bg-bg-recessed p-0.5"
            role="group"
            aria-label="Cohort time granularity"
          >
            <button
              type="button"
              onClick={() => {
                setGranularity("week");
                setSelectedIndex(null);
              }}
              className={`px-2.5 py-1 font-display text-xs font-semibold uppercase tracking-[0.08em] transition-colors ${
                granularity === "week"
                  ? "bg-accent-amber text-bg-canvas"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              Weekly
            </button>
            <button
              type="button"
              onClick={() => {
                setGranularity("day");
                setSelectedIndex(null);
              }}
              className={`px-2.5 py-1 font-display text-xs font-semibold uppercase tracking-[0.08em] transition-colors ${
                granularity === "day"
                  ? "bg-accent-amber text-bg-canvas"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              Daily
            </button>
          </div>
        </div>
      </div>

      {launchpadFilterOptions && launchpadFilterOptions.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-border-hairline bg-bg-recessed px-4 py-2 font-numeric text-[11px] sm:px-5">
          <span className="uppercase tracking-wider text-text-muted">
            Sector Drilldown:
          </span>
          {launchpadFilterOptions.slice(0, 6).map((opt) => (
            <Link
              key={opt.slug}
              href={`/launchpad/${opt.slug}`}
              className="border border-border-strong bg-bg-surface px-2 py-0.5 text-text-secondary transition-colors hover:border-accent-amber hover:text-accent-amber"
            >
              {opt.label}
            </Link>
          ))}
        </div>
      ) : null}

      {activeCohorts.length === 0 ? (
        <div className="px-5 py-12 text-center">
          <p className="text-sm font-medium text-text-primary">
            No {granularity}ly launch cohorts available yet
          </p>
          <p className="mt-1 text-xs text-text-secondary">
            Cohort bars and survival curves populate directly from synced
            Solana pool creation timestamps.
          </p>
        </div>
      ) : (
        <div className="grid divide-y divide-border-hairline lg:grid-cols-[minmax(0,1fr)_300px] lg:divide-x lg:divide-y-0">
          {/* SVG Chart Panel */}
          <div className="min-w-0 p-4 sm:p-5">
            <div className="w-full overflow-x-auto border border-border-hairline bg-bg-recessed p-2">
              <svg
                viewBox={`0 0 ${width} ${height}`}
                className="h-auto w-full min-w-[540px] select-none"
                role="img"
                aria-label="Cohort survival chart"
              >
                {yTicks.map((tick, idx) => (
                  <g key={idx}>
                    <line
                      x1={padLeft}
                      x2={width - padRight}
                      y1={tick.y}
                      y2={tick.y}
                      stroke="#2a3326"
                      strokeDasharray={idx === 0 ? undefined : "3 3"}
                    />
                    <text
                      x={padLeft - 8}
                      y={tick.y + 3}
                      textAnchor="end"
                      className="fill-[#828d79] font-mono text-[10px]"
                    >
                      {selectedMetric === "outcomes"
                        ? tick.val
                        : `${tick.val}%`}
                    </text>
                  </g>
                ))}

                {/* Outcome stacked bars */}
                {selectedMetric === "outcomes" &&
                  activeCohorts.map((cohort, idx) => {
                    const slotW = plotW / activeCohorts.length;
                    const barW = Math.min(34, Math.max(10, slotW * 0.62));
                    const x = padLeft + idx * slotW + (slotW - barW) / 2;
                    let currentY = padTop + plotH;
                    const isActive = idx === activeIndex;

                    return (
                      <g
                        key={cohort.cohortKey}
                        className="cursor-pointer"
                        tabIndex={0}
                        role="button"
                        aria-label={`Inspect cohort ${cohort.cohortKey} (${cohort.tokenCount} tokens)`}
                        onMouseEnter={() => setSelectedIndex(idx)}
                        onFocus={() => setSelectedIndex(idx)}
                        onClick={() => setSelectedIndex(idx)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setSelectedIndex(idx);
                          }
                        }}
                      >
                        {isActive ? (
                          <rect
                            x={x - 4}
                            y={padTop}
                            width={barW + 8}
                            height={plotH}
                            fill="#1f261c"
                            stroke="#e8a828"
                            strokeWidth="1.25"
                          />
                        ) : null}

                        {OUTCOME_KEYS.map((key) => {
                          const count = cohort.outcomeCounts[key];
                          if (count <= 0) return null;
                          const segH = (count / maxTokens) * plotH;
                          currentY -= segH;
                          return (
                            <rect
                              key={key}
                              x={x}
                              y={currentY}
                              width={barW}
                              height={Math.max(1.5, segH)}
                              fill={OUTCOME_PALETTE[key]}
                              opacity={isActive ? 1 : 0.85}
                            />
                          );
                        })}

                        {(activeCohorts.length <= 10 ||
                          idx % 2 === 0 ||
                          idx === activeCohorts.length - 1) && (
                          <text
                            x={x + barW / 2}
                            y={padTop + plotH + 18}
                            textAnchor="middle"
                            className={`font-mono text-[9px] ${
                              isActive
                                ? "fill-[#e8a828] font-semibold"
                                : "fill-[#828d79]"
                            }`}
                          >
                            {cohort.cohortKey.slice(5)}
                          </text>
                        )}
                      </g>
                    );
                  })}

                {/* Survival rate curves */}
                {selectedMetric === "survival" && (
                  <>
                    {(
                      [
                        {
                          key: "1d",
                          color: "#4aba6a",
                          fn: (c: CohortPoint) => c.survival1d.ratePct,
                        },
                        {
                          key: "7d",
                          color: "#4a90b8",
                          fn: (c: CohortPoint) => c.survival7d.ratePct,
                        },
                        {
                          key: "30d",
                          color: "#e8a828",
                          fn: (c: CohortPoint) => c.survival30d.ratePct,
                        },
                      ] as const
                    ).map((series) => {
                      const points = buildSurvivalPolyline(series.fn);
                      const slotW = plotW / activeCohorts.length;
                      return (
                        <g key={series.key}>
                          {points ? (
                            <polyline
                              fill="none"
                              stroke={series.color}
                              strokeWidth="2.2"
                              strokeLinejoin="miter"
                              strokeLinecap="square"
                              points={points}
                            />
                          ) : null}
                          {activeCohorts.map((cohort, idx) => {
                            const val = series.fn(cohort);
                            if (val === null || !Number.isFinite(val)) {
                              return null;
                            }
                            const cx = padLeft + idx * slotW + slotW / 2;
                            const cy =
                              padTop +
                              plotH -
                              (Math.max(0, Math.min(100, val)) / 100) * plotH;
                            return (
                              <circle
                                key={`${series.key}-${cohort.cohortKey}`}
                                cx={cx}
                                cy={cy}
                                r={idx === activeIndex ? 5 : 3.2}
                                fill={series.color}
                                stroke="#111410"
                                strokeWidth="1.5"
                              />
                            );
                          })}
                        </g>
                      );
                    })}

                    {activeCohorts.map((cohort, idx) => {
                      const slotW = plotW / activeCohorts.length;
                      const x = padLeft + idx * slotW;
                      const isActive = idx === activeIndex;
                      return (
                        <g
                          key={`hit-${cohort.cohortKey}`}
                          className="cursor-pointer"
                          tabIndex={0}
                          role="button"
                          aria-label={`Inspect cohort ${cohort.cohortKey}`}
                          onMouseEnter={() => setSelectedIndex(idx)}
                          onFocus={() => setSelectedIndex(idx)}
                          onClick={() => setSelectedIndex(idx)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setSelectedIndex(idx);
                            }
                          }}
                        >
                          <rect
                            x={x}
                            y={padTop}
                            width={slotW}
                            height={plotH}
                            fill="transparent"
                          />
                          {isActive ? (
                            <line
                              x1={x + slotW / 2}
                              x2={x + slotW / 2}
                              y1={padTop}
                              y2={padTop + plotH}
                              stroke="#e8a828"
                              strokeDasharray="3 3"
                            />
                          ) : null}
                          {(activeCohorts.length <= 10 ||
                            idx % 2 === 0 ||
                            idx === activeCohorts.length - 1) && (
                            <text
                              x={x + slotW / 2}
                              y={padTop + plotH + 18}
                              textAnchor="middle"
                              className={`font-mono text-[9px] ${
                                isActive
                                  ? "fill-[#e8a828] font-semibold"
                                  : "fill-[#828d79]"
                              }`}
                            >
                              {cohort.cohortKey.slice(5)}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </>
                )}
              </svg>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 font-numeric text-[11px] uppercase tracking-wider text-text-secondary">
              {selectedMetric === "outcomes" ? (
                <div className="flex flex-wrap items-center gap-3">
                  {OUTCOME_KEYS.map((k) => (
                    <span key={k} className="inline-flex items-center gap-1.5">
                      <span
                        className="inline-block h-2 w-2"
                        style={{ backgroundColor: OUTCOME_PALETTE[k] }}
                        aria-hidden="true"
                      />
                      <span>{OUTCOME_CLASS_META[k].label}</span>
                    </span>
                  ))}
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-2 w-2 bg-status-thriving" />
                    <span>1-Day Survival</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-2 w-2 bg-status-surviving" />
                    <span>7-Day Survival</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-2 w-2 bg-accent-amber" />
                    <span>30-Day Survival</span>
                  </span>
                </div>
              )}
              <span className="text-text-muted">UTC Cohort Dates (MM-DD)</span>
            </div>
          </div>

          {/* Cohort Detail Inspector */}
          <aside className="flex min-w-0 flex-col justify-between bg-bg-elevated/35 p-4 sm:p-5">
            {inspectedCohort ? (
              <div className="space-y-3.5">
                <div className="flex items-start justify-between gap-2 border-b border-border-hairline pb-2.5">
                  <div>
                    <div className="font-numeric text-[10px] uppercase tracking-wider text-text-muted">
                      {granularity === "week"
                        ? "Cohort Week (Mon UTC)"
                        : "Cohort Day (UTC)"}
                    </div>
                    <div className="mt-0.5 font-numeric text-base font-bold text-accent-amber">
                      {inspectedCohort.cohortKey}
                    </div>
                  </div>
                  <span className="border border-border-strong bg-bg-recessed px-2 py-0.5 font-numeric text-xs font-semibold text-text-primary">
                    {formatCount(inspectedCohort.tokenCount)} tokens
                  </span>
                </div>

                <CohortMixStrip counts={inspectedCohort.outcomeCounts} />

                <dl className="grid grid-cols-2 gap-px border border-border-hairline bg-border-hairline text-xs">
                  <div className="bg-bg-surface p-2.5">
                    <dt className="text-text-muted">1d Survival</dt>
                    <dd className="mt-0.5 font-numeric font-semibold text-text-primary">
                      {formatPct(inspectedCohort.survival1d.ratePct)}{" "}
                      <span className="text-[10px] font-normal text-text-muted">
                        (n={inspectedCohort.survival1d.eligibleCount})
                      </span>
                    </dd>
                  </div>
                  <div className="bg-bg-surface p-2.5">
                    <dt className="text-text-muted">7d Survival</dt>
                    <dd className="mt-0.5 font-numeric font-semibold text-text-primary">
                      {formatPct(inspectedCohort.survival7d.ratePct)}{" "}
                      <span className="text-[10px] font-normal text-text-muted">
                        (n={inspectedCohort.survival7d.eligibleCount})
                      </span>
                    </dd>
                  </div>
                  <div className="bg-bg-surface p-2.5">
                    <dt className="text-text-muted">30d Survival</dt>
                    <dd className="mt-0.5 font-numeric font-semibold text-text-primary">
                      {formatPct(inspectedCohort.survival30d.ratePct)}{" "}
                      <span className="text-[10px] font-normal text-text-muted">
                        (n={inspectedCohort.survival30d.eligibleCount})
                      </span>
                    </dd>
                  </div>
                  <div className="bg-bg-surface p-2.5">
                    <dt className="text-text-muted">Median Score</dt>
                    <dd className="mt-0.5 font-numeric font-semibold text-text-primary">
                      {formatScore(inspectedCohort.medianScore)}
                      {inspectedCohort.medianScore !== null ? "/100" : ""}
                    </dd>
                  </div>
                  <div className="bg-bg-surface p-2.5">
                    <dt className="text-text-muted">Cohort Liquidity</dt>
                    <dd className="mt-0.5 font-numeric font-medium text-text-secondary">
                      {formatUsd(inspectedCohort.totalReserveUsd)}
                    </dd>
                  </div>
                  <div className="bg-bg-surface p-2.5">
                    <dt className="text-text-muted">24h Volume</dt>
                    <dd className="mt-0.5 font-numeric font-medium text-text-secondary">
                      {formatUsd(inspectedCohort.totalVolume24hUsd)}
                    </dd>
                  </div>
                </dl>
              </div>
            ) : null}

            {inspectedCohort ? (
              <div className="mt-4 border-t border-border-hairline pt-3">
                <a
                  href={`/api/og/cohort/${inspectedCohort.cohortKey}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-1.5 border border-accent-amber/80 bg-accent-amber-soft px-3 py-2 font-display text-xs font-bold uppercase tracking-[0.08em] text-accent-amber transition-colors hover:bg-accent-amber hover:text-bg-canvas"
                >
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Open Cohort Share Card (PNG)</span>
                </a>
              </div>
            ) : null}
          </aside>
        </div>
      )}

      <div className="border-t border-border-hairline bg-bg-recessed px-4 py-2 sm:px-5">
        <CoinGeckoAttribution variant="compact" />
      </div>
    </div>
  );
}
