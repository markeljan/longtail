"use client";

import Link from "next/link";
import { ExternalLink, ShieldAlert, Skull, Trophy } from "lucide-react";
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
  shortAddress,
} from "../Formatters";
import { ShareCardPreview } from "../ShareCardPreview";
import { WalletLookupHero, buildWalletWrappedPath } from "../wallet/WalletLookupHero";

export function TraderBoardView({
  boards,
  sampleWallets,
}: {
  boards: Record<WrappedPeriod, TraderBoardSnapshot | null>;
  sampleWallets: MarketWrappedData["sampleWallets"];
}) {
  const [period, setPeriod] = useState<WrappedPeriod>("weekly");
  const [hideBots, setHideBots] = useState(true);
  const [insidersOnly, setInsidersOnly] = useState(false);

  const board = boards[period];

  const filterRows = (rows: TraderBoardRow[]) =>
    rows.filter((row) => {
      if (hideBots && row.isSuspectedBot) return false;
      if (insidersOnly && !row.isZeroBuyInsider) return false;
      return true;
    });

  const winners = board ? filterRows(board.winners) : [];
  const losers = board ? filterRows(board.losers) : [];

  return (
    <div className="space-y-8">
      <section className="border border-border-strong bg-bg-surface p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 space-y-2">
            <span className="dispatch-stamp text-accent-amber">
              TRADER LEADERBOARD
            </span>
            <h1 className="font-display text-4xl font-bold uppercase tracking-wide sm:text-5xl">
              Best &amp; Worst Solana Trench Traders
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-text-secondary">
              Aggregated realized PnL and volume across tracked Solana launchpad
              tokens from CoinGecko{" "}
              <code className="font-numeric text-accent-amber">/top_traders</code>
              . Click any wallet to open its full personal Trench Wrapped dossier.
            </p>
          </div>
          <CoinGeckoAttribution variant="compact" />
        </div>

        {/* Period switcher & filters */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border-hairline pt-4">
          <div
            role="group"
            aria-label="Trader board period"
            className="inline-flex border border-border-strong bg-bg-recessed p-0.5"
          >
            {(["daily", "weekly", "monthly"] as const).map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={period === p}
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 font-display text-xs font-bold uppercase tracking-[0.08em] transition-colors ${
                  period === p
                    ? "bg-accent-amber text-bg-canvas"
                    : "text-text-secondary hover:text-text-primary"
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="inline-flex cursor-pointer items-center gap-2 border border-border-strong bg-bg-recessed px-3 py-1.5 text-text-secondary hover:text-text-primary">
              <input
                type="checkbox"
                checked={hideBots}
                onChange={(e) => setHideBots(e.target.checked)}
                className="accent-accent-amber"
              />
              <span>Hide Suspected Bots</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 border border-border-strong bg-bg-recessed px-3 py-1.5 text-text-secondary hover:text-text-primary">
              <input
                type="checkbox"
                checked={insidersOnly}
                onChange={(e) => setInsidersOnly(e.target.checked)}
                className="accent-accent-amber"
              />
              <span>0-Buy Insiders Only</span>
            </label>
          </div>
        </div>
      </section>

      {!board ? (
        <section className="space-y-5 border border-border-strong bg-bg-surface p-6">
          <div className="border border-accent-amber/50 bg-accent-amber-soft p-4">
            <h2 className="font-display text-xl font-bold uppercase text-accent-amber">
              Trader Board Awaiting Synced CoinGecko Top Traders
            </h2>
            <p className="mt-1.5 text-sm text-text-secondary">
              No{" "}
              <span className="font-numeric text-text-primary">{period}</span>{" "}
              trader snapshot is cached yet. You can still inspect any Solana
              wallet live below or run a sync with a CoinGecko Analyst key.
            </p>
          </div>
          <WalletLookupHero
            period={period}
            sampleWallets={sampleWallets}
          />
        </section>
      ) : (
        <>
          {/* Scope Disclosure */}
          <section className="border border-border-hairline bg-bg-surface px-4 py-3 text-xs text-text-secondary sm:px-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>{board.scopeDescription}</span>
              <span className="font-numeric text-text-muted">
                As of {formatDateUtc(board.asOfIso, { includeTime: true })}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-3 font-numeric text-[11px] text-text-muted">
              <span>Seed tokens: {formatCount(board.seedTokenCount)}</span>
              <span>
                Candidate wallets: {formatCount(board.candidateWalletCount)}
              </span>
              <span>Bots filtered: {formatCount(board.filteredBotCount)}</span>
              <span>
                0-Buy insiders flagged: {formatCount(board.insiderCount)}
              </span>
            </div>
          </section>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <TraderTableSection
              title="Trench Legends (Best Realized PnL)"
              kind="winners"
              period={period}
              rows={winners}
            />
            <TraderTableSection
              title="Trench Casualties (Worst Observed Losses)"
              kind="losers"
              period={period}
              rows={losers}
            />
          </div>
        </>
      )}

      <ShareCardPreview
        title={`${period.toUpperCase()} Trader Leaderboard Card`}
        subtitle={
          board?.windowLabel ?? "Solana Best & Worst Trench Traders · CoinGecko"
        }
        imagePath={`/api/og/traders/${period}`}
        pagePath="/traders"
      />

      <CoinGeckoAttribution variant="inline" />
    </div>
  );
}

function TraderTableSection({
  title,
  kind,
  period,
  rows,
}: {
  title: string;
  kind: "winners" | "losers";
  period: WrappedPeriod;
  rows: TraderBoardRow[];
}) {
  const isWinners = kind === "winners";

  return (
    <section className="min-w-0 border border-border-strong bg-bg-surface">
      <div className="flex items-center justify-between gap-2 border-b border-border-hairline bg-bg-elevated px-4 py-3">
        <h2
          className={`flex items-center gap-2 font-display text-xl font-bold uppercase ${
            isWinners ? "text-status-thriving" : "text-status-dead"
          }`}
        >
          {isWinners ? (
            <Trophy className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Skull className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{title}</span>
        </h2>
        <span className="font-numeric text-xs text-text-muted">
          {rows.length} shown
        </span>
      </div>

      {rows.length === 0 ? (
        <p className="p-5 text-xs text-text-secondary">
          No wallets match the active filter criteria.
        </p>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-label={title}
          className="overflow-x-auto"
        >
          <table className="w-full min-w-[600px] text-right text-xs">
            <thead className="bg-bg-recessed font-numeric text-[11px] uppercase text-text-secondary">
              <tr>
                <th className="p-3 text-left">Rank / Wallet</th>
                <th className="p-3">
                  {isWinners ? "Realized PnL" : "Observed Loss"}
                </th>
                <th className="p-3">Volume</th>
                <th className="p-3">B / S</th>
                <th className="p-3 text-left">Featured Token</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-hairline">
              {rows.map((row) => {
                const tokenSymbol = isWinners
                  ? row.bestTokenSymbol
                  : (row.worstTokenSymbol ?? row.bestTokenSymbol);
                const tokenAddress = isWinners
                  ? row.bestTokenAddress
                  : (row.worstTokenAddress ?? row.bestTokenAddress);
                return (
                  <tr
                    key={`${kind}-${row.walletAddress}`}
                    className="hover:bg-bg-elevated/45"
                  >
                    <td className="p-3 text-left">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-numeric text-text-muted">
                          #{row.rank}
                        </span>
                        <Link
                          href={buildWalletWrappedPath(
                            row.walletAddress,
                            period,
                          )}
                          prefetch={false}
                          className="font-numeric font-semibold text-accent-amber hover:underline"
                        >
                          {row.x4o2Identity
                            ? `@${row.x4o2Identity.handle}`
                            : shortAddress(row.walletAddress, 5, 4)}
                        </Link>
                        {row.isZeroBuyInsider ? (
                          <span
                            title="Sold tokens with 0 recorded buys"
                            className="inline-flex items-center gap-1 border border-accent-amber/70 bg-accent-amber-soft px-1.5 py-0.5 font-numeric text-[10px] text-accent-amber"
                          >
                            <ShieldAlert className="h-2.5 w-2.5" aria-hidden="true" />
                            <span>0-BUY INSIDER</span>
                          </span>
                        ) : null}
                        {row.isSuspectedBot ? (
                          <span
                            title={row.botReason ?? "Automated / high-frequency pattern"}
                            className="border border-border-strong bg-bg-recessed px-1.5 py-0.5 font-numeric text-[10px] text-text-muted"
                          >
                            BOT
                          </span>
                        ) : null}
                        <a
                          href={`https://solscan.io/account/${row.walletAddress}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Inspect ${row.walletAddress} on Solscan`}
                          className="text-text-muted hover:text-accent-amber"
                        >
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      </div>
                      <div className="mt-0.5 font-numeric text-[10px] text-text-muted">
                        {shortAddress(row.walletAddress, 6, 4)} ·{" "}
                        {row.tokensTraded} tokens
                      </div>
                    </td>
                    {(() => {
                      const showUnrealized =
                        !isWinners &&
                        row.realizedPnlUsd >= 0 &&
                        row.unrealizedPnlUsd !== null &&
                        row.unrealizedPnlUsd < 0;
                      const displayPnl = showUnrealized
                        ? (row.unrealizedPnlUsd as number)
                        : row.realizedPnlUsd;
                      return (
                        <td
                          className={`p-3 font-numeric font-bold ${
                            displayPnl >= 0
                              ? "text-status-thriving"
                              : "text-status-dead"
                          }`}
                        >
                          <div>{formatSignedUsd(displayPnl)}</div>
                          {showUnrealized ? (
                            <div className="text-[10px] font-normal text-text-muted">
                              unrealized
                            </div>
                          ) : null}
                        </td>
                      );
                    })()}
                    <td className="p-3 font-numeric">
                      {formatUsd(row.totalVolumeUsd)}
                    </td>
                    <td className="p-3 font-numeric text-text-secondary">
                      {row.buyCount} / {row.sellCount}
                    </td>
                    <td className="p-3 text-left">
                      <Link
                        href={`/token/${tokenAddress}`}
                        className="font-semibold text-text-primary hover:text-accent-amber"
                      >
                        {formatSymbol(tokenSymbol)}
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
