"use client";

import Link from "next/link";
import {
  ArrowRight,
  Bot,
  ExternalLink,
  Medal,
  ShieldAlert,
  Skull,
  Trophy,
} from "lucide-react";
import { useState } from "react";
import type {
  MarketWrappedData,
  TraderBoardRow,
  TraderBoardSnapshot,
  WrappedPeriod,
} from "@/lib/contracts";
import { CoinGeckoAttribution } from "../CoinGeckoAttribution";
import {
  formatCount,
  formatDateUtc,
  formatSignedUsd,
  formatSymbol,
  formatUsd,
  sanitizeDisplayText,
  shortAddress,
} from "../Formatters";
import { ShareCardPreview } from "../ShareCardPreview";
import { TrenchAvatar } from "../SiteHeader";
import { WalletLookupHero, buildWalletWrappedPath } from "../wallet/WalletLookupHero";

const PERIODS: ReadonlyArray<{ id: WrappedPeriod; label: string }> = [
  { id: "daily", label: "1D" },
  { id: "weekly", label: "1W" },
  { id: "monthly", label: "1M" },
];

type InsiderMode = "show" | "hide" | "only";

const INSIDER_MODES: ReadonlyArray<{ id: InsiderMode; label: string }> = [
  { id: "show", label: "Reveal Insiders" },
  { id: "hide", label: "Hide Insiders" },
  { id: "only", label: "Insiders Only" },
];

/** Loss shown on the casualties side: realized, or unrealized when realized is non-negative. */
function displayPnl(row: TraderBoardRow, kind: "winners" | "losers"): {
  value: number;
  unrealized: boolean;
} {
  const useUnrealized =
    kind === "losers" &&
    row.realizedPnlUsd >= 0 &&
    row.unrealizedPnlUsd !== null &&
    row.unrealizedPnlUsd < 0;
  return {
    value: useUnrealized ? (row.unrealizedPnlUsd as number) : row.realizedPnlUsd,
    unrealized: useUnrealized,
  };
}

function rankMedal(rank: number, kind: "winners" | "losers") {
  if (kind === "losers") {
    return { label: "CASUALTY", className: "border-accent-crimson/50 bg-accent-crimson/10 text-accent-crimson" };
  }
  if (rank <= 3) {
    return { label: "FIELD MARSHAL", className: "border-accent-amber/60 bg-accent-amber/15 text-accent-amber" };
  }
  if (rank <= 10) {
    return { label: "VETERAN", className: "border-accent-emerald/50 bg-accent-emerald/10 text-accent-emerald" };
  }
  return { label: "SCOUT", className: "border-white/15 bg-white/[0.04] text-text-secondary" };
}

export function TraderBoardView({
  boards,
  sampleWallets,
}: {
  boards: Record<WrappedPeriod, TraderBoardSnapshot | null>;
  sampleWallets: MarketWrappedData["sampleWallets"];
}) {
  const [period, setPeriod] = useState<WrappedPeriod>("weekly");
  const [hideBots, setHideBots] = useState(true);
  const [insiderMode, setInsiderMode] = useState<InsiderMode>("show");
  const [tab, setTab] = useState<"winners" | "losers">("winners");

  const board = boards[period];

  const filterRows = (rows: TraderBoardRow[]) =>
    rows.filter((row) => {
      if (hideBots && row.isSuspectedBot) return false;
      if (insiderMode === "hide" && row.isZeroBuyInsider) return false;
      if (insiderMode === "only" && !row.isZeroBuyInsider) return false;
      return true;
    });

  const winners = board ? filterRows(board.winners) : [];
  const losers = board ? filterRows(board.losers) : [];

  const stats = [
    { label: "Seed Tokens", value: formatCount(board?.seedTokenCount), tone: "text-text-primary" },
    {
      label: "Verified Wallets",
      value: formatCount(board?.candidateWalletCount),
      tone: "text-accent-emerald",
      title: "Candidate wallets pulled from CoinGecko top_traders",
    },
    { label: "Filtered Bots", value: formatCount(board?.filteredBotCount), tone: "text-text-secondary" },
    { label: "Zero-Buy Insiders", value: formatCount(board?.insiderCount), tone: "text-accent-amber" },
  ];

  return (
    <div className="space-y-6">
      {/* Command bunker hero */}
      <section className="relative isolate overflow-hidden rounded-2xl border border-white/[0.08]">
        <div aria-hidden="true" className="absolute inset-0 -z-10">
          <div
            className="absolute inset-0 bg-cover bg-center"
            style={{ backgroundImage: "url(/art/trench-command-bunker.webp)" }}
          />
          <div className="absolute inset-0 bg-gradient-to-r from-bg-canvas/95 via-bg-canvas/75 to-bg-canvas/35" />
          <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-bg-canvas to-transparent" />
        </div>

        <div className="space-y-5 p-4 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-accent-emerald/40 bg-accent-emerald/10 px-2.5 py-0.5 font-numeric text-[10px] font-semibold uppercase tracking-[0.16em] text-accent-emerald">
                <span className="telemetry-pulse size-1.5 rounded-full bg-accent-emerald" aria-hidden="true" />
                Trench Command Board
              </span>
              <h1 className="font-display text-3xl font-bold uppercase leading-none tracking-wide text-text-primary sm:text-5xl">
                Best &amp; Worst Solana Trench Traders
              </h1>
              <p className="max-w-xl text-sm text-text-secondary">
                Realized PnL across tracked launchpad tokens from CoinGecko{" "}
                <code className="font-numeric text-accent-amber">top_traders</code>. Tap a dog tag to
                track that soldier&apos;s journey.
              </p>
            </div>
            <nav
              aria-label="Trader board period"
              className="glass-hud flex rounded-xl p-1"
            >
              {PERIODS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={period === p.id}
                  onClick={() => setPeriod(p.id)}
                  className={`rounded-lg px-3.5 py-1.5 font-numeric text-xs font-semibold transition-colors ${
                    period === p.id
                      ? "bg-accent-emerald text-bg-canvas"
                      : "text-text-secondary hover:text-text-primary"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </nav>
          </div>

          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {stats.map((s) => (
              <div key={s.label} title={s.title} className="glass-hud min-w-0 rounded-xl px-3 py-2.5">
                <dt className="truncate font-numeric text-[9px] uppercase tracking-[0.14em] text-text-muted">
                  {s.label}
                </dt>
                <dd className={`font-display text-2xl font-bold tabular-nums ${s.tone}`}>{s.value}</dd>
              </div>
            ))}
          </dl>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <div role="group" aria-label="Zero-buy insiders" className="glass-hud flex rounded-lg p-0.5">
                {INSIDER_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={insiderMode === m.id}
                    onClick={() => setInsiderMode(m.id)}
                    className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                      insiderMode === m.id
                        ? "bg-accent-amber/20 text-accent-amber"
                        : "text-text-secondary hover:text-text-primary"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                aria-pressed={hideBots}
                onClick={() => setHideBots((v) => !v)}
                className={`glass-hud inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                  hideBots ? "text-text-primary" : "text-text-muted"
                }`}
              >
                <Bot className="size-3.5" aria-hidden="true" />
                {hideBots ? "Bots hidden" : "Bots shown"}
              </button>
            </div>
            {board ? (
              <span className="font-numeric text-[10px] text-text-muted">
                As of {formatDateUtc(board.asOfIso, { includeTime: true })}
              </span>
            ) : null}
          </div>
        </div>
      </section>

      {!board ? (
        <section className="glass-panel space-y-4 rounded-2xl p-5">
          <div className="rounded-xl border border-accent-amber/40 bg-accent-amber-soft p-4">
            <h2 className="font-display text-lg font-bold uppercase text-accent-amber">
              Command Board Awaiting Synced CoinGecko Top Traders
            </h2>
            <p className="mt-1 text-sm text-text-secondary">
              No <span className="font-numeric text-text-primary">{period}</span> trader snapshot is
              cached yet. You can still inspect any Solana wallet below.
            </p>
          </div>
          <WalletLookupHero period={period} sampleWallets={sampleWallets} />
        </section>
      ) : (
        <>
          <p className="text-xs text-text-muted">{sanitizeDisplayText(board.scopeDescription)}</p>

          {/* Mobile tab switcher */}
          <div role="tablist" aria-label="Board side" className="glass-hud flex rounded-xl p-1 xl:hidden">
            {(
              [
                { id: "winners", label: "Commanders", icon: Trophy, count: winners.length },
                { id: "losers", label: "Casualties", icon: Skull, count: losers.length },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                role="tab"
                type="button"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold uppercase tracking-wider transition-colors ${
                  tab === t.id
                    ? t.id === "winners"
                      ? "bg-accent-emerald/15 text-accent-emerald"
                      : "bg-accent-crimson/15 text-accent-crimson"
                    : "text-text-secondary"
                }`}
              >
                <t.icon className="size-3.5" aria-hidden="true" />
                {t.label}
                <span className="font-numeric text-[10px] opacity-70">{t.count}</span>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            <div className={tab === "winners" ? "block" : "hidden xl:block"}>
              <DogTagColumn
                title="Commanders"
                subtitle="Top realized winners"
                kind="winners"
                period={period}
                rows={winners}
              />
            </div>
            <div className={tab === "losers" ? "block" : "hidden xl:block"}>
              <DogTagColumn
                title="Casualties"
                subtitle="Biggest drawdowns"
                kind="losers"
                period={period}
                rows={losers}
              />
            </div>
          </div>
        </>
      )}

      <ShareCardPreview
        title={`${period.toUpperCase()} Trader Leaderboard Card`}
        subtitle={board?.windowLabel ?? "Solana Best & Worst Trench Traders · CoinGecko"}
        imagePath={`/api/og/traders/${period}`}
        pagePath="/traders"
      />

      <CoinGeckoAttribution variant="inline" className="rounded-xl border border-white/[0.06]" />
    </div>
  );
}

function DogTagColumn({
  title,
  subtitle,
  kind,
  period,
  rows,
}: {
  title: string;
  subtitle: string;
  kind: "winners" | "losers";
  period: WrappedPeriod;
  rows: TraderBoardRow[];
}) {
  const isWinners = kind === "winners";
  const Icon = isWinners ? Trophy : Skull;
  const maxAbs = Math.max(1, ...rows.map((r) => Math.abs(displayPnl(r, kind).value)));

  return (
    <section aria-label={title} className="min-w-0 space-y-2.5">
      <header className="flex items-end justify-between gap-2 px-1">
        <h2
          className={`flex items-center gap-2 font-display text-xl font-bold uppercase tracking-wide ${
            isWinners ? "text-accent-emerald text-glow-emerald" : "text-accent-crimson text-glow-crimson"
          }`}
        >
          <Icon className="size-4" aria-hidden="true" />
          {title}
          <span className="font-sans text-[11px] font-medium normal-case tracking-normal text-text-muted">
            {subtitle}
          </span>
        </h2>
        <span className="font-numeric text-[10px] text-text-muted">{rows.length} shown</span>
      </header>

      {rows.length === 0 ? (
        <p className="glass-panel rounded-2xl p-5 text-xs text-text-secondary">
          No wallets match the active filters.
        </p>
      ) : (
        <ol className="space-y-2">
          {rows.map((row) => (
            <li key={`${kind}-${row.walletAddress}`}>
              <DogTagCard row={row} kind={kind} period={period} maxAbs={maxAbs} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function DogTagCard({
  row,
  kind,
  period,
  maxAbs,
}: {
  row: TraderBoardRow;
  kind: "winners" | "losers";
  period: WrappedPeriod;
  maxAbs: number;
}) {
  const isWinners = kind === "winners";
  const id = row.x4o2Identity;
  const handle = id ? `@${sanitizeDisplayText(id.handle)}` : shortAddress(row.walletAddress, 4, 4);
  const medal = rankMedal(row.rank, kind);
  const pnl = displayPnl(row, kind);
  const positive = pnl.value >= 0;
  const powerPct = Math.max(3, (Math.abs(pnl.value) / maxAbs) * 100);
  const trades = row.buyCount + row.sellCount;
  const buyPct = trades > 0 ? (row.buyCount / trades) * 100 : 50;
  const tokenSymbol = isWinners ? row.bestTokenSymbol : (row.worstTokenSymbol ?? row.bestTokenSymbol);
  const tokenAddress = isWinners ? row.bestTokenAddress : (row.worstTokenAddress ?? row.bestTokenAddress);
  const halo =
    !isWinners
      ? "ring-accent-crimson/70 shadow-[0_0_16px_-2px_rgba(255,77,94,0.6)]"
      : row.rank <= 3
        ? "ring-accent-amber/80 shadow-[0_0_18px_-2px_rgba(245,165,36,0.7)]"
        : "ring-accent-emerald/60 shadow-[0_0_14px_-3px_rgba(47,227,154,0.6)]";

  return (
    <article
      className={`glass-panel relative min-w-0 overflow-hidden rounded-2xl border p-3 transition-colors sm:p-3.5 ${
        isWinners ? "border-accent-emerald/15 hover:border-accent-emerald/40" : "border-accent-crimson/15 hover:border-accent-crimson/40"
      }`}
    >
      {/* Dog tag chain notch */}
      <span
        aria-hidden="true"
        className="absolute left-2 top-2 size-1.5 rounded-full border border-white/25 bg-bg-canvas"
      />
      <div className="flex min-w-0 items-start gap-3">
        <div className="relative shrink-0">
          <TrenchAvatar
            src={id?.avatarUrl}
            label={handle}
            className={`size-12 ring-2 ${halo}`}
            textClassName="text-sm"
          />
          <span className="absolute -bottom-1 -right-1 rounded-full border border-white/20 bg-bg-canvas px-1 font-numeric text-[9px] font-bold text-text-primary">
            #{row.rank}
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-1">
            <Link
              href={buildWalletWrappedPath(row.walletAddress, period)}
              prefetch={false}
              className="min-w-0 max-w-full truncate text-sm font-bold text-text-primary hover:text-accent-amber"
            >
              {handle}
            </Link>
            {id ? (
              <span
                className={`rounded px-1 font-numeric text-[8px] font-bold uppercase ${
                  id.source === "pump"
                    ? "bg-accent-emerald/15 text-accent-emerald"
                    : "bg-status-surviving/15 text-status-surviving"
                }`}
              >
                {id.source === "pump" ? "pump.fun" : "fomo"}
              </span>
            ) : null}
            <span
              className={`inline-flex items-center gap-0.5 rounded border px-1 font-numeric text-[8px] font-bold tracking-wider ${medal.className}`}
            >
              <Medal className="size-2.5" aria-hidden="true" />
              {medal.label}
            </span>
          </div>
          <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 font-numeric text-[10px] text-text-muted">
            <span>{shortAddress(row.walletAddress, 4, 4)}</span>
            <span>{row.tokensTraded} tokens</span>
            <span>{formatUsd(row.totalVolumeUsd)} vol</span>
            <a
              href={`https://solscan.io/account/${row.walletAddress}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Inspect ${row.walletAddress} on Solscan`}
              className="hover:text-accent-amber"
            >
              <ExternalLink className="size-3" aria-hidden="true" />
            </a>
          </div>
        </div>

        <div className="shrink-0 text-right">
          <div
            className={`font-display text-xl font-bold tabular-nums leading-none sm:text-2xl ${
              positive ? "text-accent-emerald text-glow-emerald" : "text-accent-crimson text-glow-crimson"
            }`}
          >
            {formatSignedUsd(pnl.value)}
          </div>
          <div className="mt-0.5 font-numeric text-[9px] uppercase text-text-muted">
            {pnl.unrealized ? "unrealized" : "realized"}
          </div>
        </div>
      </div>

      {/* PnL power bar */}
      <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/[0.06]" aria-hidden="true">
        <div
          className={`h-full rounded-full ${positive ? "bg-accent-emerald" : "bg-accent-crimson"}`}
          style={{ width: `${powerPct}%` }}
        />
      </div>

      {/* Buy / sell ratio */}
      <div className="mt-2 flex items-center gap-2 font-numeric text-[9px] text-text-muted">
        <span className="w-12 text-accent-emerald">{row.buyCount} B</span>
        <div className="flex h-1 flex-1 overflow-hidden rounded-full bg-white/[0.06]" aria-hidden="true">
          <span className="h-full bg-accent-emerald/70" style={{ width: `${buyPct}%` }} />
          <span className="h-full bg-accent-crimson/70" style={{ width: `${100 - buyPct}%` }} />
        </div>
        <span className="w-12 text-right text-accent-crimson">{row.sellCount} S</span>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <Link
          href={`/token/${tokenAddress}`}
          prefetch={false}
          className="inline-flex max-w-full items-center gap-1 truncate rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] font-semibold text-text-primary hover:border-accent-amber/50 hover:text-accent-amber"
        >
          <span className="text-text-muted">{isWinners ? "Best" : "Worst"}</span>
          {formatSymbol(tokenSymbol)}
        </Link>
        {row.isZeroBuyInsider ? (
          <span
            title="Sold tokens with 0 recorded buys"
            className="inline-flex items-center gap-1 rounded-full border border-accent-amber/50 bg-accent-amber/10 px-2 py-0.5 font-numeric text-[9px] text-accent-amber"
          >
            <ShieldAlert className="size-2.5" aria-hidden="true" />
            0-BUY INSIDER
          </span>
        ) : null}
        {row.isSuspectedBot ? (
          <span
            title={row.botReason ?? "Automated / high-frequency pattern"}
            className="rounded-full border border-white/10 px-2 py-0.5 font-numeric text-[9px] text-text-muted"
          >
            BOT
          </span>
        ) : null}
        <Link
          href={buildWalletWrappedPath(row.walletAddress, period)}
          prefetch={false}
          className="ml-auto inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2.5 py-1 text-[11px] font-bold text-text-primary transition-colors hover:bg-accent-emerald hover:text-bg-canvas"
        >
          Track Journey
          <ArrowRight className="size-3" aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
