import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Lock,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { CoinGeckoAttribution } from "@/components/CoinGeckoAttribution";
import { CopyButton } from "@/components/CopyButton";
import {
  formatCount,
  formatDateUtc,
  formatDays,
  formatPct,
  formatPriceUsd,
  formatUsd,
  shortAddress,
} from "@/components/Formatters";
import { OutcomeBadge } from "@/components/OutcomeBadge";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { TokenAvatar } from "@/components/TokenAvatar";
import { TokenOhlcvChart } from "@/components/TokenOhlcvChart";
import { getTokenPageData } from "@/lib/app-data";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ address: string }>;
}): Promise<Metadata> {
  const { address } = await params;
  const data = await getTokenPageData(address);
  if (!data) {
    return {
      title: "Token Not Found — Launchpad Survival",
    };
  }
  const { token, launchpad } = data;
  return {
    title: `${token.symbol} (${token.name}) — ${launchpad.shortName} | Launchpad Survival`,
    description: `Onchain survival score ${Math.round(token.outcome.score)}/100 (${token.outcome.outcomeClass}) for ${token.symbol} launched on ${launchpad.name}, powered by CoinGecko API & GeckoTerminal.`,
  };
}

export default async function TokenDetailPage({
  params,
}: {
  params: Promise<{ address: string }>;
}) {
  const { address } = await params;
  const data = await getTokenPageData(address);
  if (!data) {
    notFound();
  }

  const { token, launchpad, dailyOhlcv, hourlyOhlcv } = data;
  const { outcome, securityAndHolders: sec } = token;

  const solscanTokenUrl = `https://solscan.io/token/${token.tokenAddress}`;
  const geckoTerminalPoolUrl = `https://www.geckoterminal.com/solana/pools/${token.poolAddress}?utm_source=launchpad-survival&utm_medium=referral`;

  return (
    <div className="min-h-screen bg-bg-canvas text-text-primary">
      <SiteHeader
        asOfIso={data.asOfIso}
        tierReport={data.tierReport}
        activeLaunchpadSlug={launchpad.slug}
      />

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
        {/* Top Breadcrumb + Attribution */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-text-secondary">
            <Link
              href="/"
              className="inline-flex items-center gap-1 hover:text-text-primary"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Dashboard</span>
            </Link>
            <span className="text-text-muted">/</span>
            <Link
              href={`/launchpad/${launchpad.slug}`}
              className="hover:text-text-primary"
            >
              {launchpad.name}
            </Link>
            <span className="text-text-muted">/</span>
            <span className="font-mono text-text-primary">{token.symbol}</span>
          </div>
          <CoinGeckoAttribution variant="inline" />
        </div>

        {/* Token Hero */}
        <section className="rounded-xl border border-border-hairline bg-bg-surface p-5 sm:p-6">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex items-start gap-4">
              <TokenAvatar
                symbol={token.symbol}
                name={token.name}
                imageUrl={token.imageUrl}
                size="lg"
              />

              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="font-display text-2xl font-semibold tracking-tight text-text-primary sm:text-3xl">
                    {token.symbol}
                  </h1>
                  <span className="text-base text-text-secondary">
                    {token.name}
                  </span>
                  <OutcomeBadge
                    outcome={outcome.outcomeClass}
                    score={outcome.score}
                    size="md"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Link
                    href={`/launchpad/${launchpad.slug}`}
                    className="inline-flex items-center gap-1.5 rounded border border-border-hairline bg-bg-elevated px-2.5 py-1 font-medium text-text-primary hover:border-border-strong"
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: launchpad.accentColor }}
                    />
                    <span>{launchpad.name}</span>
                  </Link>
                  <span className="rounded border border-border-hairline bg-bg-elevated px-2 py-1 font-mono text-[11px] text-text-secondary">
                    Quote: {token.quoteTokenSymbol}
                  </span>
                  {outcome.hitMcap100k ? (
                    <span className="rounded border border-status-thriving/30 bg-status-thriving/10 px-2 py-1 font-mono text-[11px] text-status-thriving">
                      $100K+ Milestone
                    </span>
                  ) : null}
                  {outcome.hitMcap1m ? (
                    <span className="rounded border border-status-thriving/40 bg-status-thriving/15 px-2 py-1 font-mono text-[11px] text-status-thriving">
                      $1M+ Milestone
                    </span>
                  ) : null}
                  {outcome.hitMcap10m ? (
                    <span className="rounded border border-status-thriving/50 bg-status-thriving/20 px-2 py-1 font-mono text-[11px] text-status-thriving">
                      $10M+ Milestone
                    </span>
                  ) : null}
                </div>

                {/* Addresses + External Explorers */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <div className="inline-flex items-center gap-2 rounded-md border border-border-hairline bg-bg-elevated/60 px-2.5 py-1 text-xs">
                    <span className="font-mono text-[10px] uppercase text-text-muted">
                      Mint
                    </span>
                    <span className="font-mono text-text-primary">
                      {shortAddress(token.tokenAddress, 6, 6)}
                    </span>
                  </div>
                  <CopyButton value={token.tokenAddress} label="Copy Mint" />

                  <div className="inline-flex items-center gap-2 rounded-md border border-border-hairline bg-bg-elevated/60 px-2.5 py-1 text-xs">
                    <span className="font-mono text-[10px] uppercase text-text-muted">
                      Pool
                    </span>
                    <span className="font-mono text-text-secondary">
                      {shortAddress(token.poolAddress, 5, 5)}
                    </span>
                  </div>

                  <a
                    href={solscanTokenUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded border border-border-hairline bg-bg-elevated px-2.5 py-1 text-xs text-text-secondary hover:border-border-strong hover:text-text-primary"
                  >
                    <span>Solscan</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>

                  <a
                    href={geckoTerminalPoolUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded border border-border-hairline bg-bg-elevated px-2.5 py-1 text-xs text-text-secondary hover:border-border-strong hover:text-status-surviving"
                  >
                    <span>GeckoTerminal</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </div>

            {/* Survival Horizons & Age */}
            <dl className="grid grid-cols-2 gap-3 rounded-lg border border-border-hairline bg-bg-elevated/50 p-3.5 text-xs sm:grid-cols-5 lg:shrink-0">
              <div>
                <dt className="text-text-muted">Age</dt>
                <dd className="font-numeric mt-0.5 font-semibold text-text-primary">
                  {formatDays(outcome.ageDays)}
                </dd>
              </div>
              <HorizonBadge label="1d Alive" val={outcome.survived1d} />
              <HorizonBadge label="7d Alive" val={outcome.survived7d} />
              <HorizonBadge label="30d Alive" val={outcome.survived30d} />
              <div>
                <dt className="text-text-muted">Est. Death</dt>
                <dd className="font-numeric mt-0.5 font-semibold text-text-primary">
                  {formatDays(outcome.estimatedDaysToDeath)}
                </dd>
              </div>
            </dl>
          </div>
        </section>

        {/* Market & Liquidity Metrics Grid */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          <MetricTile
            label="Spot Price"
            value={formatPriceUsd(token.priceUsd)}
            sub={
              token.priceChange24hPct !== null
                ? `24h: ${formatPct(token.priceChange24hPct, { signed: true })}`
                : "24h: —"
            }
          />
          <MetricTile
            label="Pool Liquidity"
            value={formatUsd(token.reserveUsd)}
            sub={
              token.lockedLiquidityPct !== null
                ? `Locked: ${formatPct(token.lockedLiquidityPct)}`
                : "Locked: —"
            }
          />
          <MetricTile
            label="24h Volume"
            value={formatUsd(token.volume24hUsd)}
            sub={`6h: ${formatUsd(token.volume6hUsd)}`}
          />
          <MetricTile
            label="Valuation"
            value={formatUsd(token.effectiveValuationUsd)}
            sub={
              token.marketCapUsd !== null
                ? "Market Cap"
                : token.fdvUsd !== null
                  ? "FDV"
                  : "—"
            }
          />
          <MetricTile
            label="24h Buys / Sells"
            value={`${formatCount(token.txBuys24h)} / ${formatCount(token.txSells24h)}`}
            sub={`Traders: ${formatCount(token.uniqueTraders24h)}`}
          />
          <MetricTile
            label="Return Since Launch"
            value={formatPct(outcome.returnSinceLaunchPct, { signed: true })}
            sub={`Peak Val: ${formatUsd(outcome.peakValuationUsd)}`}
          />
        </section>

        {/* Composite Score Breakdown */}
        <section className="rounded-xl border border-border-hairline bg-bg-surface p-5 sm:p-6">
          <div className="flex flex-col gap-2 border-b border-border-hairline pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-text-primary">
                0–100 Composite Score Breakdown
              </h2>
              <p className="mt-0.5 text-xs text-text-secondary">
                Cohort Day:{" "}
                <span className="font-mono text-text-primary">
                  {outcome.cohortDay}
                </span>{" "}
                • Cohort Week:{" "}
                <span className="font-mono text-text-primary">
                  {outcome.cohortWeek}
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {outcome.reweighted ? (
                <span
                  className="rounded border border-status-zombie/30 bg-status-zombie/10 px-2.5 py-1 text-xs font-medium text-status-zombie"
                  title={data.formulaSpec.reweightingPolicy}
                >
                  Proportional Re-Weighted (missing optional metrics excluded)
                </span>
              ) : (
                <span className="rounded border border-status-thriving/30 bg-status-thriving/10 px-2.5 py-1 text-xs font-medium text-status-thriving">
                  Full Component Weights Applied
                </span>
              )}
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border-hairline font-mono text-[11px] uppercase tracking-wider text-text-muted">
                  <th className="py-2.5 pr-4">Component</th>
                  <th className="px-3 py-2.5">Observed Value</th>
                  <th className="px-3 py-2.5 text-right">Sub-Score</th>
                  <th className="px-3 py-2.5 text-right">Base Weight</th>
                  <th className="px-3 py-2.5 text-right">Effective Weight</th>
                  <th className="py-2.5 pl-3 text-right">Contribution</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-hairline">
                {outcome.components.map((comp) => (
                  <tr key={comp.key}>
                    <td className="py-3 pr-4">
                      <div className="font-medium text-text-primary">
                        {comp.label}
                      </div>
                      {!comp.available && comp.missingReason ? (
                        <div className="mt-0.5 text-[11px] text-status-zombie">
                          {comp.missingReason}
                        </div>
                      ) : null}
                    </td>
                    <td className="font-numeric px-3 py-3 text-text-secondary">
                      {comp.rawValueLabel}
                    </td>
                    <td className="font-numeric px-3 py-3 text-right font-medium text-text-primary">
                      {comp.subScore !== null
                        ? `${comp.subScore.toFixed(1)}/100`
                        : "—"}
                    </td>
                    <td className="font-numeric px-3 py-3 text-right text-text-muted">
                      {comp.baseWeight}%
                    </td>
                    <td className="font-numeric px-3 py-3 text-right text-text-secondary">
                      {comp.available ? `${comp.effectiveWeight.toFixed(1)}%` : "0%"}
                    </td>
                    <td className="font-numeric py-3 pl-3 text-right font-semibold text-status-surviving">
                      {comp.available
                        ? `+${comp.weightedContribution.toFixed(1)}`
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-border-strong bg-bg-elevated/35">
                  <td
                    colSpan={5}
                    className="py-3 pr-4 text-right font-mono text-[11px] uppercase tracking-wider text-text-secondary"
                  >
                    Total Composite Score
                  </td>
                  <td className="font-numeric py-3 pl-3 text-right text-base font-semibold text-text-primary">
                    {Math.round(outcome.score)}/100
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>

        {/* OHLCV Price & Volume History */}
        <TokenOhlcvChart
          dailyOhlcv={dailyOhlcv}
          hourlyOhlcv={hourlyOhlcv}
          launchPriceUsd={outcome.launchPriceUsd}
          peakPriceUsd={outcome.peakPriceUsd}
          athDrawdownPct={outcome.athDrawdownPct}
        />

        {/* Holders, Security & Graduation Panel */}
        <section className="grid gap-5 lg:grid-cols-2">
          {/* Holder Concentration & Security */}
          <div className="rounded-xl border border-border-hairline bg-bg-surface p-5">
            <h2 className="font-display border-b border-border-hairline pb-3 text-base font-semibold text-text-primary">
              Holders, Authorities &amp; Security
            </h2>

            {!sec ? (
              <div className="mt-4 rounded-lg border border-dashed border-border-strong bg-bg-elevated/30 px-4 py-8 text-center text-xs text-text-muted">
                Token info / holder structure has not been synced for this mint
                yet.
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                  <div>
                    <dt className="text-text-muted">Holders Count</dt>
                    <dd className="font-numeric mt-0.5 text-sm font-semibold text-text-primary">
                      {formatCount(sec.holdersCount)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-text-muted">GT Trust Score</dt>
                    <dd className="font-numeric mt-0.5 text-sm font-semibold text-text-primary">
                      {sec.gtScore !== null ? `${sec.gtScore.toFixed(1)}/100` : "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-text-muted">Dev Holding</dt>
                    <dd className="font-numeric mt-0.5 text-sm font-semibold text-text-primary">
                      {formatPct(sec.developerHoldingPct)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-text-muted">Mint Authority</dt>
                    <dd className="mt-0.5 flex items-center gap-1 font-medium">
                      {sec.mintAuthority === "no" ? (
                        <span className="inline-flex items-center gap-1 text-status-thriving">
                          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          Revoked (no)
                        </span>
                      ) : sec.mintAuthority === "yes" ? (
                        <span className="inline-flex items-center gap-1 text-status-dead">
                          <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                          Active (yes)
                        </span>
                      ) : (
                        <span className="text-text-muted">—</span>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-text-muted">Freeze Authority</dt>
                    <dd className="mt-0.5 flex items-center gap-1 font-medium">
                      {sec.freezeAuthority === "no" ? (
                        <span className="inline-flex items-center gap-1 text-status-thriving">
                          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          Revoked (no)
                        </span>
                      ) : sec.freezeAuthority === "yes" ? (
                        <span className="inline-flex items-center gap-1 text-status-dead">
                          <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                          Active (yes)
                        </span>
                      ) : (
                        <span className="text-text-muted">—</span>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-text-muted">Honeypot Flag</dt>
                    <dd className="font-mono mt-0.5 text-text-secondary">
                      {sec.isHoneypot ?? "—"}
                    </dd>
                  </div>
                </dl>

                {/* Holder Distribution Buckets */}
                <div className="space-y-2 border-t border-border-hairline pt-3">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-text-muted">
                    Supply Distribution Buckets
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                    <BucketBox label="Top 10" pct={sec.top10HolderPct} />
                    <BucketBox label="11–20" pct={sec.holders11To20Pct} />
                    <BucketBox label="21–40" pct={sec.holders21To40Pct} />
                    <BucketBox label="Rest" pct={sec.holdersRestPct} />
                  </div>
                </div>

                {/* Graduation metadata */}
                <div className="space-y-2 border-t border-border-hairline pt-3 text-xs">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-text-muted">
                    Bonding Curve Graduation
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-numeric text-text-primary">
                      Progress:{" "}
                      <strong>{formatPct(sec.graduationPct)}</strong>
                    </span>
                    <span className="text-text-secondary">
                      Completed:{" "}
                      <strong className="text-text-primary">
                        {sec.graduationCompleted === null
                          ? "—"
                          : sec.graduationCompleted
                            ? "Yes"
                            : "No"}
                      </strong>
                    </span>
                    {sec.migratedDestinationPoolAddress ? (
                      <span className="font-mono text-[11px] text-status-thriving">
                        Migrated Pool:{" "}
                        {shortAddress(sec.migratedDestinationPoolAddress, 6, 6)}
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Analyst-Gated Top-40 Wallet Table & Holder History */}
          <div className="rounded-xl border border-border-hairline bg-bg-surface p-5">
            <div className="flex items-center justify-between gap-2 border-b border-border-hairline pb-3">
              <h2 className="font-display text-base font-semibold text-text-primary">
                Top-40 Wallet Table &amp; Holder History
              </h2>
              {sec?.topHoldersDetailed ? (
                <span className="inline-flex items-center gap-1 rounded border border-status-thriving/30 bg-status-thriving/10 px-2 py-0.5 font-mono text-[10px] text-status-thriving">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  Analyst Unlocked
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded border border-border-strong bg-bg-elevated px-2 py-0.5 font-mono text-[10px] text-text-muted">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  Pending Analyst Key
                </span>
              )}
            </div>

            {sec?.topHoldersDetailed && sec.topHoldersDetailed.length > 0 ? (
              <div className="mt-3 max-h-80 overflow-y-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-border-hairline font-mono text-[10px] uppercase text-text-muted">
                      <th className="py-2 pr-2">#</th>
                      <th className="px-2 py-2">Wallet</th>
                      <th className="px-2 py-2 text-right">Share</th>
                      <th className="py-2 pl-2 text-right">Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-hairline">
                    {sec.topHoldersDetailed.map((h) => (
                      <tr key={`${h.rank}-${h.address}`}>
                        <td className="font-numeric py-2 pr-2 text-text-muted">
                          {h.rank}
                        </td>
                        <td className="px-2 py-2 font-mono text-text-primary">
                          {h.explorerUrl ? (
                            <a
                              href={h.explorerUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="hover:text-status-surviving hover:underline"
                            >
                              {h.label || shortAddress(h.address, 5, 4)}
                            </a>
                          ) : (
                            h.label || shortAddress(h.address, 5, 4)
                          )}
                        </td>
                        <td className="font-numeric px-2 py-2 text-right text-text-secondary">
                          {formatPct(h.percentage, { decimals: 2 })}
                        </td>
                        <td className="font-numeric py-2 pl-2 text-right text-text-primary">
                          {formatUsd(h.valueUsd)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="mt-4 space-y-3 rounded-lg border border-dashed border-border-strong bg-bg-elevated/30 p-4 text-xs leading-relaxed text-text-secondary">
                <p className="font-medium text-text-primary">
                  Detailed Top-40 Wallets &amp; Historical Holder Curve require
                  CoinGecko Analyst tier
                </p>
                <p>
                  Endpoints{" "}
                  <code className="font-mono text-text-primary">
                    GET /onchain/networks/solana/tokens/{"{address}"}/top_holders
                  </code>{" "}
                  and{" "}
                  <code className="font-mono text-text-primary">
                    /holders_chart
                  </code>{" "}
                  are gated to CoinGecko Analyst keys. On the current{" "}
                  <span className="font-mono text-text-primary">
                    {data.tierReport.tier}
                  </span>{" "}
                  tier, aggregate holder counts and distribution buckets are
                  shown directly from{" "}
                  <code className="font-mono text-text-primary">
                    /tokens/{"{address}"}/info
                  </code>
                  .
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Bottom Attribution & Snapshot Timestamp */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-hairline pt-4 text-xs text-text-muted">
          <span>
            Pool created:{" "}
            <span className="font-numeric text-text-secondary">
              {formatDateUtc(token.poolCreatedAt, { includeTime: true })}
            </span>{" "}
            • Snapshot:{" "}
            <span className="font-numeric text-text-secondary">
              {formatDateUtc(token.snapshotAt, { includeTime: true })}
            </span>
          </span>
          <CoinGeckoAttribution variant="inline" />
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}

function HorizonBadge({
  label,
  val,
}: {
  label: string;
  val: boolean | null;
}) {
  return (
    <div
      title={
        val === null
          ? "Sample too young: token has not reached this age horizon"
          : val
            ? "Survived horizon liquidity & volume threshold"
            : "Did not meet survival threshold at this horizon"
      }
    >
      <dt className="text-text-muted">{label}</dt>
      <dd
        className={`font-numeric mt-0.5 font-semibold ${
          val === null
            ? "text-text-muted"
            : val
              ? "text-status-thriving"
              : "text-status-dead"
        }`}
      >
        {val === null ? "—" : val ? "Yes" : "No"}
      </dd>
    </div>
  );
}

function MetricTile({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub: string;
}) {
  return (
    <div className="rounded-lg border border-border-hairline bg-bg-surface px-4 py-3">
      <div className="font-mono text-[10px] uppercase tracking-wider text-text-muted">
        {label}
      </div>
      <div className="font-numeric mt-1 text-lg font-semibold text-text-primary">
        {value}
      </div>
      <div className="font-numeric mt-0.5 truncate text-[11px] text-text-secondary">
        {sub}
      </div>
    </div>
  );
}

function BucketBox({ label, pct }: { label: string; pct: number | null }) {
  return (
    <div className="rounded border border-border-hairline bg-bg-elevated/50 px-2.5 py-2">
      <div className="text-[10px] text-text-muted">{label}</div>
      <div className="font-numeric mt-0.5 text-sm font-semibold text-text-primary">
        {formatPct(pct)}
      </div>
    </div>
  );
}
