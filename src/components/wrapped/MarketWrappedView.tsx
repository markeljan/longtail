"use client";

import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Layers,
  LayoutGrid,
  Skull,
  Sparkles,
  Trophy,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  SOLANA_LAUNCHPADS,
  type FeaturedTokenSpotlight,
  type MarketWrappedData,
  type OhlcvCandle,
  type WrappedPeriod,
} from "@/lib/contracts";
import { VERDICT_META, type TrenchVerdict } from "@/lib/scoring/trench";
import { CoinGeckoAttribution } from "../CoinGeckoAttribution";
import { CohortSurvivalChart } from "../CohortSurvivalChart";
import { CopyButton } from "../CopyButton";
import {
  formatCount,
  formatDateUtc,
  formatPct,
  formatScore,
  formatSignedUsd,
  formatSymbol,
  formatUsd,
  getSectorCode,
  shortAddress,
} from "../Formatters";
import { ShareCardPreview } from "../ShareCardPreview";
import { TokenOhlcvChart } from "../TokenOhlcvChart";
import {
  SwarmDetails,
  TrenchBucketsExplorer,
  TrenchStats,
  VerdictBadge,
} from "../TrenchBucketsExplorer";
import { HoldersChart } from "../charts/HoldersChart";
import { SolBenchmarkChart } from "../charts/SolBenchmarkChart";
import { WalletLookupHero } from "../wallet/WalletLookupHero";

const PERIOD_META: Readonly<
  Record<WrappedPeriod, { label: string; badge: string; href: string }>
> = {
  daily: { label: "Daily", badge: "24H DISPATCH", href: "/wrapped/daily" },
  weekly: { label: "Weekly", badge: "7D WRAPPED", href: "/wrapped/weekly" },
  monthly: { label: "Monthly", badge: "30D WRAPPED", href: "/wrapped/monthly" },
};

const DECK_CARDS = [
  { id: 0, code: "01", title: "Casualty Report" },
  { id: 1, code: "02", title: "Cohort Survival" },
  { id: 2, code: "03", title: "Hero vs Casualty" },
  { id: 3, code: "04", title: "Best & Worst Traders" },
  { id: 4, code: "05", title: "Clones & Narratives" },
] as const;

const VERDICT_LIST: TrenchVerdict[] = [
  "survivor",
  "rug",
  "copycat",
  "zombie",
  "dead",
];

function splitOhlcvByTimeframe(candles: OhlcvCandle[]): {
  daily: OhlcvCandle[];
  hourly: OhlcvCandle[];
  defaultTf: "day" | "hour";
} {
  if (candles.length < 2) {
    return { daily: candles, hourly: [], defaultTf: "day" };
  }
  const sorted = [...candles].sort((a, b) => a.timestampSec - b.timestampSec);
  const diff = sorted[1].timestampSec - sorted[0].timestampSec;
  if (diff > 0 && diff < 43_200) {
    return { daily: [], hourly: sorted, defaultTf: "hour" };
  }
  return { daily: sorted, hourly: [], defaultTf: "day" };
}

function getSolPeriodReturn(data: MarketWrappedData): number | null {
  if (!data.solChart) return null;
  if (data.period === "daily") return data.solChart.returnPct24h;
  if (data.period === "weekly") return data.solChart.returnPct7d;
  return data.solChart.returnPct30d;
}

export function MarketWrappedView({ data }: { data: MarketWrappedData }) {
  const [activeCard, setActiveCard] = useState(0);
  const [viewAll, setViewAll] = useState(false);

  const periodMeta = PERIOD_META[data.period];
  const hasPeriodTokens = data.periodTokenCount > 0;
  const activeSummary = hasPeriodTokens ? data.periodSummary : data.allTimeSummary;
  const solReturnPct = getSolPeriodReturn(data);

  useEffect(() => {
    if (viewAll) return;
    function onKeyDown(event: KeyboardEvent) {
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (event.key === "ArrowLeft") {
        setActiveCard((prev) => Math.max(0, prev - 1));
      } else if (event.key === "ArrowRight") {
        setActiveCard((prev) => Math.min(DECK_CARDS.length - 1, prev + 1));
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [viewAll]);

  const leaderboardBySlug = new Map(
    data.leaderboard.map((row) => [row.launchpadSlug, row]),
  );
  const trenchBySlug = new Map(
    data.launchpadTrenchRows.map((row) => [row.launchpadSlug, row]),
  );

  const showCard = (idx: number) => viewAll || activeCard === idx;

  return (
    <div className="space-y-10">
      {/* 1. War-Room Hero + Universal Wallet Lookup & Read-Only Connect */}
      <section className="space-y-5">
        <div className="border border-border-strong bg-bg-surface p-5 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 max-w-3xl space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="dispatch-stamp text-accent-amber">
                  {periodMeta.badge}
                </span>
                <span className="border border-border-strong bg-bg-recessed px-2 py-0.5 font-numeric text-[11px] text-text-secondary">
                  {data.periodWindowLabel}
                </span>
                {solReturnPct !== null ? (
                  <span
                    className={`border px-2 py-0.5 font-numeric text-[11px] font-semibold ${
                      solReturnPct >= 0
                        ? "border-status-thriving/60 bg-bg-recessed text-status-thriving"
                        : "border-status-dead/60 bg-bg-recessed text-status-dead"
                    }`}
                  >
                    SOL {periodMeta.label} {formatPct(solReturnPct, { signed: true })}
                  </span>
                ) : null}
              </div>

              <h1 className="font-display text-4xl font-bold uppercase leading-[1.03] tracking-wide sm:text-5xl">
                A Day in the Solana Trenches
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-text-secondary sm:text-base">
                Real-data Solana Trench Wrapped across {formatCount(data.allTrackedTokenCount)}{" "}
                tracked launchpad tokens and wallet PnL dossiers powered by CoinGecko API &amp; GeckoTerminal.
              </p>
            </div>

            <div className="flex flex-col items-start gap-2 sm:items-end">
              <CoinGeckoAttribution variant="compact" />
              <div className="font-numeric text-[11px] text-text-muted">
                Snapshot {formatDateUtc(data.asOfIso, { includeTime: true })}
              </div>
            </div>
          </div>

          <div className="mt-5">
            <WalletLookupHero
              period={data.period}
              sampleWallets={data.sampleWallets}
            />
          </div>
        </div>
      </section>

      {/* 2. Interactive 5-Card Trench Wrapped Story Deck */}
      <section aria-label="Trench Wrapped Story Deck" className="space-y-4">
        <div className="flex flex-col gap-3 border border-border-strong bg-bg-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          {/* Period Links */}
          <nav aria-label="Wrapped period" className="flex flex-wrap items-center gap-1">
            {(["daily", "weekly", "monthly"] as const).map((p) => {
              const meta = PERIOD_META[p];
              const isCurrent = data.period === p;
              return (
                <Link
                  key={p}
                  href={meta.href}
                  aria-current={isCurrent ? "page" : undefined}
                  className={`border-b-2 px-3 py-1.5 font-display text-xs font-bold uppercase tracking-[0.08em] transition-colors ${
                    isCurrent
                      ? "border-accent-amber bg-accent-amber text-bg-canvas"
                      : "border-transparent bg-bg-recessed text-text-secondary hover:text-accent-amber"
                  }`}
                >
                  {meta.label} Wrapped
                </Link>
              );
            })}
          </nav>

          {/* Card Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {!viewAll ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setActiveCard((prev) => Math.max(0, prev - 1))}
                  disabled={activeCard === 0}
                  className="inline-flex items-center gap-1 border border-border-strong bg-bg-recessed px-2.5 py-1 font-numeric text-xs text-text-primary hover:border-accent-amber disabled:opacity-40"
                  aria-label="Previous Wrapped card"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Prev</span>
                </button>
                <span className="px-2 font-numeric text-xs text-accent-amber">
                  {activeCard + 1} / {DECK_CARDS.length}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setActiveCard((prev) =>
                      Math.min(DECK_CARDS.length - 1, prev + 1),
                    )
                  }
                  disabled={activeCard === DECK_CARDS.length - 1}
                  className="inline-flex items-center gap-1 border border-border-strong bg-bg-recessed px-2.5 py-1 font-numeric text-xs text-text-primary hover:border-accent-amber disabled:opacity-40"
                  aria-label="Next Wrapped card"
                >
                  <span>Next</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ) : null}

            <button
              type="button"
              aria-pressed={viewAll}
              onClick={() => setViewAll((v) => !v)}
              className="inline-flex items-center gap-1.5 border border-border-strong bg-bg-elevated px-3 py-1 font-numeric text-xs uppercase tracking-wider text-text-primary hover:border-accent-amber hover:text-accent-amber"
            >
              <LayoutGrid className="h-3.5 w-3.5 text-accent-amber" aria-hidden="true" />
              <span>{viewAll ? "Deck Mode" : "View All 5 Cards"}</span>
            </button>
          </div>
        </div>

        {/* Numbered Card Selector Tabs */}
        {!viewAll ? (
          <div
            role="tablist"
            aria-label="Story deck cards"
            className="flex gap-1 overflow-x-auto border-b border-border-strong pb-1"
          >
            {DECK_CARDS.map((card, idx) => {
              const selected = activeCard === idx;
              return (
                <button
                  key={card.code}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveCard(idx)}
                  className={`shrink-0 border-b-2 px-3 py-2 text-left transition-colors ${
                    selected
                      ? "border-accent-amber bg-bg-elevated text-text-primary"
                      : "border-transparent bg-bg-surface text-text-secondary hover:bg-bg-elevated/60 hover:text-text-primary"
                  }`}
                >
                  <span className="mr-2 font-numeric text-[11px] text-accent-amber">
                    {card.code}
                  </span>
                  <span className="font-display text-xs font-semibold uppercase tracking-[0.06em]">
                    {card.title}
                  </span>
                </button>
              );
            })}
          </div>
        ) : null}

        <div className="space-y-6">
          {/* CARD 01: Frontline Casualty Report */}
          {showCard(0) ? (
            <article className="card-reveal border border-border-strong bg-bg-surface">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-hairline bg-bg-elevated px-5 py-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="font-numeric text-xs font-bold text-accent-amber">
                    CARD 01
                  </span>
                  <h2 className="font-display text-xl font-bold uppercase tracking-wide">
                    Frontline Casualty Report
                  </h2>
                </div>
                <span className="font-numeric text-xs text-text-secondary">
                  {hasPeriodTokens
                    ? `${formatCount(data.periodTokenCount)} launches in ${periodMeta.label} window`
                    : `${formatCount(data.allTrackedTokenCount)} tracked corpus`}
                </span>
              </div>

              <div className="space-y-5 p-5 sm:p-6">
                {!hasPeriodTokens ? (
                  <div className="border border-accent-amber/50 bg-accent-amber-soft px-4 py-3 text-xs text-text-primary">
                    No pools were created inside the strict{" "}
                    <span className="font-numeric text-accent-amber">
                      {data.periodWindowLabel}
                    </span>{" "}
                    slice; displaying the full{" "}
                    <span className="font-numeric">
                      {formatCount(data.allTrackedTokenCount)}
                    </span>
                    -token tracked corpus metrics honestly below.
                  </div>
                ) : null}

                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 max-w-2xl space-y-2">
                    <h3 className="text-balance font-display text-3xl font-bold leading-tight">
                      {activeSummary.headline}
                    </h3>
                    <p className="text-xs text-text-secondary">
                      Window: <span className="font-numeric">{activeSummary.windowLabel}</span>
                      {solReturnPct !== null
                        ? ` · SOL ${periodMeta.label} return ${formatPct(solReturnPct, { signed: true })}`
                        : ""}
                    </p>
                  </div>
                  <CopyButton
                    label="Copy X Thread"
                    text={activeSummary.xRecapText}
                  />
                </div>

                {/* Survival vs Casualty Split Bar */}
                <div className="space-y-1.5">
                  <div className="flex justify-between font-numeric text-xs">
                    <span className="text-status-thriving">
                      Survived {formatPct(activeSummary.survivalRatePct)}
                    </span>
                    <span className="text-status-dead">
                      Casualties {formatPct(activeSummary.casualtyRatePct)}
                    </span>
                  </div>
                  <div className="flex h-3 w-full border border-border-hairline bg-bg-recessed">
                    <div
                      className="bg-status-thriving"
                      style={{ width: `${Math.max(0, Math.min(100, activeSummary.survivalRatePct))}%` }}
                    />
                    <div
                      className="bg-status-dead"
                      style={{ width: `${Math.max(0, Math.min(100, activeSummary.casualtyRatePct))}%` }}
                    />
                  </div>
                </div>

                <TrenchStats summary={activeSummary} />

                <ul className="space-y-2 border-t border-border-hairline pt-4 text-sm leading-relaxed text-text-secondary">
                  {activeSummary.briefBullets.map((line) => (
                    <li
                      key={line}
                      className="list-inside list-disc marker:text-accent-amber"
                    >
                      {line}
                    </li>
                  ))}
                </ul>
              </div>
              <CoinGeckoAttribution variant="card" />
            </article>
          ) : null}

          {/* CARD 02: Launchpad Survival & Cohorts */}
          {showCard(1) ? (
            <article className="card-reveal border border-border-strong bg-bg-surface">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-hairline bg-bg-elevated px-5 py-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="font-numeric text-xs font-bold text-accent-amber">
                    CARD 02
                  </span>
                  <h2 className="font-display text-xl font-bold uppercase tracking-wide">
                    Launchpad Survival &amp; Cohorts
                  </h2>
                </div>
                <Link
                  href="/launchpad/pump-fun"
                  className="font-numeric text-xs text-accent-amber hover:underline"
                >
                  Open Launchpad Sectors →
                </Link>
              </div>

              <div className="space-y-5 p-5 sm:p-6">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {data.launchpadTrenchRows.slice(0, 4).map((row, idx) => (
                    <Link
                      key={row.launchpadSlug}
                      href={`/launchpad/${row.launchpadSlug}`}
                      className="border border-border-strong bg-bg-recessed p-3.5 transition-colors hover:border-accent-amber"
                    >
                      <div className="flex items-center justify-between font-numeric text-[11px] text-text-muted">
                        <span>{getSectorCode(idx)}</span>
                        <span>{formatCount(row.totalTokens)} pools</span>
                      </div>
                      <div className="mt-1 font-display text-lg font-bold text-text-primary">
                        {row.shortName}
                      </div>
                      <div className="mt-2 flex items-baseline justify-between font-numeric text-xs">
                        <span className="text-status-thriving">
                          {formatPct(row.survivalRatePct)} survived
                        </span>
                        <span className="text-text-secondary">
                          {row.rugsCount} rugs
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>

                <CohortSurvivalChart
                  weeklyCohorts={data.weeklyCohorts}
                  dailyCohorts={data.dailyCohorts}
                  launchpadFilterOptions={SOLANA_LAUNCHPADS.map((lp) => ({
                    slug: lp.slug,
                    label: lp.shortName,
                  }))}
                />
              </div>
              <CoinGeckoAttribution variant="card" />
            </article>
          ) : null}

          {/* CARD 03: Hero Survivor vs. Biggest Casualty */}
          {showCard(2) ? (
            <article className="card-reveal border border-border-strong bg-bg-surface">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-hairline bg-bg-elevated px-5 py-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="font-numeric text-xs font-bold text-accent-amber">
                    CARD 03
                  </span>
                  <h2 className="font-display text-xl font-bold uppercase tracking-wide">
                    Hero Survivor vs. Biggest Casualty
                  </h2>
                </div>
                <span className="font-numeric text-xs text-text-muted">
                  OHLCV Candlesticks + Holder Curve
                </span>
              </div>

              <div className="grid divide-y divide-border-hairline xl:grid-cols-2 xl:divide-x xl:divide-y-0">
                <SpotlightColumn
                  kind="survivor"
                  spotlight={data.featuredSurvivor}
                  fallbackToken={activeSummary.topSurvivor}
                />
                <SpotlightColumn
                  kind="casualty"
                  spotlight={data.featuredCasualty}
                  fallbackToken={activeSummary.biggestRug}
                />
              </div>
              <CoinGeckoAttribution variant="card" />
            </article>
          ) : null}

          {/* CARD 04: Best & Worst Trench Traders */}
          {showCard(3) ? (
            <article className="card-reveal border border-border-strong bg-bg-surface">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-hairline bg-bg-elevated px-5 py-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="font-numeric text-xs font-bold text-accent-amber">
                    CARD 04
                  </span>
                  <h2 className="font-display text-xl font-bold uppercase tracking-wide">
                    Best &amp; Worst Trench Traders
                  </h2>
                </div>
                <Link
                  href="/traders"
                  className="font-numeric text-xs text-accent-amber hover:underline"
                >
                  Open Full Trader Board →
                </Link>
              </div>

              <div className="p-5 sm:p-6">
                {!data.traderBoard ? (
                  <div className="border border-border-hairline bg-bg-recessed px-5 py-8 text-center">
                    <p className="text-sm font-semibold text-text-primary">
                      Top &amp; worst trench traders are awaiting CoinGecko Analyst sync
                    </p>
                    <p className="mx-auto mt-1 max-w-xl text-xs text-text-secondary">
                      Trader leaderboards aggregate real realized PnL across
                      top-traded Solana tokens using CoinGecko{" "}
                      <code className="font-numeric text-accent-amber">
                        /top_traders
                      </code>
                      . You can still paste any Solana wallet above for a live
                      Wallet Wrapped dossier.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <p className="text-xs text-text-secondary">
                      {data.traderBoard.scopeDescription} ·{" "}
                      <span className="font-numeric text-text-muted">
                        {data.traderBoard.seedTokenCount} seed tokens ·{" "}
                        {data.traderBoard.candidateWalletCount} candidate wallets ·{" "}
                        {data.traderBoard.filteredBotCount} bots filtered ·{" "}
                        {data.traderBoard.insiderCount} zero-buy insiders flagged
                      </span>
                    </p>

                    <div className="grid gap-6 lg:grid-cols-2">
                      {/* Winners */}
                      <div className="space-y-2">
                        <h3 className="flex items-center gap-2 font-display text-lg font-bold uppercase text-status-thriving">
                          <Trophy className="h-4 w-4" aria-hidden="true" />
                          <span>Top 5 Winners</span>
                        </h3>
                        <ul className="divide-y divide-border-hairline border border-border-hairline bg-bg-recessed">
                          {data.traderBoard.winners.slice(0, 5).map((row) => (
                            <li key={`win-${row.walletAddress}`}>
                              <Link
                                href={`/wallet/${row.walletAddress}`}
                                prefetch={false}
                                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs hover:bg-bg-elevated"
                              >
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-numeric text-text-muted">
                                      #{row.rank}
                                    </span>
                                    <span className="font-numeric font-semibold text-text-primary">
                                      {row.x4o2Identity
                                        ? `@${row.x4o2Identity.handle}`
                                        : shortAddress(row.walletAddress)}
                                    </span>
                                    {row.isZeroBuyInsider ? (
                                      <span className="border border-accent-amber/60 bg-accent-amber-soft px-1.5 py-0.5 font-numeric text-[10px] text-accent-amber">
                                        0-BUY INSIDER
                                      </span>
                                    ) : null}
                                  </div>
                                  <div className="mt-0.5 font-numeric text-[11px] text-text-muted">
                                    Best {formatSymbol(row.bestTokenSymbol)} ·{" "}
                                    {formatUsd(row.totalVolumeUsd)} vol
                                  </div>
                                </div>
                                <span className="font-numeric font-bold text-status-thriving">
                                  {formatSignedUsd(row.realizedPnlUsd)}
                                </span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {/* Losers */}
                      <div className="space-y-2">
                        <h3 className="flex items-center gap-2 font-display text-lg font-bold uppercase text-status-dead">
                          <Skull className="h-4 w-4" aria-hidden="true" />
                          <span>Top 5 Casualties</span>
                        </h3>
                        <ul className="divide-y divide-border-hairline border border-border-hairline bg-bg-recessed">
                          {data.traderBoard.losers.slice(0, 5).map((row) => (
                            <li key={`loss-${row.walletAddress}`}>
                              <Link
                                href={`/wallet/${row.walletAddress}`}
                                prefetch={false}
                                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs hover:bg-bg-elevated"
                              >
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-numeric text-text-muted">
                                      #{row.rank}
                                    </span>
                                    <span className="font-numeric font-semibold text-text-primary">
                                      {row.x4o2Identity
                                        ? `@${row.x4o2Identity.handle}`
                                        : shortAddress(row.walletAddress)}
                                    </span>
                                    {row.isSuspectedBot ? (
                                      <span className="border border-border-strong bg-bg-surface px-1.5 py-0.5 font-numeric text-[10px] text-text-muted">
                                        BOT
                                      </span>
                                    ) : null}
                                  </div>
                                  <div className="mt-0.5 font-numeric text-[11px] text-text-muted">
                                    Wrecked on{" "}
                                    {formatSymbol(
                                      row.worstTokenSymbol ??
                                        row.bestTokenSymbol,
                                    )}{" "}
                                    · {formatUsd(row.totalVolumeUsd)} vol
                                  </div>
                                </div>
                                <span className="font-numeric font-bold text-status-dead">
                                  {formatSignedUsd(
                                    row.realizedPnlUsd < 0
                                      ? row.realizedPnlUsd
                                      : (row.unrealizedPnlUsd ??
                                          row.realizedPnlUsd),
                                  )}
                                </span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                )}
              </div>
              <CoinGeckoAttribution variant="card" />
            </article>
          ) : null}

          {/* CARD 05: Clone Swarms & Onchain Narratives */}
          {showCard(4) ? (
            <article className="card-reveal border border-border-strong bg-bg-surface">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-hairline bg-bg-elevated px-5 py-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="font-numeric text-xs font-bold text-accent-amber">
                    CARD 05
                  </span>
                  <h2 className="font-display text-xl font-bold uppercase tracking-wide">
                    Clone Swarms &amp; Onchain Narratives
                  </h2>
                </div>
                <span className="font-numeric text-xs text-text-muted">
                  Duplicate Tickers + CoinGecko Onchain Categories
                </span>
              </div>

              <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-2">
                <div className="space-y-3">
                  <h3 className="flex items-center gap-2 font-display text-lg font-bold uppercase text-accent-amber">
                    <Layers className="h-4 w-4" aria-hidden="true" />
                    <span>Duplicate-Ticker Clone Swarms</span>
                  </h3>
                  {data.copycatSwarms.length > 0 ? (
                    <div className="grid gap-2">
                      {data.copycatSwarms.slice(0, 6).map((swarm) => (
                        <SwarmDetails
                          key={swarm.normalizedSymbol}
                          swarm={swarm}
                        />
                      ))}
                    </div>
                  ) : (
                    <p className="border border-border-hairline bg-bg-recessed p-4 text-xs text-text-secondary">
                      No duplicate-ticker copycat swarms observed in this slice.
                    </p>
                  )}
                </div>

                <div className="space-y-3">
                  <h3 className="font-display text-lg font-bold uppercase text-text-primary">
                    Onchain Narrative Categories
                  </h3>
                  {data.onchainCategories.length > 0 ? (
                    <div className="overflow-x-auto border border-border-hairline bg-bg-recessed">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-border-hairline bg-bg-elevated font-numeric text-[11px] text-text-secondary">
                          <tr>
                            <th className="p-2.5">Category</th>
                            <th className="p-2.5 text-right">24h Vol</th>
                            <th className="p-2.5 text-right">24h Δ</th>
                            <th className="p-2.5 text-right">FDV</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border-hairline">
                          {data.onchainCategories.slice(0, 8).map((cat) => (
                            <tr key={cat.id} className="hover:bg-bg-elevated/50">
                              <td className="p-2.5">
                                <div className="font-semibold text-text-primary">
                                  {cat.name}
                                </div>
                                {cat.description ? (
                                  <div className="mt-0.5 line-clamp-1 text-[11px] text-text-muted">
                                    {cat.description}
                                  </div>
                                ) : null}
                              </td>
                              <td className="p-2.5 text-right font-numeric">
                                {formatUsd(cat.volume24hUsd)}
                              </td>
                              <td
                                className={`p-2.5 text-right font-numeric ${
                                  cat.volumeChange24hPct === null
                                    ? "text-text-secondary"
                                    : cat.volumeChange24hPct >= 0
                                      ? "text-status-thriving"
                                      : "text-status-dead"
                                }`}
                              >
                                {formatPct(cat.volumeChange24hPct, {
                                  signed: true,
                                })}
                              </td>
                              <td className="p-2.5 text-right font-numeric">
                                {formatUsd(cat.fdvUsd)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="border border-border-hairline bg-bg-recessed p-4 text-xs text-text-secondary">
                      Onchain category movers populate when CoinGecko{" "}
                      <code className="font-numeric text-accent-amber">
                        /onchain/categories
                      </code>{" "}
                      data is synced.
                    </p>
                  )}
                </div>
              </div>
              <CoinGeckoAttribution variant="card" />
            </article>
          ) : null}
        </div>
      </section>

      {/* 3. Below-the-Deck Telemetry & Share Card */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-3xl font-semibold uppercase tracking-wide">
              Solana Launchpad Survival Board
            </h2>
            <p className="mt-1 text-xs text-text-secondary">
              All {SOLANA_LAUNCHPADS.length} verified Solana launchpads and
              post-graduation venues. Click any row for cohort curves and token rosters.
            </p>
          </div>
          <CoinGeckoAttribution variant="compact" />
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-label="Solana launchpad survival comparison table"
          className="overflow-x-auto border border-border-strong bg-bg-surface"
        >
          <table className="w-full min-w-[780px] text-right text-xs sm:text-sm">
            <thead className="bg-bg-elevated font-numeric text-[11px] uppercase tracking-wider text-text-secondary">
              <tr>
                <th scope="col" className="p-3 text-left">
                  Launchpad
                </th>
                <th scope="col" className="p-3">
                  Tracked
                </th>
                <th scope="col" className="p-3">
                  Survivors
                </th>
                <th scope="col" className="p-3">
                  Rugs
                </th>
                <th scope="col" className="p-3">
                  1d Surv
                </th>
                <th scope="col" className="p-3">
                  7d Surv
                </th>
                <th scope="col" className="p-3">
                  30d Surv
                </th>
                <th scope="col" className="p-3">
                  Med Score
                </th>
                <th scope="col" className="p-3">
                  24h Vol
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-hairline">
              {SOLANA_LAUNCHPADS.map((lp, idx) => {
                const tr = trenchBySlug.get(lp.slug);
                const lb = leaderboardBySlug.get(lp.slug);
                return (
                  <tr key={lp.slug} className="hover:bg-bg-elevated/50">
                    <th scope="row" className="p-3 text-left font-normal">
                      <Link
                        href={`/launchpad/${lp.slug}`}
                        className="flex items-center gap-2 text-accent-amber hover:underline"
                      >
                        <span className="font-numeric text-[11px] text-text-muted">
                          {getSectorCode(idx)}
                        </span>
                        <span className="font-semibold">{lp.shortName}</span>
                      </Link>
                    </th>
                    <td className="p-3 font-numeric">
                      {formatCount(tr?.totalTokens ?? lb?.totalTokens ?? 0)}
                    </td>
                    <td className="p-3 font-numeric text-status-thriving">
                      {formatCount(tr?.survivorsCount ?? 0)}
                    </td>
                    <td className="p-3 font-numeric text-status-dead">
                      {formatCount(tr?.rugsCount ?? 0)}
                    </td>
                    <td className="p-3 font-numeric">
                      {formatPct(lb?.survival1d.ratePct)}
                    </td>
                    <td className="p-3 font-numeric">
                      {formatPct(lb?.survival7d.ratePct)}
                    </td>
                    <td className="p-3 font-numeric">
                      {formatPct(lb?.survival30d.ratePct)}
                    </td>
                    <td className="p-3 font-numeric">
                      {formatScore(tr?.medianScore ?? lb?.medianScore)}
                    </td>
                    <td className="p-3 font-numeric">
                      {formatUsd(tr?.totalVolume24hUsd ?? null)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <SolBenchmarkChart
        solChart={data.solChart}
        solPriceUsd={data.solPriceUsd}
      />

      <TrenchBucketsExplorer
        tokens={data.topTokensPreview}
        swarms={data.copycatSwarms}
        heading="Top Tracked Trench Tokens"
      />

      <ShareCardPreview
        title={`${periodMeta.label} Trench Wrapped Card`}
        subtitle={data.periodWindowLabel}
        imagePath={`/api/og/wrapped/${data.period}`}
        pagePath={data.period === "weekly" ? "/" : `/wrapped/${data.period}`}
        xShareText={activeSummary.xRecapText}
      />

      {/* Expandable Methodology & Scoring Rules */}
      <details className="border border-border-strong bg-bg-surface p-4 sm:p-5">
        <summary className="cursor-pointer font-display text-lg font-bold uppercase tracking-wide text-accent-amber">
          Methodology, Verdict Taxonomy &amp; Scoring Rules
        </summary>
        <div className="mt-4 space-y-5">
          <div className="grid gap-px border border-border-hairline bg-border-hairline sm:grid-cols-2 lg:grid-cols-5">
            {VERDICT_LIST.map((v) => (
              <article key={v} className="bg-bg-recessed p-3.5">
                <VerdictBadge
                  verdict={v}
                  label={VERDICT_META[v].label.toUpperCase()}
                />
                <p className="mt-2.5 text-xs leading-relaxed text-text-secondary">
                  {VERDICT_META[v].description}
                </p>
              </article>
            ))}
          </div>

          <div className="border-t border-border-hairline pt-3 text-xs text-text-secondary">
            <div className="mb-2 font-semibold text-text-primary">
              0–100 Composite Score Weights ({data.formulaSpec.version})
            </div>
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
              {data.formulaSpec.components.map((c) => (
                <li
                  key={c.key}
                  className="border border-border-hairline bg-bg-recessed p-2.5"
                >
                  <div className="font-numeric font-bold text-accent-amber">
                    {c.baseWeight}%
                  </div>
                  <div className="mt-0.5 font-semibold text-text-primary">
                    {c.label}
                  </div>
                  <p className="mt-1 text-[11px] text-text-muted">
                    {c.description}
                  </p>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-text-muted">
              {data.formulaSpec.reweightingPolicy}
            </p>
          </div>
        </div>
      </details>
    </div>
  );
}

function SpotlightColumn({
  kind,
  spotlight,
  fallbackToken,
}: {
  kind: "survivor" | "casualty";
  spotlight: FeaturedTokenSpotlight | null;
  fallbackToken: MarketWrappedData["periodSummary"]["topSurvivor"];
}) {
  const isSurvivor = kind === "survivor";

  if (!spotlight) {
    return (
      <div className="space-y-4 p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`dispatch-stamp ${
              isSurvivor ? "text-status-thriving" : "text-status-dead"
            }`}
          >
            {isSurvivor ? "HERO SURVIVOR" : "BIGGEST CASUALTY"}
          </span>
        </div>

        {fallbackToken ? (
          <div className="space-y-3 border border-border-hairline bg-bg-recessed p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Link
                href={`/token/${fallbackToken.tokenAddress}`}
                className="font-display text-2xl font-bold text-text-primary hover:text-accent-amber"
              >
                {formatSymbol(fallbackToken.symbol)}
              </Link>
              <VerdictBadge verdict={fallbackToken.verdict} />
            </div>
            <p className="text-xs leading-relaxed text-text-secondary">
              {fallbackToken.verdictReason}
            </p>
            <div className="flex flex-wrap gap-4 font-numeric text-xs text-text-muted">
              <span>Liq {formatUsd(fallbackToken.reserveUsd)}</span>
              <span>24h Vol {formatUsd(fallbackToken.volume24hUsd)}</span>
              <span>Score {formatScore(fallbackToken.score)}/100</span>
            </div>
          </div>
        ) : (
          <div className="border border-border-hairline bg-bg-recessed p-6 text-center text-xs text-text-secondary">
            {isSurvivor
              ? "No qualifying hero survivor spotlight in this window yet."
              : "No qualifying casualty spotlight in this window yet."}
          </div>
        )}
      </div>
    );
  }

  const split = splitOhlcvByTimeframe(spotlight.ohlcv);

  return (
    <div className="min-w-0 space-y-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {isSurvivor ? (
            <Sparkles className="h-4 w-4 text-status-thriving" aria-hidden="true" />
          ) : (
            <Skull className="h-4 w-4 text-status-dead" aria-hidden="true" />
          )}
          <span
            className={`dispatch-stamp ${
              isSurvivor ? "text-status-thriving" : "text-status-dead"
            }`}
          >
            {isSurvivor ? "HERO SURVIVOR" : "BIGGEST CASUALTY"}
          </span>
        </div>
        <Link
          href={`/launchpad/${spotlight.launchpadSlug}`}
          className="font-numeric text-xs text-text-secondary hover:text-accent-amber"
        >
          {spotlight.launchpadName}
        </Link>
      </div>

      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <Link
          href={`/token/${spotlight.tokenAddress}`}
          className="break-all font-display text-3xl font-bold text-text-primary hover:text-accent-amber"
        >
          {formatSymbol(spotlight.symbol)}{" "}
          <span className="text-base font-normal text-text-secondary">
            {spotlight.name}
          </span>
        </Link>
        <VerdictBadge verdict={spotlight.verdict} />
      </div>

      <p className="text-xs leading-relaxed text-text-secondary">
        {spotlight.verdictReason}
      </p>

      <dl className="grid grid-cols-2 gap-px border border-border-hairline bg-border-hairline text-xs sm:grid-cols-4">
        {[
          ["Liquidity", formatUsd(spotlight.reserveUsd)],
          ["24h Vol", formatUsd(spotlight.volume24hUsd)],
          ["FDV", formatUsd(spotlight.fdvUsd)],
          [
            "Holders / Score",
            `${formatCount(spotlight.holdersCount)} / ${formatScore(spotlight.score)}`,
          ],
        ].map(([k, v]) => (
          <div key={k} className="bg-bg-recessed p-2.5">
            <dt className="text-[11px] text-text-muted">{k}</dt>
            <dd className="mt-0.5 font-numeric font-semibold text-text-primary">
              {v}
            </dd>
          </div>
        ))}
      </dl>

      <TokenOhlcvChart
        compact
        title={`${formatSymbol(spotlight.symbol)} Pool Candles`}
        dailyOhlcv={split.daily}
        hourlyOhlcv={split.hourly}
        defaultTimeframe={split.defaultTf}
        launchPriceUsd={null}
        peakPriceUsd={null}
        athDrawdownPct={spotlight.athDrawdownPct}
      />

      <HoldersChart
        compact
        title={`${formatSymbol(spotlight.symbol)} Holder Curve`}
        points={spotlight.holdersChart}
        symbol={spotlight.symbol}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-hairline pt-2 text-xs">
        {spotlight.topTrader ? (
          <Link
            href={`/wallet/${spotlight.topTrader.address}`}
            prefetch={false}
            className="font-numeric text-text-secondary hover:text-accent-amber"
          >
            Top Trader {shortAddress(spotlight.topTrader.address)} ·{" "}
            <span
              className={
                (spotlight.topTrader.realizedPnlUsd ?? 0) >= 0
                  ? "text-status-thriving"
                  : "text-status-dead"
              }
            >
              {formatSignedUsd(spotlight.topTrader.realizedPnlUsd)}
            </span>
          </Link>
        ) : (
          <span className="text-text-muted">Top trader pending sync</span>
        )}
        <Link
          href={`/token/${spotlight.tokenAddress}`}
          className="inline-flex items-center gap-1 font-numeric text-accent-amber hover:underline"
        >
          <span>Full Token Autopsy</span>
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
