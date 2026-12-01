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
}

const OUTCOME_KEYS: OutcomeClass[] = ["thriving", "surviving", "zombie", "dead"];

export function CohortSurvivalChart({
  weeklyCohorts,
  dailyCohorts,
  launchpadFilterOptions,
  lockedLaunchpadLabel,
}: CohortSurvivalChartProps) {
  const [granularity, setGranularity] = useState<"week" | "day">("week");
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [selectedMetric, setSelectedMetric] = useState<
    "outcomes" | "survival"
  >("outcomes");

  const activeCohorts = useMemo(() => {
    const list = granularity === "week" ? weeklyCohorts : dailyCohorts;
    // Keep up to 16 most recent cohorts sorted chronologically ascending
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
    activeIndex !== null ? activeCohorts[activeIndex] ?? null : null;

  const maxTokens = useMemo(() => {
    const m = Math.max(...activeCohorts.map((c) => c.tokenCount), 0);
    return m > 0 ? m : 1;
  }, [activeCohorts]);

  // SVG dimensions
  const width = 760;
  const height = 270;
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

  // Build polyline paths for 1d, 7d, 30d survival when in survival view
  function buildSurvivalPolyline(
    extractor: (c: CohortPoint) => number | null,
  ): string {
    const pts: string[] = [];
    const slotW = activeCohorts.length > 0 ? plotW / activeCohorts.length : plotW;
    activeCohorts.forEach((cohort, i) => {
      const val = extractor(cohort);
      if (val === null || !Number.isFinite(val)) return;
      const x = padLeft + i * slotW + slotW / 2;
      const y = padTop + plotH - (Math.max(0, Math.min(100, val)) / 100) * plotH;
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    });
    return pts.join(" ");
  }

  return (
    <div className="rounded-xl border border-border-hairline bg-bg-surface p-4 sm:p-5">
      <div className="flex flex-col gap-3 border-b border-border-hairline pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-base font-semibold text-text-primary">
              Launch Cohort Survival Explorer
            </h3>
            {lockedLaunchpadLabel ? (
              <span className="rounded border border-border-hairline bg-bg-elevated px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-text-secondary">
                {lockedLaunchpadLabel}
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 text-xs text-text-secondary">
            Tokens grouped by UTC pool creation {granularity}. Hover or click a
            bar to inspect exact survival horizons and sample sizes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-md border border-border-hairline bg-bg-elevated/60 p-0.5"
            role="group"
            aria-label="Chart metric mode"
          >
            <button
              type="button"
              onClick={() => setSelectedMetric("outcomes")}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                selectedMetric === "outcomes"
                  ? "bg-bg-surface text-text-primary shadow-sm"
                  : "text-text-muted hover:text-text-primary"
              }`}
            >
              Outcome Mix
            </button>
            <button
              type="button"
              onClick={() => setSelectedMetric("survival")}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                selectedMetric === "survival"
                  ? "bg-bg-surface text-text-primary shadow-sm"
                  : "text-text-muted hover:text-text-primary"
              }`}
            >
              1d / 7d / 30d Rates
            </button>
          </div>

          <div
            className="inline-flex rounded-md border border-border-hairline bg-bg-elevated/60 p-0.5"
            role="group"
            aria-label="Cohort time granularity"
          >
            <button
              type="button"
              onClick={() => {
                setGranularity("week");
                setSelectedIndex(null);
              }}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                granularity === "week"
                  ? "bg-bg-surface text-text-primary shadow-sm"
                  : "text-text-muted hover:text-text-primary"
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
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                granularity === "day"
                  ? "bg-bg-surface text-text-primary shadow-sm"
                  : "text-text-muted hover:text-text-primary"
              }`}
            >
              Daily
            </button>
          </div>
        </div>
      </div>

      {launchpadFilterOptions && launchpadFilterOptions.length > 0 ? (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="text-text-muted">Drill down by venue:</span>
          {launchpadFilterOptions.slice(0, 6).map((opt) => (
            <Link
              key={opt.slug}
              href={`/launchpad/${opt.slug}`}
              className="rounded border border-border-hairline bg-bg-elevated/50 px-2 py-0.5 text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary"
            >
              {opt.label}
            </Link>
          ))}
        </div>
      ) : null}

      {activeCohorts.length === 0 ? (
        <div className="mt-4 rounded-lg border border-dashed border-border-strong bg-bg-elevated/30 px-5 py-12 text-center">
          <p className="text-sm font-medium text-text-primary">
            No {granularity}ly launch cohorts available yet
          </p>
          <p className="mt-1 text-xs text-text-secondary">
            Cohort bars and survival curves populate directly from synced
            Solana pool creation timestamps in SQLite.
          </p>
        </div>
      ) : (
        <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_270px]">
          <div className="min-w-0">
            <div className="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${width} ${height}`}
                className="h-auto w-full min-w-[540px] select-none"
                role="img"
                aria-label="Cohort survival chart"
              >
                {/* Horizontal gridlines */}
                {yTicks.map((tick, idx) => (
                  <g key={idx}>
                    <line
                      x1={padLeft}
                      x2={width - padRight}
                      y1={tick.y}
                      y2={tick.y}
                      stroke="#1e2633"
                      strokeDasharray={idx === 0 ? undefined : "3 3"}
                    />
                    <text
                      x={padLeft - 8}
                      y={tick.y + 3}
                      textAnchor="end"
                      className="fill-[#64748b] font-mono text-[10px]"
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
                        onMouseEnter={() => setSelectedIndex(idx)}
                        onClick={() => setSelectedIndex(idx)}
                      >
                        {isActive ? (
                          <rect
                            x={x - 4}
                            y={padTop}
                            width={barW + 8}
                            height={plotH}
                            rx={4}
                            fill="#171d28"
                            opacity={0.75}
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
                              fill={OUTCOME_CLASS_META[key].colorHex}
                              opacity={isActive ? 1 : 0.84}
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
                              isActive ? "fill-[#f1f5f9]" : "fill-[#64748b]"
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
                          color: "#10b981",
                          fn: (c: CohortPoint) => c.survival1d.ratePct,
                        },
                        {
                          key: "7d",
                          color: "#38bdf8",
                          fn: (c: CohortPoint) => c.survival7d.ratePct,
                        },
                        {
                          key: "30d",
                          color: "#a78bfa",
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
                              strokeLinejoin="round"
                              strokeLinecap="round"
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
                                stroke="#090b0f"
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
                          onMouseEnter={() => setSelectedIndex(idx)}
                          onClick={() => setSelectedIndex(idx)}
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
                              stroke="#2c3749"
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
                                isActive ? "fill-[#f1f5f9]" : "fill-[#64748b]"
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

            {/* Chart legend */}
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-text-muted">
              {selectedMetric === "outcomes" ? (
                <div className="flex flex-wrap items-center gap-3">
                  {OUTCOME_KEYS.map((k) => (
                    <span key={k} className="inline-flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 rounded-sm"
                        style={{
                          backgroundColor: OUTCOME_CLASS_META[k].colorHex,
                        }}
                      />
                      <span>{OUTCOME_CLASS_META[k].label}</span>
                    </span>
                  ))}
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-status-thriving" />
                    <span>1-Day Survival</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-status-surviving" />
                    <span>7-Day Survival</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#a78bfa]" />
                    <span>30-Day Survival</span>
                  </span>
                </div>
              )}
              <span>UTC cohort dates (MM-DD)</span>
            </div>
          </div>

          {/* Cohort detail inspector */}
          <aside className="flex flex-col justify-between rounded-lg border border-border-hairline bg-bg-elevated/60 p-4">
            {inspectedCohort ? (
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2 border-b border-border-hairline pb-2.5">
                  <div>
                    <div className="font-mono text-[10px] uppercase tracking-wider text-text-muted">
                      {granularity === "week"
                        ? "Cohort Week (Mon UTC)"
                        : "Cohort Day (UTC)"}
                    </div>
                    <div className="font-numeric mt-0.5 text-base font-semibold text-text-primary">
                      {inspectedCohort.cohortKey}
                    </div>
                  </div>
                  <span className="font-numeric rounded border border-border-hairline bg-bg-surface px-2 py-0.5 text-xs font-medium text-text-primary">
                    {formatCount(inspectedCohort.tokenCount)} tokens
                  </span>
                </div>

                <dl className="grid grid-cols-2 gap-2.5 text-xs">
                  <div>
                    <dt className="text-text-muted">1d Survival</dt>
                    <dd className="font-numeric mt-0.5 font-semibold text-text-primary">
                      {formatPct(inspectedCohort.survival1d.ratePct)}{" "}
                      <span className="text-[10px] font-normal text-text-muted">
                        (n={inspectedCohort.survival1d.eligibleCount})
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-text-muted">7d Survival</dt>
                    <dd className="font-numeric mt-0.5 font-semibold text-text-primary">
                      {formatPct(inspectedCohort.survival7d.ratePct)}{" "}
                      <span className="text-[10px] font-normal text-text-muted">
                        (n={inspectedCohort.survival7d.eligibleCount})
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-text-muted">30d Survival</dt>
                    <dd className="font-numeric mt-0.5 font-semibold text-text-primary">
                      {formatPct(inspectedCohort.survival30d.ratePct)}{" "}
                      <span className="text-[10px] font-normal text-text-muted">
                        (n={inspectedCohort.survival30d.eligibleCount})
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-text-muted">Median Score</dt>
                    <dd className="font-numeric mt-0.5 font-semibold text-text-primary">
                      {formatScore(inspectedCohort.medianScore)}
                      {inspectedCohort.medianScore !== null ? "/100" : ""}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-text-muted">Cohort Liquidity</dt>
                    <dd className="font-numeric mt-0.5 font-medium text-text-secondary">
                      {formatUsd(inspectedCohort.totalReserveUsd)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-text-muted">24h Volume</dt>
                    <dd className="font-numeric mt-0.5 font-medium text-text-secondary">
                      {formatUsd(inspectedCohort.totalVolume24hUsd)}
                    </dd>
                  </div>
                </dl>

                <div className="space-y-1.5 border-t border-border-hairline pt-2.5">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-text-muted">
                    Outcome Breakdown
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-xs">
                    {OUTCOME_KEYS.map((k) => (
                      <div
                        key={k}
                        className="flex items-center justify-between rounded border border-border-hairline bg-bg-surface px-2 py-1"
                      >
                        <span className="text-text-secondary">
                          {OUTCOME_CLASS_META[k].label}
                        </span>
                        <span className="font-numeric font-medium text-text-primary">
                          {formatCount(inspectedCohort.outcomeCounts[k])}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}

            {inspectedCohort ? (
              <div className="mt-4 border-t border-border-hairline pt-3">
                <a
                  href={`/api/og/cohort/${inspectedCohort.cohortKey}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-border-strong bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-primary transition-colors hover:border-status-surviving/60 hover:text-status-surviving"
                >
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Open Cohort Share Card (PNG)</span>
                </a>
              </div>
            ) : null}
          </aside>
        </div>
      )}
    </div>
  );
}
