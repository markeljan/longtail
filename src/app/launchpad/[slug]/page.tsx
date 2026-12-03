import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Database,
  GitBranch,
  Terminal,
} from "lucide-react";
import { BarricadeBar } from "@/components/BarricadeBar";
import { CohortSurvivalChart } from "@/components/CohortSurvivalChart";
import { CoinGeckoAttribution } from "@/components/CoinGeckoAttribution";
import {
  formatCount,
  formatDays,
  formatPct,
  formatScore,
  formatUsd,
  getSectorStatusStamp,
} from "@/components/Formatters";
import { OutcomeBadge } from "@/components/OutcomeBadge";
import { ShareCardPreview } from "@/components/ShareCardPreview";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { TokenRosterTable } from "@/components/TokenRosterTable";
import { getLaunchpadPageData } from "@/lib/app-data";
import {
  LAUNCHPAD_BY_SLUG,
  isLaunchpadSlug,
  type SurvivalHorizonStat,
} from "@/lib/contracts";

export const dynamic = "force-dynamic";

const STAMP_CLASSES: Record<
  ReturnType<typeof getSectorStatusStamp>["tone"],
  string
> = {
  thriving:
    "border-status-thriving/80 bg-status-thriving/12 text-status-thriving",
  surviving:
    "border-status-surviving/80 bg-status-surviving/12 text-status-surviving",
  zombie: "border-status-zombie/80 bg-status-zombie/12 text-status-zombie",
  dead: "border-status-dead/85 bg-status-dead/14 text-status-dead",
  muted: "border-border-strong bg-bg-recessed text-text-muted",
};

function formatHorizonSub(stat: SurvivalHorizonStat): string {
  if (stat.eligibleCount === 0) return "Sample too young";
  return `${stat.survivedCount}/${stat.eligibleCount} alive (n=${stat.eligibleCount})`;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  if (!isLaunchpadSlug(slug)) {
    return {
      title: "Sector Not Found",
    };
  }
  const lp = LAUNCHPAD_BY_SLUG[slug];
  const ogImage = `/api/og/launchpad/${slug}`;
  return {
    title: `${lp.name} Sector Survival`,
    description: `${lp.description} Track 1d, 7d, and 30d token survival rates, reserve retention, and cohort mortality powered by CoinGecko API.`,
    openGraph: {
      title: `${lp.name} — Solana Launchpad Survival`,
      description: lp.description,
      images: [{ url: ogImage, width: 1200, height: 630 }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${lp.name} — Solana Launchpad Survival`,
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
  const stamp = getSectorStatusStamp(summary);
  const graduationTarget =
    launchpad.graduationDexId && isLaunchpadSlug(launchpad.graduationDexId)
      ? LAUNCHPAD_BY_SLUG[launchpad.graduationDexId]
      : null;
  const parentLaunchpad = launchpad.parentLaunchpadSlug
    ? LAUNCHPAD_BY_SLUG[launchpad.parentLaunchpadSlug]
    : null;

  const telemetryCells: Array<{
    label: string;
    value: string;
    sub?: string;
    tone?: "default" | "accent" | "thriving" | "dead";
  }> = [
    {
      label: "Tokens Tracked",
      value: formatCount(summary.totalTokens),
      sub:
        summary.totalTokens > 0
          ? `${formatCount(summary.outcomeCounts.thriving + summary.outcomeCounts.surviving)} alive`
          : "No synced pools",
    },
    {
      label: "1d Survival",
      value: formatPct(summary.survival1d.ratePct),
      sub: formatHorizonSub(summary.survival1d),
    },
    {
      label: "7d Survival",
      value: formatPct(summary.survival7d.ratePct),
      sub: formatHorizonSub(summary.survival7d),
    },
    {
      label: "30d Survival",
      value: formatPct(summary.survival30d.ratePct),
      sub: formatHorizonSub(summary.survival30d),
    },
    {
      label: "Median Score",
      value:
        summary.medianScore !== null
          ? `${formatScore(summary.medianScore)}/100`
          : "—",
      sub: summary.medianOutcomeClass
        ? `Median class: ${summary.medianOutcomeClass.toUpperCase()}`
        : "Unclassified",
      tone: "accent",
    },
    {
      label: "Median Reserve",
      value: formatUsd(summary.medianReserveUsd),
      sub: "Pool USD depth",
    },
    {
      label: "Median 24h Volume",
      value: formatUsd(summary.medianVolume24hUsd),
      sub: "24h pool turnover",
    },
    {
      label: "$100k+ / $1M+ Share",
      value: `${formatPct(summary.milestoneShare100kPct)} / ${formatPct(summary.milestoneShare1mPct)}`,
      sub:
        summary.milestoneShare10mPct !== null
          ? `$10M+: ${formatPct(summary.milestoneShare10mPct)}`
          : "Peak valuation share",
    },
    {
      label: "Median Days to Death",
      value: formatDays(summary.medianDaysToDeath),
      sub:
        summary.medianDaysToDeath !== null
          ? "Dead pools w/ OHLCV"
          : "Insufficient dead OHLCV",
    },
    {
      label: "Graduation Rate",
      value: formatPct(summary.graduationRatePct),
      sub:
        summary.graduationSampleCount > 0
          ? `n=${summary.graduationSampleCount} reported`
          : "Not reported on venue",
    },
  ];

  return (
    <div className="min-h-screen bg-bg-canvas text-text-primary">
      <SiteHeader
        activeNav="launchpad"
        activeLaunchpadSlug={slug}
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
            <span className="text-text-primary">{launchpad.name}</span>
          </div>
          <CoinGeckoAttribution variant="compact" />
        </nav>

        {/* Sector Command Banner */}
        <section className="border border-border-strong bg-bg-surface">
          <div className="flex flex-col gap-3 border-b border-border-hairline bg-bg-elevated px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-display text-2xl font-bold uppercase tracking-[0.04em] text-text-primary sm:text-3xl">
                {launchpad.name}
              </h1>
              <span className="border border-border-strong bg-bg-recessed px-2 py-0.5 font-display text-[11px] font-semibold uppercase tracking-[0.09em] text-accent-amber">
                {launchpad.venueType === "graduated_amm"
                  ? "GRADUATED AMM"
                  : "BONDING CURVE"}
              </span>
              {launchpad.mintSuffix ? (
                <span className="border border-border-hairline bg-bg-recessed px-2 py-0.5 font-numeric text-[11px] text-text-secondary">
                  *{launchpad.mintSuffix}
                </span>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <span
                className={`inline-flex items-center border px-2.5 py-1 font-display text-xs font-bold uppercase tracking-[0.1em] ${STAMP_CLASSES[stamp.tone]}`}
              >
                {stamp.label}
              </span>
              <OutcomeBadge
                outcomeClass={summary.medianOutcomeClass}
                score={summary.medianScore}
                size="md"
              />
            </div>
          </div>

          <div className="space-y-5 px-4 py-4 sm:px-6 sm:py-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <p className="max-w-3xl text-sm leading-relaxed text-text-secondary">
                {launchpad.description}
              </p>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {graduationTarget ? (
                  <Link
                    href={`/launchpad/${graduationTarget.slug}`}
                    className="inline-flex items-center gap-2 border border-status-thriving/70 bg-status-thriving/12 px-3 py-1.5 font-display text-xs font-semibold uppercase tracking-[0.08em] text-status-thriving transition-colors hover:bg-status-thriving/22"
                  >
                    <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {launchpad.shortName} &harr; {graduationTarget.shortName}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                ) : launchpad.graduationDexId ? (
                  <span className="inline-flex items-center gap-2 border border-border-strong bg-bg-recessed px-3 py-1.5 font-numeric text-xs text-text-secondary">
                    <GitBranch className="h-3.5 w-3.5 text-accent-amber" aria-hidden="true" />
                    <span>Graduates to {launchpad.graduationDexId}</span>
                  </span>
                ) : null}

                {parentLaunchpad ? (
                  <Link
                    href={`/launchpad/${parentLaunchpad.slug}`}
                    className="inline-flex items-center gap-2 border border-status-surviving/70 bg-status-surviving/12 px-3 py-1.5 font-display text-xs font-semibold uppercase tracking-[0.08em] text-status-surviving transition-colors hover:bg-status-surviving/22"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {parentLaunchpad.shortName} &harr; {launchpad.shortName}
                    </span>
                  </Link>
                ) : null}
              </div>
            </div>

            <BarricadeBar
              counts={summary.outcomeCounts}
              size="lg"
              showLegend
              animated
            />
          </div>

          {/* Crisp Hairline Telemetry Strip */}
          <dl className="grid grid-cols-2 gap-px border-t border-border-hairline bg-border-hairline sm:grid-cols-5">
            {telemetryCells.map((cell) => (
              <div key={cell.label} className="min-w-0 bg-bg-surface px-4 py-3">
                <dt className="font-numeric text-[10px] uppercase tracking-wider text-text-muted">
                  {cell.label}
                </dt>
                <dd
                  className={`mt-1 font-numeric text-base font-semibold sm:text-lg ${
                    cell.tone === "accent"
                      ? "text-accent-amber"
                      : "text-text-primary"
                  }`}
                >
                  {cell.value}
                </dd>
                {cell.sub ? (
                  <dd className="mt-0.5 font-numeric text-[11px] leading-snug text-text-secondary">
                    {cell.sub}
                  </dd>
                ) : null}
              </div>
            ))}
          </dl>
        </section>

        {/* Empty State if 0 tokens synced */}
        {summary.totalTokens === 0 ? (
          <section className="border border-status-surviving/70 bg-bg-surface p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1.5">
                <h2 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-[0.04em] text-status-surviving">
                  <Database className="h-4 w-4" aria-hidden="true" />
                  <span>No Pools Synced for {launchpad.shortName}</span>
                </h2>
                <p className="text-sm text-text-secondary">
                  Run{" "}
                  <code className="font-numeric text-text-primary">
                    bun run sync
                  </code>{" "}
                  to fetch live {launchpad.name} pools from CoinGecko and
                  GeckoTerminal into the snapshot database.
                </p>
              </div>
              <div className="inline-flex items-center gap-2 border border-border-strong bg-bg-recessed px-3.5 py-2 font-numeric text-xs text-status-thriving">
                <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>bun run sync</span>
              </div>
            </div>
          </section>
        ) : null}

        {/* Cohort Survival Waves */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-xl font-bold uppercase tracking-[0.04em] text-text-primary">
              Cohort Survival Waves
            </h2>
            <span className="font-numeric text-xs text-text-secondary">
              Grouped by UTC pool creation cohort
            </span>
          </div>
          <CohortSurvivalChart
            weeklyCohorts={data.weeklyCohorts}
            dailyCohorts={data.dailyCohorts}
            lockedLaunchpadLabel={launchpad.name}
          />
        </section>

        {/* Token Triage Roster */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-xl font-bold uppercase tracking-[0.04em] text-text-primary">
              {launchpad.name} Token Triage Roster
            </h2>
            <span className="font-numeric text-xs text-text-secondary">
              Select any token for full score autopsy &amp; OHLCV decay
            </span>
          </div>
          <div>
            <TokenRosterTable tokens={data.tokens} />
            <CoinGeckoAttribution
              variant="inline"
              className="border-x border-b border-border-strong"
            />
          </div>
        </section>

        {/* Live Sector Share Card Preview */}
        <ShareCardPreview
          title={`${launchpad.name} Survival Card`}
          subtitle="Live 1200×630 PNG generated directly from current synced cohort & survival figures."
          imagePath={`/api/og/launchpad/${slug}`}
        />
      </main>

      <SiteFooter />
    </div>
  );
}
