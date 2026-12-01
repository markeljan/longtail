import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Database, Terminal } from "lucide-react";
import { CohortSurvivalChart } from "@/components/CohortSurvivalChart";
import { CoinGeckoAttribution } from "@/components/CoinGeckoAttribution";
import {
  formatCount,
  formatDays,
  formatPct,
  formatScore,
  formatUsd,
} from "@/components/Formatters";
import { OutcomeBadge } from "@/components/OutcomeBadge";
import { ShareCardPreview } from "@/components/ShareCardPreview";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { TokenRosterTable } from "@/components/TokenRosterTable";
import { getLaunchpadPageData } from "@/lib/app-data";
import {
  LAUNCHPAD_BY_SLUG,
  OUTCOME_CLASS_META,
  isLaunchpadSlug,
  type OutcomeClass,
} from "@/lib/contracts";

export const dynamic = "force-dynamic";

const OUTCOME_KEYS: OutcomeClass[] = [
  "thriving",
  "surviving",
  "zombie",
  "dead",
];

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  if (!isLaunchpadSlug(slug)) {
    return {
      title: "Launchpad Not Found — Launchpad Survival",
    };
  }
  const lp = LAUNCHPAD_BY_SLUG[slug];
  const ogImage = `/api/og/launchpad/${slug}`;
  return {
    title: `${lp.name} Survival Analysis — Launchpad Survival`,
    description: `${lp.description} Track 1d, 7d, and 30d token survival rates, liquidity retention, and cohort outcomes powered by CoinGecko API.`,
    openGraph: {
      title: `${lp.name} — Solana Launchpad Survival Index`,
      description: lp.description,
      images: [{ url: ogImage, width: 1200, height: 630 }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${lp.name} — Solana Launchpad Survival Index`,
      description: lp.description,
      images: [ogImage],
    },
  };
}

export default async function LaunchpadPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (!isLaunchpadSlug(slug)) {
    notFound();
  }

  const data = await getLaunchpadPageData(slug);
  if (!data) {
    notFound();
  }

  const { launchpad, summary } = data;
  const graduationTarget =
    launchpad.graduationDexId && isLaunchpadSlug(launchpad.graduationDexId)
      ? LAUNCHPAD_BY_SLUG[launchpad.graduationDexId]
      : null;
  const parentLaunchpad = launchpad.parentLaunchpadSlug
    ? LAUNCHPAD_BY_SLUG[launchpad.parentLaunchpadSlug]
    : null;

  return (
    <div className="min-h-screen bg-bg-canvas text-text-primary">
      <SiteHeader
        asOfIso={data.asOfIso}
        tierReport={data.tierReport}
        activeLaunchpadSlug={slug}
      />

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
        {/* Breadcrumb */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary transition-colors hover:text-text-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>All Solana Launchpads</span>
          </Link>
          <CoinGeckoAttribution variant="inline" />
        </div>

        {/* Launchpad Header */}
        <section className="rounded-xl border border-border-hairline bg-bg-surface p-5 sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="h-3 w-3 rounded-full"
                  style={{ backgroundColor: launchpad.accentColor }}
                />
                <span className="rounded border border-border-hairline bg-bg-elevated px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-text-secondary">
                  {launchpad.venueType === "graduated_amm"
                    ? "Graduated AMM Venue"
                    : "Bonding Curve Launchpad"}
                </span>
                {launchpad.mintSuffix ? (
                  <span className="rounded border border-border-hairline bg-bg-elevated px-2 py-0.5 font-mono text-[10px] text-text-muted">
                    Mint suffix: *{launchpad.mintSuffix}
                  </span>
                ) : null}
              </div>

              <h1 className="font-display text-2xl font-semibold tracking-tight text-text-primary sm:text-3xl">
                {launchpad.name}
              </h1>
              <p className="max-w-3xl text-sm leading-relaxed text-text-secondary">
                {launchpad.description}
              </p>

              {/* Graduation relationship links */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {graduationTarget ? (
                  <Link
                    href={`/launchpad/${graduationTarget.slug}`}
                    className="inline-flex items-center gap-1.5 rounded-md border border-status-thriving/30 bg-status-thriving/10 px-3 py-1 text-xs font-medium text-status-thriving transition-colors hover:bg-status-thriving/20"
                  >
                    <span>Graduates to {graduationTarget.name}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                ) : launchpad.graduationDexId ? (
                  <span className="inline-flex items-center rounded-md border border-border-hairline bg-bg-elevated px-3 py-1 font-mono text-xs text-text-secondary">
                    Graduation AMM: {launchpad.graduationDexId}
                  </span>
                ) : null}

                {parentLaunchpad ? (
                  <Link
                    href={`/launchpad/${parentLaunchpad.slug}`}
                    className="inline-flex items-center gap-1.5 rounded-md border border-status-surviving/30 bg-status-surviving/10 px-3 py-1 text-xs font-medium text-status-surviving transition-colors hover:bg-status-surviving/20"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Origin Launchpad: {parentLaunchpad.name}</span>
                  </Link>
                ) : null}
              </div>
            </div>

            <div className="shrink-0 rounded-lg border border-border-hairline bg-bg-elevated/60 px-4 py-3">
              <div className="font-mono text-[10px] uppercase tracking-wider text-text-muted">
                Venue Median Outcome
              </div>
              <div className="mt-1.5">
                <OutcomeBadge
                  outcome={summary.medianOutcomeClass}
                  score={summary.medianScore}
                  size="md"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Empty state if 0 tokens */}
        {summary.totalTokens === 0 ? (
          <div className="rounded-xl border border-status-surviving/30 bg-bg-surface p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-status-surviving">
                  <Database className="h-4 w-4" aria-hidden="true" />
                  <span>No Pools Synced for {launchpad.shortName}</span>
                </div>
                <p className="text-sm text-text-secondary">
                  Run <code className="font-mono text-text-primary">bun run sync</code>{" "}
                  to fetch live {launchpad.name} pools from CoinGecko /
                  GeckoTerminal.
                </p>
              </div>
              <div className="inline-flex items-center gap-2 rounded-md border border-border-strong bg-bg-canvas px-3 py-2 font-mono text-xs text-status-thriving">
                <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>bun run sync</span>
              </div>
            </div>
          </div>
        ) : null}

        {/* KPI Grid */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          <MiniStat label="Tracked" value={formatCount(summary.totalTokens)} />
          <MiniStat
            label="1d Survival"
            value={formatPct(summary.survival1d.ratePct)}
            sub={
              summary.survival1d.eligibleCount === 0
                ? "Sample too young"
                : `n=${summary.survival1d.eligibleCount}`
            }
          />
          <MiniStat
            label="7d Survival"
            value={formatPct(summary.survival7d.ratePct)}
            sub={
              summary.survival7d.eligibleCount === 0
                ? "Sample too young"
                : `n=${summary.survival7d.eligibleCount}`
            }
          />
          <MiniStat
            label="30d Survival"
            value={formatPct(summary.survival30d.ratePct)}
            sub={
              summary.survival30d.eligibleCount === 0
                ? "Sample too young"
                : `n=${summary.survival30d.eligibleCount}`
            }
          />
          <MiniStat
            label="Median Score"
            value={
              summary.medianScore !== null
                ? `${formatScore(summary.medianScore)}/100`
                : "—"
            }
          />
          <MiniStat
            label="Med Death Age"
            value={formatDays(summary.medianDaysToDeath)}
          />
          <MiniStat
            label="$100k+ / $1M+"
            value={formatPct(summary.milestoneShare100kPct)}
            sub={`$1M+: ${formatPct(summary.milestoneShare1mPct)}`}
          />
          <MiniStat
            label="Grad Rate"
            value={formatPct(summary.graduationRatePct)}
            sub={
              summary.graduationSampleCount > 0
                ? `n=${summary.graduationSampleCount}`
                : formatUsd(summary.medianReserveUsd)
            }
          />
        </section>

        {/* Outcome Breakdown Strip */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {OUTCOME_KEYS.map((key) => (
            <div
              key={key}
              className="flex items-center justify-between rounded-lg border border-border-hairline bg-bg-surface px-4 py-3"
            >
              <span className="flex items-center gap-2 text-xs text-text-secondary">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: OUTCOME_CLASS_META[key].colorHex }}
                />
                {OUTCOME_CLASS_META[key].label}
              </span>
              <span className="font-numeric text-base font-semibold text-text-primary">
                {summary.totalTokens > 0
                  ? formatCount(summary.outcomeCounts[key])
                  : "—"}
              </span>
            </div>
          ))}
        </section>

        {/* Launchpad Cohort Curves */}
        <section className="space-y-3">
          <CohortSurvivalChart
            weeklyCohorts={data.weeklyCohorts}
            dailyCohorts={data.dailyCohorts}
            lockedLaunchpadLabel={launchpad.name}
          />
          <div className="flex justify-end">
            <CoinGeckoAttribution variant="inline" />
          </div>
        </section>

        {/* Token Roster */}
        <section className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="font-display text-xl font-semibold text-text-primary">
                {launchpad.name} Token Roster
              </h2>
              <p className="mt-0.5 text-xs text-text-secondary">
                Filter by outcome class or sort by score, pool liquidity, 24h
                volume, or valuation. Click any row for full OHLCV and component
                score breakdown.
              </p>
            </div>
          </div>
          <TokenRosterTable tokens={data.tokens} />
        </section>

        {/* Dynamic OG Share Card Preview */}
        <ShareCardPreview
          title={`${launchpad.name} Shareable Survival Card`}
          subtitle="Live 1200×630 PNG generated directly from current SQLite cohort & survival figures."
          imagePath={`/api/og/launchpad/${slug}`}
        />
      </main>

      <SiteFooter />
    </div>
  );
}

function MiniStat({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="rounded-lg border border-border-hairline bg-bg-surface px-3.5 py-3">
      <div className="font-mono text-[10px] uppercase tracking-wider text-text-muted">
        {label}
      </div>
      <div className="font-numeric mt-1 text-lg font-semibold text-text-primary">
        {value}
      </div>
      {sub ? (
        <div className="font-numeric mt-0.5 truncate text-[10px] text-text-secondary">
          {sub}
        </div>
      ) : null}
    </div>
  );
}
