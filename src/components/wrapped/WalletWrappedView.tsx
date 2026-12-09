"use client";

import Link from "next/link";
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  ExternalLink,
  Medal,
  Swords,
  Target,
} from "lucide-react";
import type {
  FeaturedTradeChartReceipt,
  MatchedTokenTradeSummary,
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
  formatSignedUsd,
  formatSymbol,
  formatUsd,
  shortAddress,
} from "../Formatters";
import { ShareCardPreview } from "../ShareCardPreview";
import { ProPriceChart, preciseUsd } from "../charts/ProPriceChart";
import { SolBenchmarkChart } from "../charts/SolBenchmarkChart";
import { FieldAvatar } from "../visualizer/TokenTradersArena";
import {
  battleStatus,
  WalletJourneyVisualizer,
} from "../visualizer/WalletJourneyVisualizer";
import {
  buildWalletWrappedPath,
  removeRecentWallet,
  saveRecentWallet,
  useRecentWallets,
  WalletLookupHero,
} from "../wallet/WalletLookupHero";

const rank: Record<TrenchGrade, { label: string; halo: string }> = {
  S: {
    label: "Field Marshal",
    halo: "border-amber-300 text-amber-200 shadow-[0_0_35px_#fbbf2470,0_0_15px_#34d39955]",
  },
  A: {
    label: "Trench Veteran",
    halo: "border-emerald-300 text-emerald-200 shadow-[0_0_30px_#34d39966]",
  },
  B: {
    label: "Frontline Scout",
    halo: "border-cyan-300 text-cyan-200 shadow-[0_0_30px_#22d3ee66]",
  },
  C: {
    label: "Shellshocked",
    halo: "border-amber-300 text-amber-200 shadow-[0_0_30px_#fbbf2466]",
  },
  D: {
    label: "Cannon Fodder",
    halo: "border-red-400 text-red-200 shadow-[0_0_30px_#f8717166]",
  },
  KIA: {
    label: "KIA",
    halo: "border-rose-500 text-rose-200 shadow-[0_0_30px_#f43f5e70]",
  },
};
const periods = [
  ["daily", "1D"],
  ["weekly", "1W"],
  ["monthly", "1M"],
] as const;
const panel =
  "min-w-0 rounded-2xl border border-slate-700/70 bg-[#0b111b] p-4 sm:p-5";

function returnDelta(wallet: number | null, sol: number | null) {
  if (wallet == null || sol == null) return "—";
  const delta = wallet - sol;
  return `${delta > 0 ? "+" : ""}${delta.toFixed(1)} pp`;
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
  const pinned = useRecentWallets().some(
    (wallet) => wallet.address === walletAddress,
  );
  const identity = data?.x4o2Identity;
  const name = identity?.handle
    ? `@${identity.handle.replace(/^@/, "")}`
    : shortAddress(walletAddress, 6, 5);
  const stats = data?.periodStats;
  const grade = data?.analystKeyAvailable ? data.archetype.grade : null;
  const medal = grade ? rank[grade] : null;
  const pagePath = buildWalletWrappedPath(walletAddress, period);
  const imagePath = `/api/og/wallet/${walletAddress}?period=${period}`;
  const profileLink = identity?.profileUrl;
  const pumpXHandle =
    identity?.source === "pump"
      ? /^X: @([A-Za-z0-9_]{1,15})$/.exec(identity.thesis ?? "")?.[1]
      : null;
  const xLink = pumpXHandle
    ? `https://x.com/${pumpXHandle}`
    : profileLink &&
        /^https:\/\/(?:www\.)?(?:x\.com|twitter\.com)\//i.test(profileLink)
      ? profileLink
      : null;

  return (
    <div className="min-w-0 space-y-5 pb-8">
      <section
        className="relative isolate min-w-0 overflow-hidden rounded-3xl border border-slate-700 bg-[#070a10]"
        aria-label="Trench Commander Profile"
      >
        <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-72 bg-[url('/art/trench-command-bunker.webp')] bg-cover bg-center">
          {identity?.bannerUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={identity.bannerUrl}
              alt=""
              referrerPolicy="no-referrer"
              className="absolute inset-0 size-full object-cover"
              key={identity.bannerUrl}
              onError={(event) => {
                event.currentTarget.hidden = true;
              }}
            />
          )}
          <div className="absolute inset-0 bg-[linear-gradient(90deg,#070a10d1,#070a1020),linear-gradient(0deg,#070a10,transparent)]" />
        </div>
        <div className="space-y-5 px-4 pt-14 pb-4 sm:px-7 sm:pt-20 sm:pb-6">
          <div className="flex min-w-0 flex-wrap items-end justify-between gap-4">
            <div className="flex min-w-0 items-center gap-4">
              <FieldAvatar
                url={identity?.avatarUrl}
                name={name}
                className={`size-16 border-[3px] text-xl sm:size-24 sm:text-3xl ${medal?.halo ?? "border-slate-500"}`}
              />
              <div className="min-w-0">
                {medal && (
                  <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-slate-400/55 bg-black/75 px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-slate-100">
                    <Medal size={14} /> {grade} · {medal.label}
                  </span>
                )}
                <h1 className="mt-1 break-all font-display text-3xl font-bold leading-tight text-white sm:text-5xl">
                  {name}
                </h1>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-300">
                  {identity && (
                    <span className="rounded-full border border-emerald-400/45 bg-emerald-950/80 px-2 py-0.5 text-emerald-200">
                      {identity.source === "pump" ? "pump.fun" : "fomo"}
                    </span>
                  )}
                  {identity?.followersCount != null && (
                    <span>
                      {formatCount(identity.followersCount)} followers
                    </span>
                  )}
                  {xLink && (
                    <a
                      className="inline-flex items-center gap-1 hover:text-emerald-200"
                      href={xLink}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      X <ExternalLink size={11} />
                    </a>
                  )}
                  {profileLink && profileLink !== xLink && (
                    <a
                      className="inline-flex items-center gap-1 hover:text-emerald-200"
                      href={profileLink}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Profile <ExternalLink size={11} />
                    </a>
                  )}
                </div>
              </div>
            </div>
            <CoinGeckoAttribution variant="compact" />
          </div>
          <div className="max-w-3xl space-y-1 text-sm text-slate-200">
            {identity?.bio && <p className="break-words">{identity.bio}</p>}
            {identity?.thesis &&
              !pumpXHandle &&
              identity.thesis !== identity.bio && (
                <p className="break-words text-slate-300">{identity.thesis}</p>
              )}
            {!identity?.bio && !identity?.thesis && grade && (
              <p>{data?.archetype.tagline}</p>
            )}
            <a
              href={`https://solscan.io/account/${walletAddress}`}
              title={walletAddress}
              className="inline-flex items-center gap-1 break-all font-numeric text-xs text-slate-400 hover:text-emerald-200"
              target="_blank"
              rel="noopener noreferrer"
            >
              {shortAddress(walletAddress, 8, 6)} on Solscan{" "}
              <ExternalLink className="shrink-0" size={11} />
            </a>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <nav
              aria-label="Wallet time period"
              className="flex gap-1 rounded-lg border border-slate-700 bg-black/40 p-1"
            >
              {periods.map(([value, label]) => (
                <Link
                  key={value}
                  href={buildWalletWrappedPath(walletAddress, value)}
                  prefetch={false}
                  aria-current={period === value ? "page" : undefined}
                  className="rounded px-3 py-1.5 font-numeric text-xs text-slate-300 hover:text-white aria-[current=page]:bg-emerald-400/20 aria-[current=page]:text-emerald-200"
                >
                  {label}
                </Link>
              ))}
            </nav>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={pinned}
                onClick={() =>
                  pinned
                    ? removeRecentWallet(walletAddress)
                    : saveRecentWallet(
                        walletAddress,
                        identity ? name : undefined,
                      )
                }
                className="inline-flex items-center gap-1.5 border border-border-strong bg-bg-recessed px-2.5 py-1 font-numeric text-[11px] text-slate-200 hover:border-emerald-400"
              >
                {pinned ? <BookmarkCheck size={14} /> : <Bookmark size={14} />}{" "}
                {pinned ? "Pinned" : "Pin Wallet"}
              </button>
              <CopyButton
                text={`https://dayinthetrenches.xyz${imagePath}`}
                label="Copy Share Card Link"
              />
              {data?.analystKeyAvailable && data.xShareText && (
                <CopyButton text={data.xShareText} label="Copy X Share Text" />
              )}
            </div>
          </div>
          {data?.analystKeyAvailable && stats && (
            <dl className="grid min-w-0 grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-700/70 bg-slate-700/70 sm:grid-cols-3 xl:grid-cols-6">
              {[
                [
                  "All-Time Realized PnL",
                  formatSignedUsd(data.allTimePnl.totalRealizedPnlUsd),
                ],
                ["Period Matched PnL", formatSignedUsd(stats.matchedPnlUsd)],
                ["Portfolio Value", formatUsd(data.portfolio.totalValueUsd)],
                ["Win Rate", formatPct(stats.winRatePct)],
                [
                  "Survival Rate",
                  formatPct(stats.survivalExposure.survivalRatePct),
                ],
                [
                  "vs SOL Benchmark",
                  returnDelta(
                    stats.matchedReturnPct,
                    stats.solBenchmarkReturnPct,
                  ),
                ],
              ].map(([label, value]) => (
                <div key={label} className="min-w-0 bg-[#0c131d] p-3">
                  <dt className="text-[11px] uppercase tracking-wide text-slate-400">
                    {label}
                  </dt>
                  <dd className="mt-1 break-words font-numeric text-sm font-bold text-white">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </section>

      {data?.analystKeyAvailable && stats ? (
        <>
          <WalletJourneyVisualizer
            key={pagePath}
            summaries={stats.tokenSummaries}
          />
          <TokenBattles
            summaries={stats.tokenSummaries}
            bags={data.portfolio.bags}
          />
          <div className="grid min-w-0 gap-5 lg:grid-cols-2">
            <Receipt
              title={
                stats.bestTrade || !data.bestTradeChart
                  ? "Best Hit"
                  : "Featured Execution"
              }
              chart={data.bestTradeChart}
              summary={
                stats.bestTrade ??
                stats.tokenSummaries.find(
                  (token) =>
                    token.tokenAddress === data.bestTradeChart?.tokenAddress,
                ) ??
                null
              }
            />
            <Receipt
              title="Worst Crater"
              chart={data.worstTradeChart}
              summary={stats.worstTrade}
            />
          </div>
          <SolBenchmarkChart
            solChart={data.solChart}
            walletReturnPct={stats.matchedReturnPct}
            periodLabel={stats.windowLabel}
          />
          <ShareCardPreview
            title="Wallet Trench Wrapped Card"
            subtitle={`${name} · ${stats.windowLabel} · ${formatDateUtc(data.asOfIso)}`}
            imagePath={imagePath}
            pagePath={pagePath}
            xShareText={data.xShareText}
          />
          <details className={panel}>
            <summary className="cursor-pointer text-sm font-semibold text-slate-100">
              Methodology &amp; Data Coverage
            </summary>
            <p className="mt-3 text-xs leading-relaxed text-slate-300">
              {data.archetype.reason} {data.archetype.ruleSummary}
            </p>
            <ul className="mt-3 list-inside list-disc space-y-1.5 text-xs leading-relaxed text-slate-300">
              <li>
                The trail adds the selected period’s matched PnL by token at its
                last trade. Portfolio value comes from the reported holdings
                snapshot.
              </li>
              <li>
                SOL delta compares the matched return with the SOL return over
                the selected period in percentage points.
              </li>
              {data.caveats.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </details>
        </>
      ) : (
        <>
          <section className={panel}>
            <h2 className="font-display text-xl font-bold text-white">
              Wallet telemetry unavailable
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              This dossier needs CoinGecko Analyst wallet trades, holdings and
              PnL.
            </p>
            {data?.caveats.map((line) => (
              <p key={line} className="mt-2 text-xs text-slate-400">
                {line}
              </p>
            ))}
          </section>
        </>
      )}
      <details className={panel}>
        <summary className="cursor-pointer text-sm font-semibold text-slate-100">
          Inspect Another Wallet
        </summary>
        <div className="mt-3">
          <WalletLookupHero period={period} compact />
        </div>
      </details>
      <CoinGeckoAttribution variant="inline" />
    </div>
  );
}

function TokenBattles({
  summaries,
  bags,
}: {
  summaries: MatchedTokenTradeSummary[];
  bags: WalletBagItem[];
}) {
  const traded = new Map(summaries.map((token) => [token.tokenAddress, token]));
  const holdings = new Map(bags.map((bag) => [bag.tokenAddress, bag]));
  const tokens = [...new Set([...traded.keys(), ...holdings.keys()])]
    .map((address) => {
      const trade = traded.get(address);
      const bag = holdings.get(address);
      const status = trade ? battleStatus(trade) : "Unknown";
      const survival =
        bag?.verdict === "rug"
          ? "Rug"
          : bag?.status === "dead"
            ? "Dead"
            : bag?.status === "thin"
              ? "Thin"
              : bag?.status === "active" || bag?.status === "major"
                ? "Alive"
                : status;
      return {
        address,
        symbol: trade?.symbol ?? bag?.symbol ?? shortAddress(address),
        imageUrl: trade?.imageUrl ?? bag?.imageUrl,
        held: bag?.valueUsd ?? null,
        volume: trade ? trade.buyUsd + trade.sellUsd : null,
        pnl: trade?.matchedPnlUsd ?? null,
        survival,
        sizeBasis: Math.max(
          bag?.valueUsd ?? 0,
          trade ? trade.buyUsd + trade.sellUsd : 0,
        ),
      };
    })
    .sort((a, b) => b.sizeBasis - a.sizeBasis);
  const max = Math.log1p(tokens[0]?.sizeBasis ?? 0) || 1;
  const survivalStyle: Record<string, string> = {
    Alive: "ring-emerald-400/80 text-emerald-200",
    Thin: "ring-amber-400/80 text-amber-200",
    Dead: "ring-rose-400/80 text-rose-200",
    Rug: "ring-rose-500/80 text-rose-200",
    Unknown: "ring-slate-400/65 text-slate-300",
  };

  return (
    <section className={panel}>
      <h2 className="flex items-center gap-2 font-display text-2xl font-bold text-white">
        <Swords className="shrink-0 text-emerald-300" size={19} /> Token Battles
        Constellation
      </h2>
      <p className="mt-1 text-xs text-slate-400">
        Bubble size follows the larger of holdings value and period trade
        volume.
      </p>
      {tokens.length > 0 ? (
        <ul className="mt-4 grid max-h-[460px] grid-cols-2 gap-2 overflow-auto p-1 min-[420px]:grid-cols-3 md:grid-cols-5 xl:grid-cols-7">
          {tokens.map((token) => {
            const size =
              30 + Math.round((31 * Math.log1p(token.sizeBasis)) / max);
            return (
              <li key={token.address} className="min-w-0">
                <Link
                  href={`/token/${token.address}`}
                  prefetch={false}
                  className="flex h-full min-w-0 flex-col items-center gap-1.5 rounded-lg border border-slate-700/60 bg-[#080d14] px-1.5 py-3 text-center hover:border-emerald-300/70"
                >
                  <span className="grid size-16 place-items-center">
                    <FieldAvatar
                      name={token.symbol}
                      url={token.imageUrl}
                      className={`text-xs ring-2 ${survivalStyle[token.survival]}`}
                      styleSize={size}
                    />
                  </span>
                  <span
                    className="w-full truncate text-xs font-semibold text-white"
                    title={formatSymbol(token.symbol)}
                  >
                    {formatSymbol(token.symbol)}
                  </span>
                  <span
                    className={`text-[10px] font-semibold ${survivalStyle[token.survival]}`}
                  >
                    {token.survival}
                  </span>
                  {token.held != null && (
                    <span className="font-numeric text-[10px] text-slate-300">
                      {formatUsd(token.held)} held
                    </span>
                  )}
                  {token.volume != null && (
                    <span className="font-numeric text-[10px] text-slate-400">
                      {formatUsd(token.volume)} traded
                    </span>
                  )}
                  {token.pnl != null && (
                    <span
                      className={`font-numeric text-[10px] ${token.pnl > 0 ? "text-emerald-300" : token.pnl < 0 ? "text-rose-300" : "text-slate-300"}`}
                    >
                      {formatSignedUsd(token.pnl)} PnL
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-slate-400">
          No holdings or token trades were reported.
        </p>
      )}
    </section>
  );
}

function Receipt({
  title,
  summary,
  chart,
}: {
  title: string;
  summary: MatchedTokenTradeSummary | null;
  chart: FeaturedTradeChartReceipt | null;
}) {
  const rival = chart?.topTraderComparison;
  return (
    <section className={panel}>
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-display text-2xl font-bold text-white">
          <Target
            className={
              title === "Best Hit" ? "text-emerald-300" : "text-rose-300"
            }
            size={17}
          />{" "}
          {title}
        </h2>
        {summary && (
          <Link
            href={`/token/${summary.tokenAddress}`}
            prefetch={false}
            className="inline-flex items-center gap-1 break-all text-xs text-emerald-300 hover:underline"
          >
            {formatSymbol(summary.symbol)}{" "}
            <ArrowRight className="shrink-0" size={13} />
          </Link>
        )}
      </header>
      {summary ? (
        <>
          <dl className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {[
              ["Matched PnL", formatSignedUsd(summary.matchedPnlUsd)],
              ["Buys / Sells", `${summary.buyCount} / ${summary.sellCount}`],
              [
                "Avg Entry / Exit",
                `${preciseUsd(summary.avgBuyPriceUsd)} / ${preciseUsd(summary.avgSellPriceUsd)}`,
              ],
            ].map(([label, value]) => (
              <div key={label} className="min-w-0 rounded-lg bg-[#070a10] p-2">
                <dt className="text-[11px] text-slate-400">{label}</dt>
                <dd className="mt-1 break-words font-numeric text-xs font-semibold text-white">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          <ProPriceChart
            title={`${formatSymbol(summary.symbol)} Execution Chart`}
            height={250}
            dailyOhlcv={chart?.timeframe === "day" ? chart.candles : []}
            hourlyOhlcv={chart?.timeframe === "hour" ? chart.candles : []}
            markers={chart?.walletMarkers ?? summary.markers}
            avgBuyPriceUsd={chart?.avgBuyPriceUsd ?? summary.avgBuyPriceUsd}
            avgSellPriceUsd={chart?.avgSellPriceUsd ?? summary.avgSellPriceUsd}
          />
          <div className="mt-3 rounded-lg border border-slate-700 p-2.5 text-xs text-slate-400">
            {rival ? (
              <>
                <Link
                  href={`/wallet/${rival.address}`}
                  prefetch={false}
                  className="font-semibold text-amber-200 hover:underline"
                >
                  Top Rival · {shortAddress(rival.address)}
                </Link>
                <p className="mt-1 font-numeric">
                  Realized {formatSignedUsd(rival.realizedPnlUsd)} ·{" "}
                  {rival.totalBuyCount} buys / {rival.totalSellCount} sells
                  {rival.isZeroBuyInsider && " · Zero-buy seller"}
                </p>
                <p className="mt-1 font-numeric">
                  Avg entry {preciseUsd(rival.avgBuyPriceUsd)} · Avg exit{" "}
                  {preciseUsd(rival.avgSellPriceUsd)}
                </p>
              </>
            ) : (
              "Top rival comparison unavailable."
            )}
          </div>
        </>
      ) : (
        <p className="text-sm text-slate-400">
          No matched trade qualified for this receipt during the selected
          period.
        </p>
      )}
    </section>
  );
}
