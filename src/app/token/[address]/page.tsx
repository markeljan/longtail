import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  GitBranch,
  Globe,
  Lock,
  MessageSquare,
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
  formatScore,
  formatUsd,
  shortAddress,
} from "@/components/Formatters";
import { OutcomeBadge } from "@/components/OutcomeBadge";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { TokenAvatar } from "@/components/TokenAvatar";
import { TokenOhlcvChart } from "@/components/TokenOhlcvChart";
import { getTokenPageData } from "@/lib/app-data";
import type { OutcomeClass } from "@/lib/contracts";

export const dynamic = "force-dynamic";

const SCORE_COLOR_BG: Record<OutcomeClass, string> = {
  thriving: "bg-status-thriving",
  surviving: "bg-status-surviving",
  zombie: "bg-status-zombie",
  dead: "bg-status-dead",
};

const SCORE_COLOR_TEXT: Record<OutcomeClass, string> = {
  thriving: "text-status-thriving",
  surviving: "text-status-surviving",
  zombie: "text-status-zombie",
  dead: "text-status-dead",
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ address: string }>;
}): Promise<Metadata> {
  const { address } = await params;
  const data = await getTokenPageData(address);
  if (!data) {
    return {
      title: "Token Not Found",
    };
  }
  const { token, launchpad } = data;
  return {
    title: `${token.symbol} (${token.name}) — ${launchpad.shortName}`,
    description: `Onchain survival score ${formatScore(token.outcome.score)}/100 (${token.outcome.outcomeClass}) for ${token.symbol} on ${launchpad.name}, powered by CoinGecko API & GeckoTerminal.`,
  };
}

function getHorizonChip(val: boolean | null): {
  text: string;
  toneClass: string;
  hint: string;
} {
  if (val === null) {
    return {
      text: "—",
      toneClass: "border-border-strong bg-bg-recessed text-text-muted",
      hint: "Sample too young: token has not reached this age horizon",
    };
  }
  if (val) {
    return {
      text: "ALIVE",
      toneClass:
        "border-status-thriving/75 bg-status-thriving/12 text-status-thriving",
      hint: "Survived liquidity and 24h activity threshold at this horizon",
    };
  }
  return {
    text: "DEAD",
    toneClass: "border-status-dead/80 bg-status-dead/14 text-status-dead",
    hint: "Failed survival threshold at this horizon",
  };
}

function normalizeTwitterUrl(handle: string): string {
  if (handle.startsWith("http://") || handle.startsWith("https://")) {
    return handle;
  }
  return `https://x.com/${handle.replace(/^@/, "")}`;
}

function normalizeTelegramUrl(handle: string): string {
  if (handle.startsWith("http://") || handle.startsWith("https://")) {
    return handle;
  }
  return `https://t.me/${handle.replace(/^@/, "")}`;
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
  const migratedPoolUrl = sec?.migratedDestinationPoolAddress
    ? `https://www.geckoterminal.com/solana/pools/${sec.migratedDestinationPoolAddress}?utm_source=launchpad-survival&utm_medium=referral`
    : null;

  const totalSegments = 20;
  const litSegments = Math.max(
    0,
    Math.min(
      totalSegments,
      Math.round((outcome.score / 100) * totalSegments),
    ),
  );

  const valuationLabel =
    token.marketCapUsd !== null
      ? "Market Cap (Observed)"
      : token.fdvUsd !== null
        ? "FDV (Market Cap Unreported)"
        : "Not Reported";

  const hasHolderBuckets =
    sec !== null &&
    (sec.top10HolderPct !== null ||
      sec.holders11To20Pct !== null ||
      sec.holders21To40Pct !== null ||
      sec.holdersRestPct !== null);

  const hasSocialLinks =
    sec !== null &&
    (sec.websites.length > 0 ||
      Boolean(sec.twitterHandle) ||
      Boolean(sec.telegramHandle) ||
      Boolean(sec.discordUrl));

  const horizonItems: Array<{
    label: string;
    val: boolean | null;
  }> = [
    { label: "1D Survival", val: outcome.survived1d },
    { label: "7D Survival", val: outcome.survived7d },
    { label: "30D Survival", val: outcome.survived30d },
  ];

  const primaryTelemetry: Array<{
    label: string;
    value: string;
    sub: string;
  }> = [
    {
      label: "Price USD",
      value: formatPriceUsd(token.priceUsd),
      sub:
        token.priceChange24hPct !== null
          ? `24h: ${formatPct(token.priceChange24hPct, { signed: true })}`
          : "24h: —",
    },
    {
      label: "Effective Valuation",
      value: formatUsd(token.effectiveValuationUsd),
      sub: valuationLabel,
    },
    {
      label: "Pool Liquidity",
      value: formatUsd(token.reserveUsd),
      sub:
        token.lockedLiquidityPct !== null
          ? `Locked: ${formatPct(token.lockedLiquidityPct)}`
          : "Locked: —",
    },
    {
      label: "24h Volume",
      value: formatUsd(token.volume24hUsd),
      sub: `6h: ${formatUsd(token.volume6hUsd)} · 1h: ${formatUsd(token.volume1hUsd)}`,
    },
    {
      label: "24h Trades",
      value: `${formatCount(token.txBuys24h)}B / ${formatCount(token.txSells24h)}S`,
      sub: `Unique traders: ${formatCount(token.uniqueTraders24h)}`,
    },
    {
      label: "Peak / Launch & Drawdown",
      value: formatPct(outcome.athDrawdownPct),
      sub: `Peak ${formatPriceUsd(outcome.peakPriceUsd)} · Launch ${formatPriceUsd(outcome.launchPriceUsd)}`,
    },
  ];

  return (
    <div className="min-h-screen bg-bg-canvas text-text-primary">
      <SiteHeader
        activeNav="token"
        activeLaunchpadSlug={launchpad.slug}
        solPriceUsd={data.solPriceUsd}
        asOfIso={data.asOfIso}
        tierReport={data.tierReport}
        tokenDirectory={data.tokenDirectory}
      />

      <main className="mx-auto max-w-[1400px] space-y-7 px-4 py-6 sm:px-6 lg:px-8">
        {/* Breadcrumb Strip */}
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center justify-between gap-3 border-b border-border-hairline pb-3 text-xs"
        >
          <div className="flex flex-wrap items-center gap-2 font-numeric">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-text-secondary transition-colors hover:text-accent-amber"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sector Board</span>
            </Link>
            <span className="text-text-muted" aria-hidden="true">
              /
            </span>
            <Link
              href={`/launchpad/${launchpad.slug}`}
              className="text-text-secondary transition-colors hover:text-accent-amber"
            >
              {launchpad.name}
            </Link>
            <span className="text-text-muted" aria-hidden="true">
              /
            </span>
            <span className="text-text-primary">{token.symbol}</span>
          </div>
          <CoinGeckoAttribution variant="compact" />
        </nav>

        {/* Token Triage Header */}
        <section className="border border-border-strong bg-bg-surface">
          <div className="flex flex-col gap-5 border-b border-border-hairline bg-bg-elevated px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-4 min-w-0">
              <TokenAvatar
                src={token.imageUrl}
                symbol={token.symbol}
                name={token.name}
                size="lg"
              />
              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <h1 className="font-display text-2xl font-bold uppercase tracking-[0.04em] text-text-primary sm:text-3xl">
                    {token.symbol}{" "}
                    <span className="font-sans text-base font-medium normal-case tracking-normal text-text-secondary sm:text-lg">
                      {token.name}
                    </span>
                  </h1>
                  <OutcomeBadge
                    outcomeClass={outcome.outcomeClass}
                    score={outcome.score}
                    size="md"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Link
                    href={`/launchpad/${launchpad.slug}`}
                    className="inline-flex items-center gap-1.5 border border-border-strong bg-bg-recessed px-2.5 py-1 font-display text-[11px] font-semibold uppercase tracking-[0.08em] text-text-primary transition-colors hover:border-accent-amber hover:text-accent-amber"
                  >
                    <span>{launchpad.name}</span>
                  </Link>
                  <span className="border border-border-hairline bg-bg-recessed px-2 py-1 font-numeric text-[11px] text-text-secondary">
                    Quote: {token.quoteTokenSymbol}
                  </span>
                  {outcome.hitMcap100k ? (
                    <span className="border border-status-thriving/70 bg-status-thriving/12 px-2 py-1 font-numeric text-[11px] text-status-thriving">
                      $100K+ Milestone
                    </span>
                  ) : null}
                  {outcome.hitMcap1m ? (
                    <span className="border border-status-thriving/75 bg-status-thriving/14 px-2 py-1 font-numeric text-[11px] text-status-thriving">
                      $1M+ Milestone
                    </span>
                  ) : null}
                  {outcome.hitMcap10m ? (
                    <span className="border border-status-thriving/80 bg-status-thriving/18 px-2 py-1 font-numeric text-[11px] text-status-thriving">
                      $10M+ Milestone
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            {/* Segmented 0–100 Score Meter */}
            <div className="shrink-0 border border-border-strong bg-bg-recessed px-4 py-3 lg:min-w-[300px]">
              <div className="flex items-baseline justify-between gap-4">
                <span className="font-numeric text-[10px] uppercase tracking-wider text-text-muted">
                  Composite Score
                </span>
                <span className="font-numeric text-xl font-bold">
                  <span className={SCORE_COLOR_TEXT[outcome.outcomeClass]}>
                    {formatScore(outcome.score)}
                  </span>
                  <span className="text-xs font-normal text-text-muted">
                    {" "}
                    / 100
                  </span>
                </span>
              </div>
              <div
                className="mt-2 grid grid-cols-20 gap-0.5 border border-border-hairline bg-bg-canvas p-1"
                role="img"
                aria-label={`Composite survival score ${formatScore(outcome.score)} out of 100`}
              >
                {Array.from({ length: totalSegments }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`h-2.5 ${
                      idx < litSegments
                        ? SCORE_COLOR_BG[outcome.outcomeClass]
                        : "bg-bg-elevated"
                    }`}
                  />
                ))}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 font-numeric text-[10px] text-text-muted">
                <span>
                  Return:{" "}
                  <span className="text-text-secondary">
                    {formatPct(outcome.returnSinceLaunchPct, { signed: true })}
                  </span>
                </span>
                <span>
                  Peak Val:{" "}
                  <span className="text-text-secondary">
                    {formatUsd(outcome.peakValuationUsd)}
                  </span>
                </span>
              </div>
            </div>
          </div>

          {/* Mint / Pool Addresses & Outbound Links */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-hairline px-4 py-3 sm:px-6">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 border border-border-hairline bg-bg-recessed px-2.5 py-1 font-numeric text-xs">
                <span className="text-[10px] uppercase text-text-muted">
                  Mint
                </span>
                <span className="text-text-primary">
                  {shortAddress(token.tokenAddress, 6, 6)}
                </span>
              </span>
              <CopyButton value={token.tokenAddress} label="Copy Mint" />

              <span className="inline-flex items-center gap-2 border border-border-hairline bg-bg-recessed px-2.5 py-1 font-numeric text-xs">
                <span className="text-[10px] uppercase text-text-muted">
                  Pool
                </span>
                <span className="text-text-secondary">
                  {shortAddress(token.poolAddress, 5, 5)}
                </span>
              </span>
              <CopyButton value={token.poolAddress} label="Copy Pool" />
            </div>

            <div className="flex flex-wrap items-center gap-2 font-numeric text-xs">
              <a
                href={solscanTokenUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 border border-border-strong bg-bg-recessed px-2.5 py-1 text-text-secondary transition-colors hover:border-accent-amber hover:text-accent-amber"
              >
                <span>Solscan</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
              <a
                href={geckoTerminalPoolUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 border border-border-strong bg-bg-recessed px-2.5 py-1 text-text-secondary transition-colors hover:border-status-surviving hover:text-status-surviving"
              >
                <span>GeckoTerminal</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>
          </div>

          {/* Survival Horizon Status Chips */}
          <dl className="grid grid-cols-2 gap-px bg-border-hairline sm:grid-cols-5">
            <div className="bg-bg-surface px-4 py-3 sm:px-6">
              <dt className="font-numeric text-[10px] uppercase tracking-wider text-text-muted">
                Pool Age
              </dt>
              <dd className="mt-1 font-numeric text-sm font-semibold text-text-primary">
                {formatDays(outcome.ageDays)}
              </dd>
              <dd className="mt-0.5 font-numeric text-[10px] text-text-muted">
                Cohort {outcome.cohortDay}
              </dd>
            </div>

            {horizonItems.map((item) => {
              const chip = getHorizonChip(item.val);
              return (
                <div
                  key={item.label}
                  className="bg-bg-surface px-4 py-3"
                  title={chip.hint}
                >
                  <dt className="font-numeric text-[10px] uppercase tracking-wider text-text-muted">
                    {item.label}
                  </dt>
                  <dd className="mt-1">
                    <span
                      className={`inline-flex items-center border px-2 py-0.5 font-display text-xs font-bold uppercase tracking-[0.08em] ${chip.toneClass}`}
                    >
                      {chip.text}
                    </span>
                  </dd>
                </div>
              );
            })}

            <div className="col-span-2 bg-bg-surface px-4 py-3 sm:col-span-1">
              <dt className="font-numeric text-[10px] uppercase tracking-wider text-text-muted">
                Estimated Time to Death
              </dt>
              <dd className="mt-1 font-numeric text-sm font-semibold text-text-primary">
                {outcome.outcomeClass === "dead" &&
                outcome.estimatedDaysToDeath !== null
                  ? formatDays(outcome.estimatedDaysToDeath)
                  : "—"}
              </dd>
              <dd className="mt-0.5 font-numeric text-[10px] text-text-muted">
                {outcome.outcomeClass === "dead"
                  ? outcome.estimatedDaysToDeath !== null
                    ? "Last active OHLCV bar"
                    : "No OHLCV decay series"
                  : "Not classified dead"}
              </dd>
            </div>
          </dl>
        </section>

        {/* Primary Telemetry Strip */}
        <section aria-label="Primary Market Telemetry" className="border border-border-strong bg-bg-surface">
          <dl className="grid grid-cols-2 gap-px bg-border-hairline sm:grid-cols-3 lg:grid-cols-6">
            {primaryTelemetry.map((metric) => (
              <div key={metric.label} className="min-w-0 bg-bg-surface px-4 py-3.5">
                <dt className="font-numeric text-[10px] uppercase tracking-wider text-text-muted">
                  {metric.label}
                </dt>
                <dd className="mt-1 font-numeric text-base font-semibold text-text-primary sm:text-lg">
                  {metric.value}
                </dd>
                <dd className="mt-0.5 break-words font-numeric text-[11px] leading-snug text-text-secondary">
                  {metric.sub}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        {/* 0–100 Score Autopsy Table */}
        <section className="border border-border-strong bg-bg-surface">
          <div className="flex flex-col gap-2 border-b border-border-hairline bg-bg-elevated px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <h2 className="font-display text-lg font-bold uppercase tracking-[0.04em] text-text-primary">
              0–100 Score Autopsy
            </h2>
            <div className="font-numeric text-xs text-text-secondary">
              Cohort Day{" "}
              <span className="text-text-primary">{outcome.cohortDay}</span> ·
              Cohort Week{" "}
              <span className="text-text-primary">{outcome.cohortWeek}</span>
            </div>
          </div>

          {outcome.reweighted ? (
            <div className="flex items-start gap-2.5 border-b border-border-hairline bg-accent-amber-soft px-4 py-2.5 text-xs text-accent-amber sm:px-6">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <div>
                <span className="font-semibold">
                  Proportional Re-Weighting Applied:
                </span>{" "}
                <span className="text-text-primary">
                  {data.formulaSpec.reweightingPolicy}
                </span>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 border-b border-border-hairline bg-bg-recessed px-4 py-2 text-xs text-status-thriving sm:px-6">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                All scoring components observed — full base weights applied
                without re-weighting.
              </span>
            </div>
          )}

          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border-strong bg-bg-recessed font-numeric text-[11px] uppercase tracking-wider text-text-muted">
                  <th className="px-4 py-2.5 sm:px-6">Component</th>
                  <th className="px-3 py-2.5">Observed Value</th>
                  <th className="px-3 py-2.5">Sub-Score (0–100)</th>
                  <th className="px-3 py-2.5 text-right">Base Weight</th>
                  <th className="px-3 py-2.5 text-right">Effective Weight</th>
                  <th className="px-4 py-2.5 text-right sm:px-6">
                    Contribution
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-hairline">
                {outcome.components.map((comp) => {
                  const subPct =
                    comp.subScore !== null
                      ? Math.max(0, Math.min(100, comp.subScore))
                      : 0;
                  return (
                    <tr key={comp.key} className="hover:bg-bg-elevated/45">
                      <td className="px-4 py-3 sm:px-6">
                        <div className="font-semibold text-text-primary">
                          {comp.label}
                        </div>
                        {!comp.available && comp.missingReason ? (
                          <div className="mt-0.5 text-[11px] text-accent-amber">
                            {comp.missingReason}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-3 py-3 font-numeric text-text-secondary">
                        {comp.rawValueLabel}
                      </td>
                      <td className="px-3 py-3">
                        {comp.subScore !== null ? (
                          <div className="flex items-center gap-2.5">
                            <div className="h-2 w-24 border border-border-strong bg-bg-recessed">
                              <div
                                className={`h-full ${SCORE_COLOR_BG[outcome.outcomeClass]}`}
                                style={{ width: `${subPct}%` }}
                              />
                            </div>
                            <span className="font-numeric font-medium text-text-primary">
                              {formatScore(comp.subScore)}
                            </span>
                          </div>
                        ) : (
                          <span className="font-numeric text-text-muted">
                            —
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-numeric text-text-muted">
                        {comp.baseWeight}%
                      </td>
                      <td className="px-3 py-3 text-right font-numeric text-text-secondary">
                        {comp.available
                          ? `${comp.effectiveWeight.toFixed(1)}%`
                          : "0.0%"}
                      </td>
                      <td className="px-4 py-3 text-right font-numeric font-semibold text-status-surviving sm:px-6">
                        {comp.available
                          ? `+${formatScore(comp.weightedContribution)}`
                          : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-border-strong bg-bg-elevated">
                  <td
                    colSpan={5}
                    className="px-4 py-3 text-right font-numeric text-[11px] uppercase tracking-wider text-text-secondary sm:px-6"
                  >
                    Total Composite Survival Score
                  </td>
                  <td className="px-4 py-3 text-right font-numeric text-base font-bold text-text-primary sm:px-6">
                    <span className={SCORE_COLOR_TEXT[outcome.outcomeClass]}>
                      {formatScore(outcome.score)}
                    </span>
                    <span className="text-xs font-normal text-text-muted">
                      {" "}
                      / 100
                    </span>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>

        {/* Price & Volume Decay Chart */}
        <TokenOhlcvChart
          dailyOhlcv={dailyOhlcv}
          hourlyOhlcv={hourlyOhlcv}
          launchPriceUsd={outcome.launchPriceUsd}
          peakPriceUsd={outcome.peakPriceUsd}
          athDrawdownPct={outcome.athDrawdownPct}
        />

        {/* SPL Security, Holders & Graduation Panel */}
        <section className="grid gap-5 lg:grid-cols-2">
          {/* Left: SPL Security, Distribution, Graduation & Links */}
          <div className="min-w-0 border border-border-strong bg-bg-surface">
            <div className="flex items-center justify-between gap-2 border-b border-border-hairline bg-bg-elevated px-4 py-3 sm:px-5">
              <h2 className="font-display text-lg font-bold uppercase tracking-[0.04em] text-text-primary">
                SPL Security, Holders &amp; Graduation
              </h2>
              {sec?.gtVerified ? (
                <span className="inline-flex items-center gap-1 border border-status-thriving/70 bg-status-thriving/12 px-2 py-0.5 font-numeric text-[10px] uppercase text-status-thriving">
                  <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                  GT Verified
                </span>
              ) : null}
            </div>

            {!sec ? (
              <div className="bg-bg-recessed px-5 py-10 text-center text-xs text-text-muted">
                Token info and SPL security metadata have not been synced for
                this mint yet.
              </div>
            ) : (
              <div>
                {/* Security & Holder Telemetry */}
                <dl className="grid grid-cols-2 gap-px border-b border-border-hairline bg-border-hairline sm:grid-cols-3">
                  <div className="bg-bg-surface px-4 py-3">
                    <dt className="font-numeric text-[10px] uppercase tracking-wider text-text-muted">
                      Holders Count
                    </dt>
                    <dd className="mt-1 font-numeric text-sm font-semibold text-text-primary">
                      {formatCount(sec.holdersCount)}
                    </dd>
                  </div>
                  <div className="bg-bg-surface px-4 py-3">
                    <dt className="font-numeric text-[10px] uppercase tracking-wider text-text-muted">
                      GT Trust Score
                    </dt>
                    <dd className="mt-1 font-numeric text-sm font-semibold text-text-primary">
                      {sec.gtScore !== null
                        ? `${formatScore(sec.gtScore)}/100`
                        : "—"}
                    </dd>
                  </div>
                  <div className="bg-bg-surface px-4 py-3">
                    <dt className="font-numeric text-[10px] uppercase tracking-wider text-text-muted">
                      Dev Holding
                    </dt>
                    <dd className="mt-1 font-numeric text-sm font-semibold text-text-primary">
                      {formatPct(sec.developerHoldingPct)}
                    </dd>
                  </div>
                  <div className="bg-bg-surface px-4 py-3">
                    <dt className="font-numeric text-[10px] uppercase tracking-wider text-text-muted">
                      Mint Authority
                    </dt>
                    <dd className="mt-1 text-xs font-semibold">
                      {sec.mintAuthority === "no" ? (
                        <span className="inline-flex items-center gap-1 text-status-thriving">
                          <ShieldCheck
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          Revoked (no)
                        </span>
                      ) : sec.mintAuthority === "yes" ? (
                        <span className="inline-flex items-center gap-1 text-status-dead">
                          <ShieldAlert
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          Active (yes)
                        </span>
                      ) : (
                        <span className="font-numeric text-text-muted">—</span>
                      )}
                    </dd>
                  </div>
                  <div className="bg-bg-surface px-4 py-3">
                    <dt className="font-numeric text-[10px] uppercase tracking-wider text-text-muted">
                      Freeze Authority
                    </dt>
                    <dd className="mt-1 text-xs font-semibold">
                      {sec.freezeAuthority === "no" ? (
                        <span className="inline-flex items-center gap-1 text-status-thriving">
                          <ShieldCheck
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          Revoked (no)
                        </span>
                      ) : sec.freezeAuthority === "yes" ? (
                        <span className="inline-flex items-center gap-1 text-status-dead">
                          <ShieldAlert
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          Active (yes)
                        </span>
                      ) : (
                        <span className="font-numeric text-text-muted">—</span>
                      )}
                    </dd>
                  </div>
                  <div className="bg-bg-surface px-4 py-3">
                    <dt className="font-numeric text-[10px] uppercase tracking-wider text-text-muted">
                      Honeypot Flag
                    </dt>
                    <dd className="mt-1 font-numeric text-xs text-text-secondary">
                      {sec.isHoneypot ?? "—"}
                    </dd>
                  </div>
                </dl>

                {/* Holder Distribution Bar */}
                <div className="space-y-3 border-b border-border-hairline px-4 py-4 sm:px-5">
                  <div className="flex items-center justify-between font-numeric text-[10px] uppercase tracking-wider text-text-muted">
                    <span>Supply Distribution Buckets</span>
                    {sec.holdersLastUpdated ? (
                      <span>
                        Updated {formatDateUtc(sec.holdersLastUpdated)}
                      </span>
                    ) : null}
                  </div>

                  {hasHolderBuckets ? (
                    <div
                      className="flex h-4 w-full items-stretch gap-0.5 border border-border-strong bg-bg-recessed p-0.5"
                      role="img"
                      aria-label={`Holder distribution: Top 10 ${formatPct(sec.top10HolderPct)}, 11-20 ${formatPct(sec.holders11To20Pct)}, 21-40 ${formatPct(sec.holders21To40Pct)}, Rest ${formatPct(sec.holdersRestPct)}`}
                    >
                      {[
                        {
                          label: "Top 10",
                          pct: sec.top10HolderPct,
                          bg: "bg-status-dead",
                        },
                        {
                          label: "11-20",
                          pct: sec.holders11To20Pct,
                          bg: "bg-status-zombie",
                        },
                        {
                          label: "21-40",
                          pct: sec.holders21To40Pct,
                          bg: "bg-status-surviving",
                        },
                        {
                          label: "Rest",
                          pct: sec.holdersRestPct,
                          bg: "bg-status-thriving",
                        },
                      ].map((bucket) =>
                        bucket.pct !== null && bucket.pct > 0 ? (
                          <div
                            key={bucket.label}
                            style={{ flexGrow: bucket.pct }}
                            className={`min-w-[2px] ${bucket.bg}`}
                            title={`${bucket.label}: ${formatPct(bucket.pct)}`}
                          />
                        ) : null,
                      )}
                    </div>
                  ) : (
                    <div className="border border-border-hairline bg-bg-recessed px-3 py-2 font-numeric text-[11px] text-text-muted">
                      Supply distribution buckets unavailable for this mint.
                    </div>
                  )}

                  <dl className="grid grid-cols-2 gap-px border border-border-hairline bg-border-hairline sm:grid-cols-4">
                    {[
                      {
                        label: "Top 10",
                        pct: sec.top10HolderPct,
                        dot: "bg-status-dead",
                      },
                      {
                        label: "11–20",
                        pct: sec.holders11To20Pct,
                        dot: "bg-status-zombie",
                      },
                      {
                        label: "21–40",
                        pct: sec.holders21To40Pct,
                        dot: "bg-status-surviving",
                      },
                      {
                        label: "Rest",
                        pct: sec.holdersRestPct,
                        dot: "bg-status-thriving",
                      },
                    ].map((bucket) => (
                      <div
                        key={bucket.label}
                        className="bg-bg-recessed px-3 py-2"
                      >
                        <dt className="flex items-center gap-1.5 font-numeric text-[10px] uppercase text-text-muted">
                          <span
                            className={`inline-block h-2 w-2 ${bucket.dot}`}
                            aria-hidden="true"
                          />
                          <span>{bucket.label}</span>
                        </dt>
                        <dd className="mt-0.5 font-numeric text-sm font-semibold text-text-primary">
                          {formatPct(bucket.pct)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>

                {/* Bonding Curve Graduation Progress & Destination */}
                <div className="space-y-3 border-b border-border-hairline px-4 py-4 sm:px-5">
                  <div className="flex items-center justify-between font-numeric text-[10px] uppercase tracking-wider text-text-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <GitBranch
                        className="h-3.5 w-3.5 text-accent-amber"
                        aria-hidden="true"
                      />
                      <span>Bonding Curve Graduation</span>
                    </span>
                    <span className="text-text-secondary">
                      {sec.graduationCompleted === null
                        ? "Status: —"
                        : sec.graduationCompleted
                          ? "Completed"
                          : "In Curve"}
                    </span>
                  </div>

                  {sec.graduationPct !== null ? (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between font-numeric text-xs">
                        <span className="text-text-secondary">
                          Curve Completion
                        </span>
                        <span className="font-semibold text-text-primary">
                          {formatPct(sec.graduationPct)}
                        </span>
                      </div>
                      <div className="h-3 w-full border border-border-strong bg-bg-recessed p-0.5">
                        <div
                          className={`h-full ${
                            sec.graduationCompleted
                              ? "bg-status-thriving"
                              : "bg-accent-amber"
                          }`}
                          style={{
                            width: `${Math.max(0, Math.min(100, sec.graduationPct))}%`,
                          }}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="font-numeric text-xs text-text-muted">
                      Graduation progress percentage: —
                    </div>
                  )}

                  {sec.migratedDestinationPoolAddress && migratedPoolUrl ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 border border-status-thriving/50 bg-status-thriving/8 px-3 py-2 text-xs">
                      <div className="min-w-0 font-numeric">
                        <span className="text-[10px] uppercase text-status-thriving">
                          Migrated Pool:
                        </span>{" "}
                        <a
                          href={migratedPoolUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-text-primary underline decoration-status-thriving/60 hover:text-status-thriving"
                        >
                          <span>
                            {shortAddress(
                              sec.migratedDestinationPoolAddress,
                              6,
                              6,
                            )}
                          </span>
                          <ExternalLink
                            className="h-3 w-3 shrink-0"
                            aria-hidden="true"
                          />
                        </a>
                      </div>
                      <CopyButton
                        value={sec.migratedDestinationPoolAddress}
                        label="Copy Dest Pool"
                      />
                    </div>
                  ) : null}
                </div>

                {/* Social & Project Links */}
                {hasSocialLinks ? (
                  <div className="flex flex-wrap items-center gap-2 px-4 py-3 sm:px-5">
                    {sec.websites.map((site) => (
                      <a
                        key={site}
                        href={site}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 border border-border-strong bg-bg-recessed px-2.5 py-1 font-numeric text-[11px] text-text-secondary transition-colors hover:border-accent-amber hover:text-accent-amber"
                      >
                        <Globe className="h-3 w-3" aria-hidden="true" />
                        <span>Website</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    ))}
                    {sec.twitterHandle ? (
                      <a
                        href={normalizeTwitterUrl(sec.twitterHandle)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 border border-border-strong bg-bg-recessed px-2.5 py-1 font-numeric text-[11px] text-text-secondary transition-colors hover:border-accent-amber hover:text-accent-amber"
                      >
                        <span>X / Twitter</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    ) : null}
                    {sec.telegramHandle ? (
                      <a
                        href={normalizeTelegramUrl(sec.telegramHandle)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 border border-border-strong bg-bg-recessed px-2.5 py-1 font-numeric text-[11px] text-text-secondary transition-colors hover:border-accent-amber hover:text-accent-amber"
                      >
                        <MessageSquare className="h-3 w-3" aria-hidden="true" />
                        <span>Telegram</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    ) : null}
                    {sec.discordUrl ? (
                      <a
                        href={sec.discordUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 border border-border-strong bg-bg-recessed px-2.5 py-1 font-numeric text-[11px] text-text-secondary transition-colors hover:border-accent-amber hover:text-accent-amber"
                      >
                        <span>Discord</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    ) : null}
                  </div>
                ) : null}
              </div>
            )}
          </div>

          {/* Right: Analyst-Gated Top-40 Wallets & Historical Holder Curve */}
          <div className="min-w-0 border border-border-strong bg-bg-surface">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-hairline bg-bg-elevated px-4 py-3 sm:px-5">
              <h2 className="font-display text-lg font-bold uppercase tracking-[0.04em] text-text-primary">
                Top-40 Individual Wallets &amp; PnL
              </h2>
              {sec?.topHoldersDetailed ? (
                <span className="inline-flex items-center gap-1 border border-status-thriving/70 bg-status-thriving/12 px-2 py-0.5 font-numeric text-[10px] uppercase text-status-thriving">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  Analyst Unlocked
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 border border-accent-amber/75 bg-accent-amber-soft px-2 py-0.5 font-numeric text-[10px] uppercase text-accent-amber">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  Analyst Key Gate
                </span>
              )}
            </div>

            {sec?.topHoldersDetailed && sec.topHoldersDetailed.length > 0 ? (
              <div className="max-h-96 overflow-y-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-border-strong bg-bg-recessed font-numeric text-[10px] uppercase tracking-wider text-text-muted">
                      <th className="px-4 py-2">#</th>
                      <th className="px-3 py-2">Wallet</th>
                      <th className="px-3 py-2 text-right">Share</th>
                      <th className="px-4 py-2 text-right">Value USD</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-hairline">
                    {sec.topHoldersDetailed.map((h) => (
                      <tr
                        key={`${h.rank}-${h.address}`}
                        className="hover:bg-bg-elevated/45"
                      >
                        <td className="px-4 py-2 font-numeric text-text-muted">
                          {h.rank}
                        </td>
                        <td className="px-3 py-2 font-numeric text-text-primary">
                          {h.explorerUrl ? (
                            <a
                              href={h.explorerUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="hover:text-accent-amber hover:underline"
                            >
                              {h.label || shortAddress(h.address, 5, 4)}
                            </a>
                          ) : (
                            h.label || shortAddress(h.address, 5, 4)
                          )}
                        </td>
                        <td className="px-3 py-2 text-right font-numeric text-text-secondary">
                          {formatPct(h.percentage, { decimals: 2 })}
                        </td>
                        <td className="px-4 py-2 text-right font-numeric text-text-primary">
                          {formatUsd(h.valueUsd)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="divide-y divide-border-hairline">
                <div className="bg-bg-recessed px-4 py-4 text-xs leading-relaxed text-text-secondary sm:px-5">
                  <p className="font-semibold text-text-primary">
                    Analyst-Key Gate: Top-40 Individual Wallets &amp; PnL and
                    Historical Holder Curve
                  </p>
                  <p className="mt-1.5">
                    On the active{" "}
                    <span className="font-numeric uppercase text-accent-amber">
                      {data.tierReport.tier}
                    </span>{" "}
                    tier, individual wallet rows and multi-day holder attrition
                    curves are never fabricated. Real aggregate holder count (
                    <span className="font-numeric text-text-primary">
                      {formatCount(sec?.holdersCount)}
                    </span>
                    ) and bucket percentages come directly from{" "}
                    <code className="break-all font-numeric text-text-primary">
                      /tokens/{"{address}"}/info
                    </code>
                    .
                  </p>
                </div>

                <div className="space-y-3 px-4 py-4 text-xs sm:px-5">
                  <div className="flex items-start justify-between gap-3 border border-border-hairline bg-bg-recessed px-3 py-2.5">
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-semibold text-text-primary">
                        Top-40 Individual Wallets &amp; PnL
                      </div>
                      <code className="block break-all font-numeric text-[11px] text-text-secondary">
                        GET /onchain/networks/solana/tokens/{"{address}"}
                        /top_holders
                      </code>
                    </div>
                    <Lock
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-amber"
                      aria-hidden="true"
                    />
                  </div>

                  <div className="flex items-start justify-between gap-3 border border-border-hairline bg-bg-recessed px-3 py-2.5">
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-semibold text-text-primary">
                        Historical Holder Curve
                      </div>
                      <code className="block break-all font-numeric text-[11px] text-text-secondary">
                        GET /onchain/networks/solana/tokens/{"{address}"}
                        /holders_chart
                      </code>
                    </div>
                    <Lock
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-amber"
                      aria-hidden="true"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Snapshot Footer & Attribution */}
        <div className="border border-border-strong bg-bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 font-numeric text-xs text-text-muted sm:px-5">
            <span>
              Pool created:{" "}
              <span className="text-text-secondary">
                {formatDateUtc(token.poolCreatedAt, { includeTime: true })}
              </span>
            </span>
            <span>
              Snapshot captured:{" "}
              <span className="text-text-secondary">
                {formatDateUtc(token.snapshotAt, { includeTime: true })}
              </span>
            </span>
          </div>
          <CoinGeckoAttribution variant="inline" />
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
