import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertTriangle,
  ExternalLink,
  Layers,
  ShieldAlert,
  Users,
} from "lucide-react";
import { CoinGeckoAttribution } from "@/components/CoinGeckoAttribution";
import {
  formatCount,
  formatPct,
  formatPriceUsd,
  formatScore,
  formatSignedUsd,
  formatSymbol,
  formatUsd,
  shortAddress,
} from "@/components/Formatters";
import { ShareCardPreview } from "@/components/ShareCardPreview";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { TokenOhlcvChart } from "@/components/TokenOhlcvChart";
import { VerdictBadge } from "@/components/TrenchBucketsExplorer";
import { HoldersChart } from "@/components/charts/HoldersChart";
import { getTokenPageData } from "@/lib/app-data";
import type { TokenPageData, TokenTopTraderEntry } from "@/lib/contracts";
import {
  HEADLINE_SURVIVOR_RULES,
  getHeadlineSurvivorBlockers,
} from "@/lib/scoring/trench";

export const revalidate = 21600;
export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ address: string }> };

const labels = {
  survivor: "SURVIVOR",
  rug: "RUGGED",
  copycat: "COPYCAT CLONE",
  dead: "DEAD POOL",
  zombie: "ZOMBIE",
} as const;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { address } = await params;
  const data = await getTokenPageData(address);
  if (!data) return { title: "Token not found" };
  const sym = formatSymbol(data.trenchToken.symbol);
  const pageTitle = `${sym} · ${labels[data.trenchToken.verdict]}`;
  const ogImage = `/api/og/token/${address}`;
  return {
    title: pageTitle,
    description: data.trenchToken.verdictReason,
    alternates: { canonical: `/token/${address}` },
    openGraph: {
      type: "article",
      url: `/token/${address}`,
      siteName: "Day in the Trenches",
      title: `${pageTitle} — Day in the Trenches`,
      description: data.trenchToken.verdictReason,
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          type: "image/png",
          alt: `${pageTitle} on ${data.launchpad.shortName}`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${pageTitle} — Day in the Trenches`,
      description: data.trenchToken.verdictReason,
      images: [ogImage],
    },
  };
}

export default async function TokenDetailPage({ params }: Props) {
  const { address } = await params;
  const data = await getTokenPageData(address);
  if (!data) notFound();
  const { token, trenchToken: t, launchpad, cloneSiblings } = data;
  const sym = formatSymbol(t.symbol);

  return (
    <>
      <SiteHeader solPriceUsd={data.solPriceUsd} asOfIso={data.asOfIso} />
      <main className="mx-auto max-w-[1200px] space-y-7 px-4 pt-6 sm:px-6 lg:px-8">
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap gap-2 text-sm text-text-secondary"
        >
          <Link className="hover:text-accent-amber" href="/">
            Trench Wrapped
          </Link>{" "}
          /{" "}
          <Link
            className="hover:text-accent-amber"
            href={`/launchpad/${launchpad.slug}`}
          >
            {launchpad.shortName}
          </Link>{" "}
          / <span className="break-all text-text-primary">{sym}</span>
        </nav>

        <section className="border border-border-strong bg-bg-surface p-5 sm:p-7">
          <div className="flex flex-wrap items-center gap-4">
            <h1 className="break-all font-display text-4xl font-bold sm:text-5xl">
              {sym}
            </h1>
            <VerdictBadge verdict={t.verdict} label={labels[t.verdict]} />
            {t.tooNewToCall && (
              <span className="inline-flex w-fit shrink-0 border border-current px-2 py-0.5 font-numeric text-xs font-semibold tracking-wide text-accent-amber">
                TOO NEW TO CALL
              </span>
            )}
          </div>
          <p className="mt-4 max-w-prose text-lg">{t.verdictReason}</p>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-text-secondary">
            <span className="min-w-0 break-all font-numeric">{address}</span>
            <a
              href={`https://solscan.io/token/${address}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-accent-amber hover:underline"
            >
              Solscan <ExternalLink size={12} />
            </a>
            <a
              href={`https://www.geckoterminal.com/solana/pools/${t.poolAddress}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-accent-amber hover:underline"
            >
              GeckoTerminal <ExternalLink size={12} />
            </a>
          </div>
        </section>

        <TokenCaveats data={data} />

        {cloneSiblings.length > 0 && (
          <section className="space-y-2 border border-border-hairline bg-bg-surface p-4 sm:p-5">
            <h2 className="flex items-center gap-2 font-display text-2xl uppercase">
              <Layers className="size-5 text-accent-amber" />
              Clone Swarm Alert
            </h2>
            <p className="text-sm text-text-secondary">
              Other launches sharing {sym}
            </p>
            <ul className="flex flex-wrap gap-2">
              {cloneSiblings.map((s) => (
                <li key={s.tokenAddress}>
                  <Link
                    className="inline-flex gap-2 border border-border-strong bg-bg-elevated px-3 py-2 text-xs hover:border-accent-amber hover:text-accent-amber"
                    href={`/token/${s.tokenAddress}`}
                  >
                    {s.launchpadName} · {shortAddress(s.tokenAddress)}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <dl className="grid grid-cols-2 gap-px border border-border-hairline bg-border-hairline sm:grid-cols-4">
          {[
            ["Liquidity", formatUsd(t.reserveUsd)],
            ["24h Volume", formatUsd(t.volume24hUsd)],
            [
              "FDV / Peak",
              `${formatUsd(token.fdvUsd)} / ${formatUsd(t.peakValuationUsd)}`,
            ],
            [
              "Holders / Score",
              `${formatCount(t.holdersCount)} / ${formatScore(t.score)}${t.tooNewToCall ? " (provisional)" : ""}`,
            ],
          ].map(([label, value]) => (
            <div key={label} className="min-w-0 bg-bg-surface p-4">
              <dt className="text-xs text-text-secondary">{label}</dt>
              <dd className="mt-2 break-words font-numeric text-sm">{value}</dd>
            </div>
          ))}
        </dl>

        <TokenOhlcvChart
          dailyOhlcv={data.dailyOhlcv}
          hourlyOhlcv={data.hourlyOhlcv}
          launchPriceUsd={token.outcome.launchPriceUsd}
          peakPriceUsd={token.outcome.peakPriceUsd}
          athDrawdownPct={t.athDrawdownPct}
        />

        <HoldersChart
          points={data.holdersChart ?? []}
          title={`${sym} Holder Attrition & Growth`}
          symbol={t.symbol}
        />

        <TokenTopTradersPanel traders={data.topTraders ?? []} symbol={t.symbol} />

        <TokenSecurityPanel data={data} />

        <TokenScoreBreakdown data={data} />

        <ShareCardPreview
          title={`${sym} Token Autopsy Card`}
          subtitle={`${launchpad.shortName} · ${labels[t.verdict]} · Score ${formatScore(t.score)}/100`}
          imagePath={`/api/og/token/${address}`}
          pagePath={`/token/${address}`}
        />

        <CoinGeckoAttribution variant="inline" />
      </main>
      <SiteFooter />
    </>
  );
}

function TokenCaveats({ data }: { data: TokenPageData }) {
  const t = data.trenchToken;
  const blockers = getHeadlineSurvivorBlockers(t);
  if (!t.tooNewToCall && t.dataWarnings.length === 0) return null;
  return (
    <section
      aria-label="Data caveats"
      className="space-y-3 border border-accent-amber/60 bg-accent-amber-soft p-4 sm:p-5"
    >
      <h2 className="flex items-center gap-2 font-display text-xl">
        <AlertTriangle className="size-5 shrink-0 text-accent-amber" />
        Read with care
      </h2>
      <ul className="list-inside list-disc space-y-2 text-sm leading-relaxed marker:text-accent-amber">
        {t.tooNewToCall && (
          <li>
            Too new to call: {t.tooNewReasons.join("; ")}. Its score is
            provisional, and it is not eligible to be named top survivor until
            it is at least {HEADLINE_SURVIVOR_RULES.minAgeDays} days old with{" "}
            {HEADLINE_SURVIVOR_RULES.minDailyCandles} daily candles.
          </li>
        )}
        {t.dataWarnings.map((w) => (
          <li key={w.kind}>{w.message}</li>
        ))}
      </ul>
      {t.verdict === "survivor" && blockers.length > 0 && (
        <p className="text-xs text-text-secondary">
          Not ranked as top survivor because: {blockers.join("; ")}. The values
          above are shown exactly as the API returned them.
        </p>
      )}
    </section>
  );
}

function TokenTopTradersPanel({
  traders,
  symbol,
}: {
  traders: TokenTopTraderEntry[];
  symbol: string;
}) {
  return (
    <section className="space-y-3 border border-border-strong bg-bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-display text-2xl uppercase">
          <Users className="size-5 text-accent-amber" aria-hidden="true" />
          <span>Top Token Traders · {formatSymbol(symbol)}</span>
        </h2>
        <CoinGeckoAttribution variant="compact" />
      </div>

      {traders.length === 0 ? (
        <p className="border border-border-hairline bg-bg-recessed p-4 text-xs text-text-secondary">
          Top trader leaderboard is unavailable for this token in the current
          snapshot (requires CoinGecko Analyst{" "}
          <code className="font-numeric text-accent-amber">/top_traders</code>).
        </p>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-label="Top token traders"
          className="max-h-80 overflow-auto border border-border-hairline bg-bg-recessed"
        >
          <table className="w-full min-w-[700px] text-right text-xs">
            <thead className="sticky top-0 bg-bg-elevated font-numeric text-[11px] uppercase text-text-secondary">
              <tr>
                <th className="p-2.5 text-left">Wallet</th>
                <th className="p-2.5">Realized PnL</th>
                <th className="p-2.5">Unrealized</th>
                <th className="p-2.5">Avg Buy</th>
                <th className="p-2.5">Avg Sell</th>
                <th className="p-2.5">B / S</th>
                <th className="p-2.5">Bought / Sold</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-hairline">
              {traders.map((trader) => {
                const isZeroBuyInsider =
                  trader.totalBuyCount === 0 && trader.totalSellCount > 0;
                return (
                  <tr
                    key={trader.address}
                    className="hover:bg-bg-elevated/45"
                  >
                    <td className="p-2.5 text-left">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link
                          href={`/wallet/${trader.address}`}
                          prefetch={false}
                          className="font-numeric font-semibold text-accent-amber hover:underline"
                        >
                          {shortAddress(trader.address, 5, 4)}
                        </Link>
                        {isZeroBuyInsider ? (
                          <span className="inline-flex items-center gap-1 border border-accent-amber/70 bg-accent-amber-soft px-1.5 py-0.5 font-numeric text-[10px] text-accent-amber">
                            <ShieldAlert className="h-2.5 w-2.5" aria-hidden="true" />
                            <span>0-BUY INSIDER</span>
                          </span>
                        ) : null}
                        <a
                          href={`https://solscan.io/account/${trader.address}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`View ${trader.address} on Solscan`}
                          className="text-text-muted hover:text-accent-amber"
                        >
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      </div>
                    </td>
                    <td
                      className={`p-2.5 font-numeric font-bold ${
                        trader.realizedPnlUsd === null
                          ? "text-text-secondary"
                          : trader.realizedPnlUsd >= 0
                            ? "text-status-thriving"
                            : "text-status-dead"
                      }`}
                    >
                      {formatSignedUsd(trader.realizedPnlUsd)}
                    </td>
                    <td className="p-2.5 font-numeric">
                      {formatSignedUsd(trader.unrealizedPnlUsd)}
                    </td>
                    <td className="p-2.5 font-numeric">
                      {formatPriceUsd(trader.averageBuyPriceUsd)}
                    </td>
                    <td className="p-2.5 font-numeric">
                      {formatPriceUsd(trader.averageSellPriceUsd)}
                    </td>
                    <td className="p-2.5 font-numeric">
                      {trader.totalBuyCount} / {trader.totalSellCount}
                    </td>
                    <td className="p-2.5 font-numeric">
                      {formatUsd(trader.totalBuyUsd)} /{" "}
                      {formatUsd(trader.totalSellUsd)}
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

function TokenSecurityPanel({ data }: { data: TokenPageData }) {
  const sec = data.token.securityAndHolders;
  const wallets = sec?.topHoldersDetailed;
  const authority = (value: "yes" | "no" | null | undefined) =>
    value === "yes" ? "Enabled" : value === "no" ? "Revoked" : "—";
  return (
    <section className="space-y-4 border border-border-strong bg-bg-surface p-4 sm:p-5">
      <h2 className="font-display text-3xl uppercase">
        SPL Security &amp; Holders
      </h2>
      <dl className="grid grid-cols-2 gap-3 border-y border-border-hairline py-3 sm:grid-cols-4">
        {[
          ["Mint authority", authority(sec?.mintAuthority)],
          ["Freeze authority", authority(sec?.freezeAuthority)],
          ["Top 10 wallet share", formatPct(sec?.top10HolderPct)],
          ["Developer share", formatPct(sec?.developerHoldingPct)],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-text-muted">{label}</dt>
            <dd className="mt-1 font-numeric text-sm">{value}</dd>
          </div>
        ))}
      </dl>
      <h3 className="font-display text-xl uppercase">Top 40 Solana wallets</h3>
      {wallets?.length ? (
        <div
          tabIndex={0}
          role="region"
          aria-label="Top holders"
          className="max-h-80 overflow-auto border border-border-hairline bg-bg-recessed"
        >
          <table className="w-full min-w-[600px] text-left text-xs sm:text-sm">
            <thead className="sticky top-0 bg-bg-elevated font-numeric text-xs text-text-secondary">
              <tr>
                {["Rank", "Wallet", "Share", "Value", "Realized / Unrealized PnL"].map(
                  (h) => (
                    <th className="p-2.5" key={h}>
                      {h}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-border-hairline">
              {wallets.map((w) => (
                <tr key={w.address} className="hover:bg-bg-elevated/40">
                  <td className="p-2.5 font-numeric">{w.rank}</td>
                  <td className="p-2.5">
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/wallet/${w.address}`}
                        prefetch={false}
                        className="font-numeric text-accent-amber hover:underline"
                      >
                        {w.label || shortAddress(w.address)}
                      </Link>
                      <a
                        href={`https://solscan.io/account/${w.address}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Solscan ${w.address}`}
                        className="text-text-muted hover:text-accent-amber"
                      >
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </div>
                  </td>
                  <td className="p-2.5 font-numeric">
                    {formatPct(w.percentage, { decimals: 2 })}
                  </td>
                  <td className="p-2.5 font-numeric">
                    {formatUsd(w.valueUsd)}
                  </td>
                  {(() => {
                    const pnlVal =
                      w.realizedPnlUsd !== null && w.realizedPnlUsd !== undefined
                        ? w.realizedPnlUsd
                        : (w.unrealizedPnlUsd ?? null);
                    const isUnrealizedOnly =
                      (w.realizedPnlUsd === null ||
                        w.realizedPnlUsd === undefined) &&
                      w.unrealizedPnlUsd !== null &&
                      w.unrealizedPnlUsd !== undefined;
                    return (
                      <td
                        className={`p-2.5 font-numeric ${
                          pnlVal === null
                            ? "text-text-secondary"
                            : pnlVal >= 0
                              ? "text-status-thriving"
                              : "text-status-dead"
                        }`}
                      >
                        {formatSignedUsd(pnlVal)}
                        {isUnrealizedOnly ? (
                          <span className="ml-1 text-[10px] text-text-muted">
                            (unrl.)
                          </span>
                        ) : null}
                      </td>
                    );
                  })()}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-text-secondary">
          Wallet-level holdings are unavailable in this snapshot.
        </p>
      )}
    </section>
  );
}

function TokenScoreBreakdown({ data }: { data: TokenPageData }) {
  const { outcome } = data.token;
  return (
    <details className="border-y border-border-strong py-4">
      <summary className="cursor-pointer font-display text-xl">
        0–100 Score Breakdown · {formatScore(outcome.score)}/100
      </summary>
      <p className="my-3 text-sm text-text-secondary">
        {outcome.reweighted
          ? data.formulaSpec.reweightingPolicy
          : "All scoring components observed."}
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[670px] text-left text-xs">
          <thead className="bg-bg-elevated">
            <tr>
              {[
                "Component",
                "Observation",
                "Base weight",
                "Effective weight",
                "Score",
                "Points",
              ].map((h) => (
                <th className="p-2" key={h}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border-hairline">
            {outcome.components.map((c) => (
              <tr key={c.key}>
                {[
                  c.label,
                  c.missingReason || c.rawValueLabel,
                  formatPct(c.baseWeight),
                  formatPct(c.effectiveWeight),
                  formatScore(c.subScore),
                  formatScore(c.weightedContribution),
                ].map((v, i) => (
                  <td className="p-2" key={i}>
                    {v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
