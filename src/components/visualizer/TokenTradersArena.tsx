"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Crosshair, Radar } from "lucide-react";
import { CoinGeckoAttribution } from "../CoinGeckoAttribution";
import {
  formatCount,
  formatPct,
  formatSignedUsd,
  formatSymbol,
  formatUsd,
  shortAddress,
} from "../Formatters";
import { preciseUsd, ProPriceChart } from "../charts/ProPriceChart";
import type {
  OhlcvCandle,
  PoolTradeEntry,
  TokenPageData,
  TokenTopTraderEntry,
  TradeChartMarker,
  X4o2TraderIdentity,
} from "@/lib/contracts";

export function FieldAvatar({
  url,
  name,
  className = "",
  styleSize,
}: {
  url?: string | null;
  name: string;
  className?: string;
  styleSize?: number;
}) {
  return (
    <span
      className={`relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-[#111b29] font-numeric font-bold text-slate-200 ${className}`}
      style={styleSize ? { width: styleSize, height: styleSize } : undefined}
      aria-hidden="true"
    >
      {name.replace(/^[@$]/, "").slice(0, 2).toUpperCase() || "?"}
      {url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt=""
          referrerPolicy="no-referrer"
          decoding="async"
          className="absolute inset-0 size-full object-cover"
          onError={(event) => {
            event.currentTarget.hidden = true;
          }}
          key={url}
        />
      )}
    </span>
  );
}

const button =
  "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-600 bg-slate-950/80 px-3 text-xs font-semibold text-slate-200 hover:border-emerald-400 hover:text-emerald-200 disabled:cursor-not-allowed disabled:opacity-40";
const NO_TRADES: PoolTradeEntry[] = [];
type Market = Pick<
  TokenPageData["token"],
  | "tokenAddress"
  | "poolAddress"
  | "name"
  | "symbol"
  | "imageUrl"
  | "priceUsd"
  | "marketCapUsd"
  | "fdvUsd"
  | "volume24hUsd"
  | "reserveUsd"
  | "priceChange24hPct"
>;
type Squad = "live" | "winner" | "insider" | "loss";
const rings: Record<Squad, string> = {
  live: "ring-sky-400/60 shadow-[0_0_14px_#38bdf844]",
  winner: "ring-emerald-400/70 shadow-[0_0_16px_#34d39955]",
  insider: "ring-amber-400/70 shadow-[0_0_16px_#fbbf2455]",
  loss: "ring-rose-400/70 shadow-[0_0_16px_#fb718555]",
};
const terrain = {
  survivor: "High Ground",
  zombie: "No Man’s Land",
  rug: "Mud Pit",
  dead: "Mud Pit",
  copycat: "No Man’s Land",
};
const insider = (trader: TokenTopTraderEntry) =>
  trader.totalBuyCount === 0 && (trader.totalSellUsd ?? 0) > 0;
function netPnl(trader: TokenTopTraderEntry) {
  if (trader.realizedPnlUsd == null && trader.unrealizedPnlUsd == null)
    return null;
  return (trader.realizedPnlUsd ?? 0) + (trader.unrealizedPnlUsd ?? 0);
}
function nameOf(address: string, identity?: X4o2TraderIdentity | null) {
  return identity?.handle
    ? `@${identity.handle.replace(/^@/, "")}`
    : shortAddress(address);
}

export function TokenTradersArena({
  token,
  launchpad,
  verdict,
  bonding,
  topTraders,
  dailyOhlcv,
  hourlyOhlcv,
  initialTrades = NO_TRADES,
}: {
  token: Market;
  launchpad: string;
  verdict: keyof typeof terrain;
  bonding: boolean;
  topTraders: TokenTopTraderEntry[];
  dailyOhlcv: OhlcvCandle[];
  hourlyOhlcv: OhlcvCandle[];
  initialTrades?: PoolTradeEntry[];
}) {
  const [trades, setTrades] = useState(initialTrades);
  const [selected, setSelected] = useState<string | null>(null);
  const [auto, setAuto] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const radar = useCallback(async () => {
    if (request.current) return;
    const abort = new AbortController();
    request.current = abort;
    setLoading(true);
    setError(false);
    try {
      const url = `/api/token/${token.tokenAddress}/live?pool=${encodeURIComponent(token.poolAddress)}`;
      const response = await fetch(url, {
        signal: abort.signal,
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Live radar unavailable");
      const payload: {
        tokenAddress: string;
        poolAddress: string | null;
        trades: PoolTradeEntry[];
        fetchedAt: string;
      } = await response.json();
      if (
        payload.tokenAddress !== token.tokenAddress ||
        !payload.poolAddress ||
        !Array.isArray(payload.trades)
      ) {
        throw new Error("No pool trades available");
      }
      if (!abort.signal.aborted) {
        setTrades(payload.trades.filter((trade) => !trade.isAnomalous));
        setFetchedAt(payload.fetchedAt);
      }
    } catch {
      if (!abort.signal.aborted) setError(true);
    } finally {
      if (request.current === abort) {
        request.current = null;
        setLoading(false);
      }
    }
  }, [token.tokenAddress, token.poolAddress]);

  useEffect(() => {
    const start = window.setTimeout(() => void radar(), 0);
    return () => {
      window.clearTimeout(start);
      request.current?.abort();
      request.current = null;
    };
  }, [radar]);

  useEffect(() => {
    if (!auto) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) void radar();
    }, 45_000);
    return () => window.clearInterval(timer);
  }, [auto, radar]);

  const topByAddress = new Map(
    topTraders.map((trader) => [trader.address, trader]),
  );
  const fillsByAddress = new Map<string, PoolTradeEntry[]>();
  const identities = new Map<string, X4o2TraderIdentity>();
  for (const trade of [...trades].sort(
    (a, b) => b.timestampSec - a.timestampSec,
  )) {
    if (!trade.walletAddress) continue;
    const fills = fillsByAddress.get(trade.walletAddress) ?? [];
    fills.push(trade);
    fillsByAddress.set(trade.walletAddress, fills);
    if (trade.x4o2Identity && !identities.has(trade.walletAddress))
      identities.set(trade.walletAddress, trade.x4o2Identity);
  }
  const live = [...fillsByAddress.entries()];
  const winners = topTraders
    .filter((trader) => !insider(trader) && (netPnl(trader) ?? 0) > 0)
    .sort((a, b) => (netPnl(b) ?? 0) - (netPnl(a) ?? 0));
  const casualties = topTraders.filter(
    (trader) => insider(trader) || (netPnl(trader) ?? 0) < 0,
  );
  // Keep a focused live wallet available until the user moves off it, even after its prints roll out of the tape.
  const roster = [
    ...new Set([
      ...live.map(([address]) => address),
      ...winners.map(({ address }) => address),
      ...casualties.map(({ address }) => address),
      ...topByAddress.keys(),
      ...(selected ? [selected] : []),
    ]),
  ];
  const active =
    selected ??
    winners[0]?.address ??
    topTraders[0]?.address ??
    roster[0];
  const activeIdx = roster.indexOf(active);
  const trader = topByAddress.get(active);
  const fills = fillsByAddress.get(active) ?? NO_TRADES;
  const markers: TradeChartMarker[] = fills.flatMap((fill) =>
    fill.priceUsd === null
      ? []
      : [
          {
            timestampSec: fill.timestampSec,
            priceUsd: fill.priceUsd,
            kind: fill.kind,
            volumeUsd: fill.volumeUsd,
            txHash: fill.txHash,
          },
        ],
  );
  const identityFor = (address: string) =>
    identities.get(address) ?? topByAddress.get(address)?.x4o2Identity;
  const identity = identityFor(active);
  const symbol = formatSymbol(token.symbol);
  const lastPrice = trades.reduce<PoolTradeEntry | null>(
    (latest, fill) =>
      fill.priceUsd !== null &&
      (!latest || fill.timestampSec > latest.timestampSec)
        ? fill
        : latest,
    null,
  );

  function soldier(address: string, squad: Squad, detail: React.ReactNode) {
    const traderIdentity = identityFor(address);
    const name = nameOf(address, traderIdentity);
    return (
      <li key={address} className="min-w-0">
        <button
          type="button"
          onClick={() => setSelected(address)}
          aria-pressed={address === active}
          aria-label={`Focus ${name}`}
          className="group flex h-full w-full min-w-0 flex-col items-center gap-2 rounded-xl border border-slate-700/60 bg-[#0b111b]/90 px-2 py-3 text-center hover:border-slate-400 aria-pressed:border-emerald-400 aria-pressed:bg-[#0c211e]"
        >
          <span className="relative">
            <FieldAvatar
              url={traderIdentity?.avatarUrl}
              name={name}
              className={`size-10 text-xs ring-2 ${rings[squad]}`}
            />
            {squad === "live" && (
              <span className="absolute right-0 bottom-0 size-2.5 rounded-full border border-slate-900 bg-sky-300 motion-safe:animate-pulse" />
            )}
          </span>
          <span
            className="w-full truncate text-xs font-semibold text-slate-100"
            title={name}
          >
            {name}
          </span>
          <span className="font-numeric text-[10px] leading-relaxed">
            {detail}
          </span>
        </button>
      </li>
    );
  }

  const unranked = topTraders.filter(
    (entry) => !insider(entry) && !netPnl(entry),
  );
  const squads = [
    {
      title: "Frontline Live Tape",
      line: "border-sky-400/45",
      nodes: live.map(([address, walletFills]) => {
        const fill = walletFills[0];
        return soldier(
          address,
          "live",
          <span
            className={
              fill.kind === "buy" ? "text-emerald-300" : "text-rose-300"
            }
          >
            <span className="motion-safe:animate-pulse">
              {fill.kind === "buy" ? "BUY ▲" : "SELL ▼"}
            </span>{" "}
            {formatUsd(fill.volumeUsd)}
          </span>,
        );
      }),
      empty: "No recent pool trades returned.",
    },
    {
      title: "Top Winners",
      line: "border-emerald-400/45",
      nodes: winners.map((entry, idx) =>
        soldier(
          entry.address,
          "winner",
          <span className="flex flex-wrap justify-center gap-1">
            <span className="rounded bg-emerald-400/15 px-1 text-emerald-100">
              #{idx + 1}
            </span>
            <span
              title="Realized PnL"
              className="rounded bg-slate-800 px-1 text-emerald-200"
            >
              R {formatSignedUsd(entry.realizedPnlUsd)}
            </span>
            <span
              title="Unrealized PnL"
              className="rounded bg-slate-800 px-1 text-slate-300"
            >
              U {formatSignedUsd(entry.unrealizedPnlUsd)}
            </span>
          </span>,
        ),
      ),
      empty: "No positive net PnL reported among sampled traders.",
    },
    {
      title: "Insiders & Casualties",
      line: "border-amber-400/45",
      nodes: casualties.map((entry) =>
        soldier(
          entry.address,
          insider(entry) ? "insider" : "loss",
          <span className={insider(entry) ? "text-amber-200" : "text-rose-300"}>
            {insider(entry)
              ? "0 buys · sold " + formatUsd(entry.totalSellUsd)
              : formatSignedUsd(netPnl(entry))}
          </span>,
        ),
      ),
      empty: "No zero-buy sellers or negative net PnL in the sample.",
    },
  ];
  const change = token.priceChange24hPct;
  return (
    <section
      className="relative isolate min-w-0 overflow-hidden rounded-3xl border border-slate-700 bg-[#070a10]"
      aria-label="Live Token Traders Battlefield"
    >
      <div className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(180deg,#070a1070_0%,#070a10eb_48%,#070a10a8_80%,#070a10_100%),url('/art/trench-battlefield.webp')] bg-cover bg-center" />
      <div className="space-y-5 p-4 sm:p-7">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3 sm:gap-4">
            <FieldAvatar
              url={token.imageUrl}
              name={symbol}
              className="size-14 border border-emerald-300/65 text-lg shadow-[0_0_24px_#34d39955] sm:size-20"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap gap-1.5 text-[10px] font-bold tracking-wide uppercase">
                <span className="rounded-full border border-slate-500 bg-slate-950/80 px-2 py-0.5 text-slate-200">
                  {launchpad}
                </span>
                <span className="rounded-full border border-amber-300/60 bg-amber-950/75 px-2 py-0.5 text-amber-200">
                  {bonding ? "Bonding Trench" : terrain[verdict]}
                </span>
              </div>
              <h1 className="mt-1 break-all font-display text-4xl leading-none font-bold text-white sm:text-6xl">
                {symbol}
              </h1>
              <p className="mt-1 break-words text-sm text-slate-300">
                {token.name}
              </p>
            </div>
          </div>
          <CoinGeckoAttribution variant="compact" />
        </header>
        <dl className="grid min-w-0 grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-700/80 bg-slate-700/70 md:grid-cols-5">
          {[
            ["Price", preciseUsd(lastPrice?.priceUsd ?? token.priceUsd)],
            [
              "MCAP / FDV",
              `${formatUsd(token.marketCapUsd)} / ${formatUsd(token.fdvUsd)}`,
            ],
            ["24h Volume", formatUsd(token.volume24hUsd)],
            ["Liquidity", formatUsd(token.reserveUsd)],
            ["24h Change", formatPct(change, { signed: true })],
          ].map(([label, value]) => (
            <div key={label} className="min-w-0 bg-[#0b111b]/95 p-3">
              <dt className="text-[11px] uppercase tracking-wide text-slate-400">
                {label}
              </dt>
              <dd
                className={`mt-1 break-words font-numeric text-sm font-semibold ${label === "24h Change" && change != null ? (change >= 0 ? "text-emerald-300" : "text-rose-300") : "text-white"}`}
              >
                {value}
              </dd>
            </div>
          ))}
        </dl>

        <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,19rem)]">
          <ProPriceChart
            title={`${symbol} · ${active ? nameOf(active, identity) : "Pool price"}`}
            dailyOhlcv={dailyOhlcv}
            hourlyOhlcv={hourlyOhlcv}
            markers={markers}
            avgBuyPriceUsd={trader?.averageBuyPriceUsd}
            avgSellPriceUsd={trader?.averageSellPriceUsd}
          />
          <aside
            className="min-w-0 rounded-2xl border border-emerald-400/25 bg-[#0a141b]/95 p-4 shadow-[0_10px_40px_#0008]"
            aria-label="Trader dog tag"
          >
            <div className="flex items-center gap-2 border-b border-emerald-400/20 pb-2 text-xs font-semibold uppercase tracking-wide text-emerald-300">
              <Crosshair size={14} /> Trader Dog Tag
            </div>
            {active ? (
              <>
                <div className="my-3 flex min-w-0 items-center gap-3">
                  <FieldAvatar
                    url={identity?.avatarUrl}
                    name={nameOf(active, identity)}
                    className="size-11 ring-1 ring-emerald-400/70"
                  />
                  <div className="min-w-0">
                    <h2 className="break-all text-base font-bold text-white">
                      {nameOf(active, identity)}
                    </h2>
                    <p className="text-xs text-slate-400">
                      {identity?.source === "pump"
                        ? "pump.fun"
                        : identity?.source === "fomo"
                          ? "fomo"
                          : "Solana wallet"}
                      {identity?.followersCount != null &&
                        ` · ${formatCount(identity.followersCount)} followers`}
                    </p>
                  </div>
                </div>
                <dl className="grid grid-cols-2 gap-2">
                  {[
                    ["Realized PnL", formatSignedUsd(trader?.realizedPnlUsd)],
                    [
                      "Unrealized PnL",
                      formatSignedUsd(trader?.unrealizedPnlUsd),
                    ],
                    ["Avg Buy", preciseUsd(trader?.averageBuyPriceUsd)],
                    ["Avg Sell", preciseUsd(trader?.averageSellPriceUsd)],
                    [
                      "Buys / Sells",
                      trader
                        ? `${trader.totalBuyCount} / ${trader.totalSellCount}`
                        : "—",
                    ],
                  ].map(([label, value]) => (
                    <div
                      key={label}
                      className="min-w-0 rounded-md bg-black/25 px-2 py-1.5"
                    >
                      <dt className="text-[11px] text-slate-400">{label}</dt>
                      <dd className="break-all font-numeric text-xs text-white">
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
                <div className="my-3 text-xs text-slate-400">
                  <p className="mb-1 font-semibold text-slate-300">
                    Recent live fills
                  </p>
                  {fills.length ? (
                    <ul className="space-y-1">
                      {fills.slice(0, 4).map((fill) => (
                        <li
                          key={fill.id}
                          className="flex flex-wrap justify-between gap-x-2 font-numeric"
                        >
                          <span
                            className={
                              fill.kind === "buy"
                                ? "text-emerald-300"
                                : "text-rose-300"
                            }
                          >
                            {fill.kind === "buy" ? "BUY ▲" : "SELL ▼"}
                          </span>
                          <span>
                            {formatUsd(fill.volumeUsd)} ·{" "}
                            {preciseUsd(fill.priceUsd)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>No fills for this trader in the current tape.</p>
                  )}
                </div>
                <Link
                  href={`/wallet/${active}`}
                  prefetch={false}
                  className="flex items-center justify-center gap-1 rounded-lg border border-emerald-300/55 bg-emerald-400/15 px-3 py-2 text-center text-xs font-bold text-emerald-200 shadow-[0_0_15px_#34d39922] hover:bg-emerald-400/25"
                >
                  Follow Trader Through Trenches{" "}
                  <ArrowRight size={14} className="shrink-0" />
                </Link>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    className={button}
                    type="button"
                    disabled={roster.length < 2}
                    onClick={() =>
                      setSelected(
                        roster[(activeIdx - 1 + roster.length) % roster.length],
                      )
                    }
                  >
                    <ArrowLeft size={12} /> Prev Trader
                  </button>
                  <button
                    className={button}
                    type="button"
                    disabled={roster.length < 2}
                    onClick={() =>
                      setSelected(roster[(activeIdx + 1) % roster.length])
                    }
                  >
                    Next Trader <ArrowRight size={12} />
                  </button>
                </div>
              </>
            ) : (
              <p className="mt-3 text-sm text-slate-400">
                Trader details appear when the radar returns a wallet.
              </p>
            )}
          </aside>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-600/65 pb-3">
          <div>
            <h2 className="font-display text-2xl font-bold text-white sm:text-3xl">
              Live Traders Battlefield
            </h2>
            <p role="status" className="mt-1 text-xs text-slate-400">
              {error
                ? "Radar unavailable. Showing the last available tape."
                : fetchedAt
                  ? `Radar checked ${new Date(fetchedAt).toISOString().slice(11, 19)} UTC · ${trades.length} recent fills`
                  : loading
                    ? "Scanning the pool…"
                    : "Awaiting live pool telemetry."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={button}
              onClick={radar}
              disabled={loading}
            >
              <Radar
                size={14}
                className={loading ? "motion-safe:animate-pulse" : ""}
              />{" "}
              Refresh Live Radar
            </button>
            <button
              type="button"
              className={`${button} aria-pressed:border-emerald-400 aria-pressed:text-emerald-300`}
              aria-pressed={auto}
              onClick={() => setAuto(!auto)}
            >
              Auto · 45s
            </button>
          </div>
        </div>
        <div className="grid min-w-0 gap-4 lg:grid-cols-3">
          {squads.map(({ title, line, nodes, empty }) => (
            <section
              key={title}
              className={`min-w-0 rounded-xl border border-t-2 bg-[#090e17]/70 p-3 ${line}`}
            >
              <h3 className="mb-2 font-display text-lg font-semibold text-white">
                {title}
              </h3>
              {nodes.length > 0 ? (
                <ul className="grid max-h-72 min-w-0 grid-cols-3 gap-2 overflow-y-auto p-1 sm:grid-cols-4 lg:grid-cols-3">
                  {nodes}
                </ul>
              ) : (
                <p className="px-1 py-3 text-xs text-slate-400">{empty}</p>
              )}
            </section>
          ))}
        </div>
        {unranked.length > 0 && (
          <details className="rounded-xl bg-slate-950/80 p-3 text-sm text-slate-200">
            <summary className="cursor-pointer">Other sampled traders</summary>
            <ul className="mt-2 grid max-h-72 grid-cols-3 gap-2 overflow-y-auto p-1 sm:grid-cols-5 lg:grid-cols-8">
              {unranked.map((entry) =>
                soldier(
                  entry.address,
                  "live",
                  <span className="text-slate-400">
                    R {formatSignedUsd(entry.realizedPnlUsd)}
                  </span>,
                ),
              )}
            </ul>
          </details>
        )}
      </div>
    </section>
  );
}
