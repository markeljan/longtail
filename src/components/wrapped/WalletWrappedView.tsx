"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  ExternalLink,
  LayoutGrid,
  Share2,
  ShieldAlert,
  Swords,
  Trophy,
} from "lucide-react";
import { useEffect, useState } from "react";
import type {
  FeaturedTradeChartReceipt,
  MatchedTokenTradeSummary,
  OhlcvCandle,
  TrenchGrade,
  WalletBagItem,
  WalletWrappedData,
  WrappedPeriod,
} from "@/lib/contracts";
import { CoinGeckoAttribution } from "../CoinGeckoAttribution";
import { CopyButton } from "../CopyButton";
import {
  formatCount,
  formatDateUtc,
  formatPct,
  formatPriceUsd,
  formatSignedUsd,
  formatSymbol,
  formatTokenAmount,
  formatUsd,
  shortAddress,
} from "../Formatters";
import { ShareCardPreview } from "../ShareCardPreview";
import { TokenOhlcvChart } from "../TokenOhlcvChart";
import { VerdictBadge } from "../TrenchBucketsExplorer";
import { HoldersChart } from "../charts/HoldersChart";
import { SolBenchmarkChart } from "../charts/SolBenchmarkChart";
import {
  WalletLookupHero,
  buildWalletWrappedPath,
  saveRecentWallet,
  useRecentWallets,
} from "../wallet/WalletLookupHero";

const GRADE_STYLE: Readonly<Record<TrenchGrade, string>> = {
  S: "border-status-thriving bg-bg-recessed text-status-thriving",
  A: "border-status-thriving bg-bg-recessed text-status-thriving",
  B: "border-status-surviving bg-bg-recessed text-status-surviving",
  C: "border-accent-amber bg-accent-amber-soft text-accent-amber",
  D: "border-status-zombie bg-bg-recessed text-status-zombie",
  KIA: "border-status-dead bg-status-dead/15 text-status-dead",
};

const DECK_CARDS = [
  { id: 0, code: "01", title: "Tour of Duty" },
  { id: 1, code: "02", title: "Best Trade Receipt" },
  { id: 2, code: "03", title: "Worst Wreck Receipt" },
  { id: 3, code: "04", title: "Survival Sheet" },
  { id: 4, code: "05", title: "Current SPL Bags" },
  { id: 5, code: "06", title: "Archetype & Versus #1" },
] as const;

function splitReceiptCandles(receipt: FeaturedTradeChartReceipt): {
  daily: OhlcvCandle[];
  hourly: OhlcvCandle[];
} {
  return receipt.timeframe === "hour"
    ? { daily: [], hourly: receipt.candles }
    : { daily: receipt.candles, hourly: [] };
}

export function WalletWrappedView({
  walletAddress,
  period,
  data,
}: {
  walletAddress: string;
  period: WrappedPeriod;
  data: WalletWrappedData | null;
}) {
  const [activeCard, setActiveCard] = useState(0);
  const [viewAll, setViewAll] = useState(true);
  const [bagFilter, setBagFilter] = useState<
    "all" | "active" | "major" | "dust"
  >("all");

  const recentWallets = useRecentWallets();
  const isPinned = recentWallets.some((w) => w.address === walletAddress);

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

  const pagePath = buildWalletWrappedPath(walletAddress, period);
  const ogImagePath = `/api/og/wallet/${walletAddress}?period=${period}`;

  if (!data || !data.analystKeyAvailable) {
    return (
      <div className="space-y-6">
        <section className="border border-border-strong bg-bg-surface p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-hairline pb-4">
            <div className="min-w-0">
              <span className="dispatch-stamp text-accent-amber">
                WALLET DOSSIER
              </span>
              <h1 className="mt-2 break-all font-display text-3xl font-bold uppercase sm:text-4xl">
                {shortAddress(walletAddress, 8, 6)}
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-3 font-numeric text-xs text-text-secondary">
                <span className="break-all">{walletAddress}</span>
                <a
                  href={`https://solscan.io/account/${walletAddress}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-accent-amber hover:underline"
                >
                  <span>Solscan</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </div>
            </div>
            <Link
              href="/"
              className="border border-border-strong bg-bg-recessed px-3 py-2 font-display text-xs font-bold uppercase tracking-wider text-text-primary hover:border-accent-amber hover:text-accent-amber"
            >
              ← Back to Market Wrapped
            </Link>
          </div>

          <div className="mt-5 border border-accent-amber/60 bg-accent-amber-soft p-5">
            <div className="flex items-center gap-2 font-display text-lg font-bold uppercase text-accent-amber">
              <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>
                {data && !data.analystKeyAvailable
                  ? "CoinGecko Analyst Key Required for Live Wallet Telemetry"
                  : "Wallet Dossier Data Unavailable"}
              </span>
            </div>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-text-secondary">
              {data && !data.analystKeyAvailable
                ? "Personal Wallet Wrapped pulls live CoinGecko Analyst /wallets/pnl, /wallets/balances, and /wallets/trades endpoints. This deployment is currently running without a CoinGecko Analyst API key, so no fabricated wallet stats are shown."
                : "Could not load live CoinGecko wallet PnL or trade history for this Solana address right now. Verify the address or try again after the API key is active."}
            </p>
          </div>

          <div className="mt-6">
            <h2 className="mb-2 font-display text-sm font-bold uppercase tracking-wider text-text-secondary">
              Inspect Another Wallet
            </h2>
            <WalletLookupHero
              period={period}
              initialAddress={walletAddress}
              compact
            />
          </div>
        </section>
        <CoinGeckoAttribution variant="inline" />
      </div>
    );
  }

  const { periodStats, allTimePnl, portfolio, archetype } = data;
  const pageShareUrl = `https://dayinthetrenches.xyz${pagePath}`;
  const xIntentHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(data.xShareText)}&url=${encodeURIComponent(pageShareUrl)}`;
  const showCard = (idx: number) => viewAll || activeCard === idx;

  const filteredBags = portfolio.bags.filter((bag) => {
    if (bagFilter === "all") return true;
    if (bagFilter === "active") return bag.status === "active";
    if (bagFilter === "major") return bag.status === "major";
    return bag.status === "thin" || bag.status === "dead";
  });

  const rivalComparison =
    data.bestTradeChart?.topTraderComparison ??
    data.worstTradeChart?.topTraderComparison ??
    null;

  return (
    <div className="space-y-8">
      {/* Top Dossier Banner */}
      <section className="border border-border-strong bg-bg-surface p-5 sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`border px-2.5 py-1 font-display text-base font-bold uppercase tracking-[0.08em] ${GRADE_STYLE[archetype.grade]}`}
              >
                GRADE {archetype.grade}
              </span>
              <span className="dispatch-stamp text-accent-amber">
                {archetype.callsign}
              </span>
              {data.x4o2Identity ? (
                <span className="inline-flex items-center gap-1.5 border border-status-surviving/70 bg-bg-recessed px-2.5 py-0.5 font-numeric text-xs text-status-surviving">
                  <span>@{data.x4o2Identity.handle}</span>
                  <span className="text-text-muted">
                    ({data.x4o2Identity.source}
                    {data.x4o2Identity.rank !== null
                      ? ` #${data.x4o2Identity.rank}`
                      : ""}
                    )
                  </span>
                  {data.x4o2Identity.profileUrl ? (
                    <a
                      href={data.x4o2Identity.profileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-accent-amber hover:underline"
                      aria-label={`Open @${data.x4o2Identity.handle} profile`}
                    >
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  ) : null}
                </span>
              ) : null}
            </div>

            <div>
              <h1 className="break-all font-display text-3xl font-bold uppercase tracking-wide sm:text-4xl">
                {data.x4o2Identity
                  ? `@${data.x4o2Identity.handle} · `
                  : ""}
                {shortAddress(walletAddress, 6, 5)} Trench Wrapped
              </h1>
              <p className="mt-1 max-w-2xl text-sm text-text-secondary">
                {archetype.tagline}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 font-numeric text-xs text-text-muted">
              <span className="break-all text-text-secondary">
                {walletAddress}
              </span>
              <CopyButton text={walletAddress} label="Copy Address" />
              <button
                type="button"
                onClick={() =>
                  saveRecentWallet(
                    walletAddress,
                    data.x4o2Identity
                      ? `@${data.x4o2Identity.handle}`
                      : archetype.callsign,
                  )
                }
                className="inline-flex items-center gap-1 border border-border-strong bg-bg-recessed px-2.5 py-1 text-[11px] text-text-primary hover:border-accent-amber hover:text-accent-amber"
              >
                {isPinned ? (
                  <>
                    <BookmarkCheck
                      className="h-3.5 w-3.5 text-status-thriving"
                      aria-hidden="true"
                    />
                    <span className="text-status-thriving">Saved</span>
                  </>
                ) : (
                  <>
                    <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Save Wallet</span>
                  </>
                )}
              </button>
              <a
                href={`https://solscan.io/account/${walletAddress}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-accent-amber hover:underline"
              >
                <span>Solscan</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className="flex flex-col items-start gap-2.5 lg:items-end">
            <div className="flex flex-wrap items-center gap-2">
              <CopyButton
                text={pageShareUrl}
                label="Copy Wrapped Link"
                copiedLabel="Link Copied"
              />
              <a
                href={xIntentHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 border border-border-strong bg-bg-recessed px-3 py-1 font-numeric text-[11px] font-medium text-text-primary hover:border-accent-amber hover:text-accent-amber"
              >
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Share on X</span>
              </a>
              <a
                href={ogImagePath}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 border border-accent-amber/80 bg-accent-amber-soft px-3 py-1 font-numeric text-[11px] font-semibold text-accent-amber hover:bg-accent-amber hover:text-bg-canvas"
              >
                <span>Open PNG Card</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>
            <CoinGeckoAttribution variant="compact" />
            <div className="font-numeric text-[11px] text-text-muted">
              As of {formatDateUtc(data.asOfIso, { includeTime: true })}
            </div>
          </div>
        </div>

        {/* Inspect Another Wallet */}
        <div className="mt-5 border-t border-border-hairline pt-4">
          <div className="mb-2 font-numeric text-[11px] uppercase tracking-wider text-text-muted">
            Inspect Another Wallet
          </div>
          <WalletLookupHero
            period={period}
            initialAddress={walletAddress}
            compact
          />
        </div>
      </section>

      {/* Period Navigation & Deck/Receipt Switcher */}
      <div className="flex flex-col gap-3 border border-border-strong bg-bg-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <nav
          aria-label="Wallet Wrapped period"
          className="flex flex-wrap items-center gap-1"
        >
          {(["daily", "weekly", "monthly"] as const).map((p) => {
            const href = buildWalletWrappedPath(walletAddress, p);
            const active = p === period;
            return (
              <Link
                key={p}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`border-b-2 px-3 py-1.5 font-display text-xs font-bold uppercase tracking-[0.08em] transition-colors ${
                  active
                    ? "border-accent-amber bg-accent-amber text-bg-canvas"
                    : "border-transparent bg-bg-recessed text-text-secondary hover:text-accent-amber"
                }`}
              >
                {p}
              </Link>
            );
          })}
        </nav>

        <div className="flex flex-wrap items-center gap-2">
          {!viewAll ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setActiveCard((prev) => Math.max(0, prev - 1))}
                disabled={activeCard === 0}
                className="inline-flex items-center gap-1 border border-border-strong bg-bg-recessed px-2.5 py-1 font-numeric text-xs text-text-primary hover:border-accent-amber disabled:opacity-40"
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
            <LayoutGrid
              className="h-3.5 w-3.5 text-accent-amber"
              aria-hidden="true"
            />
            <span>{viewAll ? "Focused Deck (1–6)" : "Full Dossier (All 6)"}</span>
          </button>
        </div>
      </div>

      {!viewAll ? (
        <div
          role="tablist"
          aria-label="Wallet Wrapped cards"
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
                    : "border-transparent bg-bg-surface text-text-secondary hover:bg-bg-elevated/60"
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
        {/* CARD 1: Tour of Duty */}
        {showCard(0) ? (
          <article className="card-reveal border border-border-strong bg-bg-surface">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-hairline bg-bg-elevated px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <span className="font-numeric text-xs font-bold text-accent-amber">
                  CARD 01
                </span>
                <h2 className="font-display text-xl font-bold uppercase tracking-wide">
                  Tour of Duty · {periodStats.windowLabel}
                </h2>
              </div>
              <span className="font-numeric text-xs text-text-secondary">
                {formatCount(periodStats.tradeCount)} trades ·{" "}
                {formatCount(periodStats.uniqueTokensTraded)} tokens
              </span>
            </div>

            <div className="space-y-5 p-5 sm:p-6">
              {periodStats.tradeCount === 0 ? (
                <div className="border border-border-strong bg-bg-recessed p-5 text-center">
                  <p className="text-sm font-semibold text-text-primary">
                    No tracked Solana DEX trades in this period
                  </p>
                  <p className="mx-auto mt-1 max-w-xl text-xs text-text-secondary">
                    CoinGecko&apos;s DEX trade tape returned 0 swaps inside{" "}
                    <span className="font-numeric">{periodStats.windowLabel}</span>.
                    Switch to Monthly or inspect All-Time PnL and Current SPL
                    Bags below.
                  </p>
                </div>
              ) : null}

              <dl className="grid grid-cols-2 gap-px border border-border-hairline bg-border-hairline sm:grid-cols-3 lg:grid-cols-6">
                {[
                  {
                    label: "Matched Period PnL",
                    val: formatSignedUsd(periodStats.matchedPnlUsd),
                    tone:
                      periodStats.matchedPnlUsd >= 0
                        ? "text-status-thriving"
                        : "text-status-dead",
                  },
                  {
                    label: "Matched Return",
                    val: formatPct(periodStats.matchedReturnPct, { signed: true }),
                    tone:
                      (periodStats.matchedReturnPct ?? 0) >= 0
                        ? "text-status-thriving"
                        : "text-status-dead",
                  },
                  {
                    label: "Period Volume",
                    val: formatUsd(periodStats.totalVolumeUsd),
                    tone: "text-text-primary",
                  },
                  {
                    label: "Win Rate (Closes)",
                    val:
                      periodStats.winRatePct !== null
                        ? `${formatPct(periodStats.winRatePct)} (${periodStats.winCount}W/${periodStats.lossCount}L)`
                        : "—",
                    tone: "text-text-primary",
                  },
                  {
                    label: "All-Time Realized PnL",
                    val: formatSignedUsd(allTimePnl.totalRealizedPnlUsd),
                    tone:
                      (allTimePnl.totalRealizedPnlUsd ?? 0) >= 0
                        ? "text-status-thriving"
                        : "text-status-dead",
                  },
                  {
                    label: "All-Time Unrealized",
                    val: formatSignedUsd(allTimePnl.totalUnrealizedPnlUsd),
                    tone:
                      (allTimePnl.totalUnrealizedPnlUsd ?? 0) >= 0
                        ? "text-status-thriving"
                        : "text-status-dead",
                  },
                ].map((stat) => (
                  <div key={stat.label} className="bg-bg-recessed p-3.5">
                    <dt className="font-numeric text-[10px] uppercase tracking-wider text-text-muted">
                      {stat.label}
                    </dt>
                    <dd
                      className={`mt-1.5 font-display text-2xl font-bold ${stat.tone}`}
                    >
                      {stat.val}
                    </dd>
                  </div>
                ))}
              </dl>

              {periodStats.topDexes.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-numeric text-[11px] uppercase tracking-wider text-text-muted">
                    Top DEX Venues:
                  </span>
                  {periodStats.topDexes.map((dex) => (
                    <span
                      key={dex.dex}
                      className="border border-border-strong bg-bg-recessed px-2.5 py-1 font-numeric text-xs text-text-secondary"
                    >
                      {dex.dex} · {dex.tradeCount} trades (
                      {formatUsd(dex.volumeUsd)})
                    </span>
                  ))}
                </div>
              ) : null}

              {/* Explicit Coverage, Truncation & Caveats Notice */}
              {(periodStats.truncatedTape ||
                periodStats.usedLifetimeCostBasisFallback ||
                periodStats.unmatchedSellUsd > 0 ||
                data.caveats.length > 0) && (
                <div className="space-y-1.5 border border-accent-amber/50 bg-accent-amber-soft p-3.5 text-xs text-text-secondary">
                  <div className="font-numeric font-semibold uppercase tracking-wider text-accent-amber">
                    Tape Coverage &amp; Honest Methodology Notes
                  </div>
                  <ul className="list-inside list-disc space-y-1 marker:text-accent-amber">
                    {periodStats.truncatedTape ? (
                      <li>
                        Trade tape reached the API pagination ceiling (
                        {formatCount(periodStats.tradesFetched)} trades fetched);
                        older trades inside this window may be omitted.
                      </li>
                    ) : null}
                    {periodStats.usedLifetimeCostBasisFallback ? (
                      <li>
                        Period sells without matching in-window buys used
                        lifetime CoinGecko average buy cost basis fallback where
                        available.
                      </li>
                    ) : null}
                    {periodStats.unmatchedSellUsd > 0 ? (
                      <li>
                        Unmatched sells (no tracked buy cost basis in tape or
                        history): {formatUsd(periodStats.unmatchedSellUsd)}.
                      </li>
                    ) : null}
                    {data.caveats.map((caveat) => (
                      <li key={caveat}>{caveat}</li>
                    ))}
                  </ul>
                </div>
              )}

              <SolBenchmarkChart
                solChart={data.solChart}
                walletReturnPct={periodStats.matchedReturnPct}
                periodLabel={period.toUpperCase()}
              />
            </div>
            <CoinGeckoAttribution variant="card" />
          </article>
        ) : null}

        {/* CARD 2: Best Trade Receipt */}
        {showCard(1) ? (
          <TradeReceiptCard
            cardCode="CARD 02"
            title="Best Trade Receipt"
            kind="best"
            summary={periodStats.bestTrade}
            receipt={data.bestTradeChart}
          />
        ) : null}

        {/* CARD 3: Worst Wreck Receipt */}
        {showCard(2) ? (
          <TradeReceiptCard
            cardCode="CARD 03"
            title="Worst Wreck Receipt"
            kind="worst"
            summary={periodStats.worstTrade}
            receipt={data.worstTradeChart}
          />
        ) : null}

        {/* CARD 4: Trench Survival Sheet */}
        {showCard(3) ? (
          <article className="card-reveal border border-border-strong bg-bg-surface">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-hairline bg-bg-elevated px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <span className="font-numeric text-xs font-bold text-accent-amber">
                  CARD 04
                </span>
                <h2 className="font-display text-xl font-bold uppercase tracking-wide">
                  Trench Survival Sheet
                </h2>
              </div>
              <span className="font-numeric text-xs text-text-secondary">
                {periodStats.survivalExposure.aliveCount} alive /{" "}
                {periodStats.survivalExposure.tokensEvaluated} evaluated (
                {formatPct(periodStats.survivalExposure.survivalRatePct)})
              </span>
            </div>

            <div className="space-y-5 p-5 sm:p-6">
              <dl className="grid grid-cols-2 gap-px border border-border-hairline bg-border-hairline sm:grid-cols-4">
                {[
                  [
                    "Tokens Evaluated",
                    formatCount(periodStats.survivalExposure.tokensEvaluated),
                    "text-text-primary",
                  ],
                  [
                    "Still Alive Now",
                    formatCount(periodStats.survivalExposure.aliveCount),
                    "text-status-thriving",
                  ],
                  [
                    "Dead / Drained",
                    formatCount(periodStats.survivalExposure.deadOrDrainedCount),
                    "text-status-zombie",
                  ],
                  [
                    "Rugged / Crashed",
                    formatCount(periodStats.survivalExposure.ruggedOrCrashedCount),
                    "text-status-dead",
                  ],
                ].map(([label, val, tone]) => (
                  <div key={label} className="bg-bg-recessed p-3.5">
                    <dt className="font-numeric text-[10px] uppercase tracking-wider text-text-muted">
                      {label}
                    </dt>
                    <dd className={`mt-1 font-display text-2xl font-bold ${tone}`}>
                      {val}
                    </dd>
                  </div>
                ))}
              </dl>

              {periodStats.tokenSummaries.length === 0 ? (
                <p className="border border-border-hairline bg-bg-recessed p-4 text-xs text-text-secondary">
                  No per-token trade receipts recorded in this window.
                </p>
              ) : (
                <div
                  tabIndex={0}
                  role="region"
                  aria-label="Per-token matched trades table"
                  className="max-h-96 overflow-auto border border-border-hairline bg-bg-recessed"
                >
                  <table className="w-full min-w-[740px] text-right text-xs">
                    <thead className="sticky top-0 bg-bg-elevated font-numeric text-[11px] uppercase text-text-secondary">
                      <tr>
                        <th className="p-3 text-left">Token</th>
                        <th className="p-3">Buys / Sells</th>
                        <th className="p-3">Bought</th>
                        <th className="p-3">Sold</th>
                        <th className="p-3">Matched PnL</th>
                        <th className="p-3">Pool Liq</th>
                        <th className="p-3 text-left">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-hairline">
                      {periodStats.tokenSummaries.map((row) => (
                        <tr
                          key={row.tokenAddress}
                          className="hover:bg-bg-elevated/40"
                        >
                          <td className="p-3 text-left">
                            <Link
                              href={`/token/${row.tokenAddress}`}
                              className="font-semibold text-accent-amber hover:underline"
                            >
                              {formatSymbol(row.symbol)}
                            </Link>
                            <div className="font-numeric text-[10px] text-text-muted">
                              {shortAddress(row.tokenAddress)}
                            </div>
                          </td>
                          <td className="p-3 font-numeric">
                            {row.buyCount} / {row.sellCount}
                          </td>
                          <td className="p-3 font-numeric">
                            {formatUsd(row.buyUsd)}
                          </td>
                          <td className="p-3 font-numeric">
                            {formatUsd(row.sellUsd)}
                          </td>
                          <td
                            className={`p-3 font-numeric font-bold ${
                              row.matchedPnlUsd >= 0
                                ? "text-status-thriving"
                                : "text-status-dead"
                            }`}
                          >
                            {formatSignedUsd(row.matchedPnlUsd)}
                          </td>
                          <td className="p-3 font-numeric">
                            {formatUsd(row.currentReserveUsd)}
                          </td>
                          <td className="p-3 text-left">
                            {row.verdict ? (
                              <VerdictBadge verdict={row.verdict} />
                            ) : row.aliveNow === true ? (
                              <span className="font-numeric text-status-thriving">
                                ALIVE
                              </span>
                            ) : row.aliveNow === false ? (
                              <span className="font-numeric text-status-dead">
                                DEAD/THIN
                              </span>
                            ) : (
                              <span className="text-text-muted">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            <CoinGeckoAttribution variant="card" />
          </article>
        ) : null}

        {/* CARD 5: Current SPL Bags */}
        {showCard(4) ? (
          <article className="card-reveal border border-border-strong bg-bg-surface">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-hairline bg-bg-elevated px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <span className="font-numeric text-xs font-bold text-accent-amber">
                  CARD 05
                </span>
                <h2 className="font-display text-xl font-bold uppercase tracking-wide">
                  Current SPL Bags
                </h2>
              </div>
              <span className="font-numeric text-xs text-text-secondary">
                Total {formatUsd(portfolio.totalValueUsd)} ·{" "}
                {formatCount(portfolio.totalHoldings)} holdings
              </span>
            </div>

            <div className="space-y-4 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <dl className="flex flex-wrap gap-4 text-xs">
                  <div className="border border-border-hairline bg-bg-recessed px-3 py-2">
                    <dt className="font-numeric text-[10px] uppercase text-text-muted">
                      Active Ammo
                    </dt>
                    <dd className="mt-0.5 font-numeric font-bold text-status-thriving">
                      {formatUsd(portfolio.activeValueUsd)}
                    </dd>
                  </div>
                  <div className="border border-border-hairline bg-bg-recessed px-3 py-2">
                    <dt className="font-numeric text-[10px] uppercase text-text-muted">
                      Dead / Thin Dust ({formatCount(portfolio.deadOrThinCount)})
                    </dt>
                    <dd className="mt-0.5 font-numeric font-bold text-status-dead">
                      {formatUsd(portfolio.deadOrThinValueUsd)}
                    </dd>
                  </div>
                </dl>

                <div
                  role="group"
                  aria-label="Filter SPL bags"
                  className="inline-flex border border-border-strong bg-bg-recessed p-0.5"
                >
                  {(
                    [
                      ["all", "All"],
                      ["active", "Active"],
                      ["major", "Major"],
                      ["dust", "Thin/Dead"],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={bagFilter === key}
                      onClick={() => setBagFilter(key)}
                      className={`px-2.5 py-1 font-display text-xs font-semibold uppercase tracking-wider transition-colors ${
                        bagFilter === key
                          ? "bg-accent-amber text-bg-canvas"
                          : "text-text-secondary hover:text-text-primary"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredBags.length === 0 ? (
                <p className="border border-border-hairline bg-bg-recessed p-4 text-xs text-text-secondary">
                  No SPL token holdings match this filter.
                </p>
              ) : (
                <div
                  tabIndex={0}
                  role="region"
                  aria-label="Current Solana SPL token balances"
                  className="max-h-96 overflow-auto border border-border-hairline bg-bg-recessed"
                >
                  <table className="w-full min-w-[680px] text-right text-xs">
                    <thead className="sticky top-0 bg-bg-elevated font-numeric text-[11px] uppercase text-text-secondary">
                      <tr>
                        <th className="p-3 text-left">Token</th>
                        <th className="p-3">Balance</th>
                        <th className="p-3">Price</th>
                        <th className="p-3">Value USD</th>
                        <th className="p-3">24h Δ</th>
                        <th className="p-3">Pool Liq</th>
                        <th className="p-3 text-left">Bag Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-hairline">
                      {filteredBags.map((bag) => (
                        <BagRow key={bag.tokenAddress} bag={bag} />
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            <CoinGeckoAttribution variant="card" />
          </article>
        ) : null}

        {/* CARD 6: Archetype Breakdown, Versus #1 & Share Card */}
        {showCard(5) ? (
          <article className="card-reveal border border-border-strong bg-bg-surface">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-hairline bg-bg-elevated px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <span className="font-numeric text-xs font-bold text-accent-amber">
                  CARD 06
                </span>
                <h2 className="font-display text-xl font-bold uppercase tracking-wide">
                  Archetype Breakdown &amp; Versus #1 Trader
                </h2>
              </div>
              <span className="dispatch-stamp text-accent-amber">
                {archetype.callsign} · {archetype.grade}
              </span>
            </div>

            <div className="space-y-6 p-5 sm:p-6">
              <div className="grid gap-4 lg:grid-cols-2">
                {/* Archetype rule math */}
                <div className="space-y-3 border border-border-hairline bg-bg-recessed p-4">
                  <div className="flex items-center gap-2 font-display text-lg font-bold uppercase text-accent-amber">
                    <Swords className="h-4 w-4" aria-hidden="true" />
                    <span>{archetype.callsign} Rule Evaluation</span>
                  </div>
                  <p className="text-sm leading-relaxed text-text-primary">
                    {archetype.reason}
                  </p>
                  <div className="dossier-divider pt-2.5 font-numeric text-xs text-text-secondary">
                    <span className="text-text-muted">Rule formula: </span>
                    {archetype.ruleSummary}
                  </div>
                </div>

                {/* Versus #1 Trader on featured token */}
                <div className="space-y-3 border border-border-hairline bg-bg-recessed p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-lg font-bold uppercase text-text-primary">
                      Versus #1 Trader on Featured Token
                    </span>
                    {rivalComparison?.isZeroBuyInsider ? (
                      <span className="inline-flex items-center gap-1 border border-accent-amber/70 bg-accent-amber-soft px-2 py-0.5 font-numeric text-[10px] font-semibold text-accent-amber">
                        <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                        <span>0-BUY INSIDER</span>
                      </span>
                    ) : null}
                  </div>

                  {rivalComparison ? (
                    <div className="space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-text-muted">Top Rival Wallet:</span>
                        <Link
                          href={buildWalletWrappedPath(
                            rivalComparison.address,
                            period,
                          )}
                          className="font-numeric font-semibold text-accent-amber hover:underline"
                        >
                          {shortAddress(rivalComparison.address, 6, 5)} →
                        </Link>
                      </div>
                      <dl className="grid grid-cols-2 gap-2 border-t border-border-hairline pt-2 sm:grid-cols-4">
                        <div>
                          <dt className="text-text-muted">Rival PnL</dt>
                          <dd className="mt-0.5 font-numeric font-bold text-status-thriving">
                            {formatSignedUsd(rivalComparison.realizedPnlUsd)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-text-muted">Avg Buy</dt>
                          <dd className="mt-0.5 font-numeric text-text-primary">
                            {formatPriceUsd(rivalComparison.avgBuyPriceUsd)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-text-muted">Avg Sell</dt>
                          <dd className="mt-0.5 font-numeric text-text-primary">
                            {formatPriceUsd(rivalComparison.avgSellPriceUsd)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-text-muted">Buys / Sells</dt>
                          <dd className="mt-0.5 font-numeric text-text-primary">
                            {rivalComparison.totalBuyCount} /{" "}
                            {rivalComparison.totalSellCount}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  ) : (
                    <p className="text-xs text-text-secondary">
                      No rival top-trader comparison available for this period&apos;s
                      featured tokens yet.
                    </p>
                  )}
                </div>
              </div>

              <ShareCardPreview
                title={`${shortAddress(walletAddress)} Trench Wrapped Card`}
                subtitle={`${periodStats.windowLabel} · ${archetype.callsign} (Grade ${archetype.grade})`}
                imagePath={ogImagePath}
                pagePath={pagePath}
                xShareText={data.xShareText}
              />
            </div>
            <CoinGeckoAttribution variant="card" />
          </article>
        ) : null}
      </div>
    </div>
  );
}

function TradeReceiptCard({
  cardCode,
  title,
  kind,
  summary,
  receipt,
}: {
  cardCode: string;
  title: string;
  kind: "best" | "worst";
  summary: MatchedTokenTradeSummary | null;
  receipt: FeaturedTradeChartReceipt | null;
}) {
  const isBest = kind === "best";
  const candles = receipt ? splitReceiptCandles(receipt) : null;

  return (
    <article className="card-reveal border border-border-strong bg-bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-hairline bg-bg-elevated px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <span className="font-numeric text-xs font-bold text-accent-amber">
            {cardCode}
          </span>
          <h2 className="flex items-center gap-2 font-display text-xl font-bold uppercase tracking-wide">
            {isBest ? (
              <Trophy
                className="h-4 w-4 text-status-thriving"
                aria-hidden="true"
              />
            ) : (
              <AlertTriangle
                className="h-4 w-4 text-status-dead"
                aria-hidden="true"
              />
            )}
            <span>{title}</span>
          </h2>
        </div>

        {summary ? (
          <Link
            href={`/token/${summary.tokenAddress}`}
            className="font-numeric text-xs text-accent-amber hover:underline"
          >
            {formatSymbol(summary.symbol)} Autopsy →
          </Link>
        ) : null}
      </div>

      <div className="space-y-5 p-5 sm:p-6">
        {!summary ? (
          <p className="border border-border-hairline bg-bg-recessed p-4 text-xs text-text-secondary">
            No closed trade receipt qualified for this slot during this period.
          </p>
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-px border border-border-hairline bg-border-hairline sm:grid-cols-5">
              {[
                {
                  label: "Token",
                  val: formatSymbol(summary.symbol),
                  tone: "text-text-primary",
                },
                {
                  label: "Matched PnL",
                  val: formatSignedUsd(summary.matchedPnlUsd),
                  tone:
                    summary.matchedPnlUsd >= 0
                      ? "text-status-thriving"
                      : "text-status-dead",
                },
                {
                  label: "Bought / Sold",
                  val: `${formatUsd(summary.buyUsd)} / ${formatUsd(summary.sellUsd)}`,
                  tone: "text-text-primary",
                },
                {
                  label: "Avg Entry / Exit",
                  val: `${formatPriceUsd(summary.avgBuyPriceUsd)} → ${formatPriceUsd(summary.avgSellPriceUsd)}`,
                  tone: "text-text-secondary",
                },
                {
                  label: "Buys / Sells",
                  val: `${summary.buyCount} / ${summary.sellCount}`,
                  tone: "text-text-primary",
                },
              ].map((cell) => (
                <div key={cell.label} className="bg-bg-recessed p-3">
                  <dt className="font-numeric text-[10px] uppercase tracking-wider text-text-muted">
                    {cell.label}
                  </dt>
                  <dd className={`mt-1 font-numeric text-xs font-bold ${cell.tone}`}>
                    {cell.val}
                  </dd>
                </div>
              ))}
            </dl>

            {receipt && candles ? (
              <TokenOhlcvChart
                title={`${formatSymbol(receipt.symbol)} Execution Chart`}
                subtitle="Candlesticks with this wallet's BUY ▲ / SELL ▼ executions and average entry/exit lines."
                dailyOhlcv={candles.daily}
                hourlyOhlcv={candles.hourly}
                defaultTimeframe={receipt.timeframe}
                launchPriceUsd={null}
                peakPriceUsd={null}
                athDrawdownPct={null}
                markers={receipt.walletMarkers}
                avgBuyPriceUsd={receipt.avgBuyPriceUsd}
                avgSellPriceUsd={receipt.avgSellPriceUsd}
              />
            ) : (
              <p className="border border-border-hairline bg-bg-recessed p-4 text-xs text-text-secondary">
                Pool OHLCV candlesticks were not available for{" "}
                {formatSymbol(summary.symbol)}.
              </p>
            )}

            {!isBest && receipt ? (
              <HoldersChart
                title={`${formatSymbol(receipt.symbol)} Holder Attrition`}
                points={receipt.holdersChart}
                symbol={receipt.symbol}
                compact
              />
            ) : null}
          </>
        )}
      </div>
      <CoinGeckoAttribution variant="card" />
    </article>
  );
}

function BagRow({ bag }: { bag: WalletBagItem }) {
  const statusTone =
    bag.status === "active"
      ? "text-status-thriving border-status-thriving/60"
      : bag.status === "major"
        ? "text-status-surviving border-status-surviving/60"
        : bag.status === "thin"
          ? "text-status-zombie border-status-zombie/60"
          : "text-status-dead border-status-dead/60";

  return (
    <tr className="hover:bg-bg-elevated/40">
      <td className="p-3 text-left">
        <Link
          href={`/token/${bag.tokenAddress}`}
          className="font-semibold text-accent-amber hover:underline"
        >
          {formatSymbol(bag.symbol)}
        </Link>
        <div className="font-numeric text-[10px] text-text-muted">
          {shortAddress(bag.tokenAddress)}
        </div>
      </td>
      <td className="p-3 font-numeric">{formatTokenAmount(bag.balance)}</td>
      <td className="p-3 font-numeric">{formatPriceUsd(bag.priceUsd)}</td>
      <td className="p-3 font-numeric font-semibold text-text-primary">
        {formatUsd(bag.valueUsd)}
      </td>
      <td
        className={`p-3 font-numeric ${
          bag.priceChange24hPct === null
            ? "text-text-secondary"
            : bag.priceChange24hPct >= 0
              ? "text-status-thriving"
              : "text-status-dead"
        }`}
      >
        {formatPct(bag.priceChange24hPct, { signed: true })}
      </td>
      <td className="p-3 font-numeric">{formatUsd(bag.reserveUsd)}</td>
      <td className="p-3 text-left">
        <span
          className={`inline-block border px-1.5 py-0.5 font-numeric text-[10px] uppercase ${statusTone}`}
        >
          {bag.status}
        </span>
      </td>
    </tr>
  );
}
