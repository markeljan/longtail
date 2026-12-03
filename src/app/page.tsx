import Link from "next/link";
import {
  ArrowRight,
  Database,
  Share2,
  Skull,
  Terminal,
  TrendingUp,
} from "lucide-react";
import { AnalystTierBanner } from "@/components/AnalystTierBanner";
import { BarricadeBar } from "@/components/BarricadeBar";
import { CohortSurvivalChart } from "@/components/CohortSurvivalChart";
import { CoinGeckoAttribution } from "@/components/CoinGeckoAttribution";
import {
  formatCount,
  formatDateUtc,
  formatDays,
  formatPct,
  formatScore,
  formatUsd,
} from "@/components/Formatters";
import { FormulaExplainer } from "@/components/FormulaExplainer";
import { LeaderboardTable } from "@/components/LeaderboardTable";
import { OutcomeBadge } from "@/components/OutcomeBadge";
import { SectorComparePanel } from "@/components/SectorComparePanel";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { TokenAvatar } from "@/components/TokenAvatar";
import { WeeklyInsightCard } from "@/components/WeeklyInsightCard";
import { getDashboardData } from "@/lib/app-data";
import {
  INACTIVE_SOLANA_LAUNCHPADS,
  type SurvivalHorizonStat,
  type TokenWithOutcome,
} from "@/lib/contracts";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const data = await getDashboardData();
  const isEmpty = data.totalTokens === 0;
  const overrunCount =
    data.overallOutcomeCounts.dead + data.overallOutcomeCounts.zombie;
  const aliveCount =
    data.overallOutcomeCounts.thriving + data.overallOutcomeCounts.surviving;
  const overrunPct =
    data.totalTokens > 0 ? (overrunCount / data.totalTokens) * 100 : null;

  return (
    <div className="min-h-screen bg-bg-canvas text-text-primary">
      <SiteHeader
        activeNav="dashboard"
        tokenDirectory={data.tokenDirectory}
        solPriceUsd={data.solPriceUsd}
        asOfIso={data.asOfIso}
        tierReport={data.tierReport}
      />

      <main className="mx-auto max-w-[1400px] space-y-10 px-4 py-6 sm:px-6 lg:px-8">
        {/* Empty-DB bunker state before `bun run sync` */}
        {isEmpty ? (
          <section className="border border-accent-amber/70 bg-bg-surface">
            <div className="flex items-center justify-between border-b border-border-strong bg-bg-elevated px-4 py-2.5 sm:px-5">
              <div className="flex items-center gap-2 font-display text-sm font-bold uppercase tracking-[0.08em] text-accent-amber">
                <Database className="h-4 w-4" aria-hidden="true" />
                <span>Awaiting Initial Snapshot Sync</span>
              </div>
              <span className="font-numeric text-xs text-text-muted">
                0 tokens indexed
              </span>
            </div>
            <div className="flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between">
              <div className="space-y-1.5">
                <h2 className="font-display text-xl font-bold uppercase tracking-[0.04em] text-text-primary">
                  Local SQLite database has 0 synced tokens
                </h2>
                <p className="max-w-2xl text-sm leading-relaxed text-text-secondary">
                  This board never displays mock or placeholder figures. Run the
                  sync pipeline to ingest live Solana launchpad pools, OHLCV
                  candles, and token metadata from CoinGecko and GeckoTerminal
                  into local SQLite.
                </p>
              </div>

              <div className="shrink-0 border border-border-strong bg-bg-recessed px-4 py-3 font-numeric text-xs text-text-primary">
                <div className="flex items-center gap-2 text-text-muted">
                  <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Run in project root</span>
                </div>
                <code className="mt-1.5 block text-sm font-semibold text-status-thriving">
                  bun run sync
                </code>
              </div>
            </div>
          </section>
        ) : null}

        {/* First Viewport: Barricade Integrity Wave Bar */}
        <section
          id="barricade-wave"
          className="border border-border-strong bg-bg-surface"
        >
          <div className="grid divide-y divide-border-hairline lg:grid-cols-[280px_minmax(0,1fr)_340px] lg:divide-x lg:divide-y-0">
            {/* Left: Monumental % OVERRUN */}
            <div className="flex min-w-0 flex-col justify-between bg-bg-elevated/55 p-4 sm:p-5">
              <div>
                <h1 className="font-display text-4xl font-bold uppercase leading-[0.95] tracking-[-0.02em] text-status-dead sm:text-5xl">
                  {formatPct(overrunPct)} OVERRUN
                </h1>
                <p className="mt-2.5 font-numeric text-xs text-text-primary">
                  {formatCount(data.totalTokens)} Solana tokens ·{" "}
                  {formatCount(data.activeLaunchpadCount)} sectors
                </p>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border-hairline pt-2.5 font-numeric text-[11px] text-text-muted">
                <span>Dead + Zombie share</span>
                <span>
                  {data.asOfIso
                    ? formatDateUtc(data.asOfIso, { includeTime: true })
                    : "Awaiting sync"}
                </span>
              </div>
            </div>

            {/* Center: Barricade Integrity Bar + Quick Command Links */}
            <div className="flex min-w-0 flex-col justify-between p-4 sm:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="font-display text-sm font-bold uppercase tracking-[0.08em] text-text-primary">
                  Barricade Integrity Across Tracked Launches
                </span>
                <span className="font-numeric text-xs text-text-secondary">
                  {isEmpty
                    ? "—"
                    : `${formatCount(aliveCount)} holding · ${formatCount(overrunCount)} fallen`}
                </span>
              </div>

              <BarricadeBar
                counts={data.overallOutcomeCounts}
                size="lg"
                showLegend
                animated
              />

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border-hairline pt-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-3 font-display uppercase tracking-[0.07em]">
                  <Link
                    href="#compare"
                    className="inline-flex items-center gap-1 text-accent-amber hover:text-text-primary"
                  >
                    <span>Compare Sectors</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                  <Link
                    href="#cohorts"
                    className="text-text-secondary hover:text-text-primary"
                  >
                    Cohort Waves
                  </Link>
                  <Link
                    href="#methodology"
                    className="text-text-secondary hover:text-text-primary"
                  >
                    Formula
                  </Link>
                </div>

                <a
                  href="/api/og/cohort/latest"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 border border-border-strong bg-bg-recessed px-2.5 py-1 font-numeric text-[11px] text-text-primary transition-colors hover:border-accent-amber hover:text-accent-amber"
                >
                  <Share2 className="h-3 w-3" aria-hidden="true" />
                  <span>Cohort OG PNG</span>
                </a>
              </div>
            </div>

            {/* Right: Median Rating + Compact 1d / 7d / 30d Survival Strip */}
            <div className="flex min-w-0 flex-col justify-between p-4 sm:p-5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-numeric text-[11px] uppercase tracking-wider text-text-muted">
                  Median Rating
                </span>
                <div className="font-numeric text-2xl font-bold text-text-primary sm:text-3xl">
                  {data.overallMedianScore !== null ? (
                    <>
                      <span className="text-accent-amber">
                        {formatScore(data.overallMedianScore)}
                      </span>
                      <span className="text-sm font-normal text-text-muted">
                        {" "}
                        / 100
                      </span>
                    </>
                  ) : (
                    <span className="text-text-muted">—</span>
                  )}
                </div>
              </div>

              <div className="mt-3 grid grid-cols-3 divide-x divide-border-hairline border border-border-strong bg-bg-recessed">
                <HorizonStripCell label="1d Surv" stat={data.overallSurvival1d} />
                <HorizonStripCell label="7d Surv" stat={data.overallSurvival7d} />
                <HorizonStripCell
                  label="30d Surv"
                  stat={data.overallSurvival30d}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Primary 2-Column Command View: Leaderboard + Weekly Dispatch */}
        <section className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_365px]">
          <div id="leaderboard" className="min-w-0 space-y-3">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="font-display text-2xl font-bold uppercase tracking-[0.04em] text-text-primary">
                  Sector Survival Leaderboard
                </h2>
                <p className="mt-0.5 text-xs text-text-secondary">
                  Solana bonding curves and graduated AMMs ranked by 1d / 7d /
                  30d survival odds, median score, and valuation milestones.
                </p>
              </div>
            </div>

            <LeaderboardTable rows={data.leaderboard} />

            <CoinGeckoAttribution variant="inline" />

            <div className="flex flex-wrap items-center justify-between gap-2 border border-border-hairline bg-bg-recessed px-3.5 py-2 text-[11px] text-text-muted">
              <span>
                Null horizons (<span className="font-numeric">—</span>) indicate
                no synced pools on that venue have reached the horizon age yet.
              </span>
              <span>
                Inactive venues returning 0 pools in live probes:{" "}
                {INACTIVE_SOLANA_LAUNCHPADS.map((lp) => lp.name).join(", ")}.
              </span>
            </div>
          </div>

          <div className="min-w-0">
            <WeeklyInsightCard note={data.weeklyNote} />
          </div>
        </section>

        {/* Below the Fold: Head-to-Head Sector Compare */}
        <SectorComparePanel rows={data.leaderboard} />

        {/* Cohort Survival Waves */}
        <section id="cohorts" className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold uppercase tracking-[0.04em] text-text-primary">
                Cohort Survival Waves
              </h2>
              <p className="mt-0.5 text-xs text-text-secondary">
                Launch mortality grouped by UTC creation week or day across all
                indexed Solana launchpads.
              </p>
            </div>

            <a
              href="/api/og/cohort/latest"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center gap-1.5 border border-accent-amber/80 bg-accent-amber-soft px-3 py-1.5 font-display text-xs font-bold uppercase tracking-[0.08em] text-accent-amber transition-colors hover:bg-accent-amber hover:text-bg-canvas"
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Open Cohort OG Card (PNG)</span>
            </a>
          </div>

          <CohortSurvivalChart
            weeklyCohorts={data.weeklyCohorts}
            dailyCohorts={data.dailyCohorts}
            launchpadFilterOptions={data.leaderboard.map((row) => ({
              slug: row.launchpadSlug,
              label: row.shortName,
            }))}
          />

          <CoinGeckoAttribution variant="inline" />
        </section>

        {/* Specimen Extremes Strip */}
        <section className="border border-border-strong bg-bg-surface">
          <div className="flex flex-col gap-1 border-b border-border-strong bg-bg-elevated px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div>
              <h2 className="font-display text-xl font-bold uppercase tracking-[0.05em] text-text-primary">
                Specimen Extremes
              </h2>
              <p className="mt-0.5 text-xs text-text-secondary">
                Highest-scoring active survivors contrasted against notable
                fallen pools from current SQLite snapshots.
              </p>
            </div>
            <span className="font-numeric text-xs text-text-muted">
              Click any specimen for OHLCV &amp; score breakdown
            </span>
          </div>

          <div className="grid divide-y divide-border-hairline lg:grid-cols-2 lg:divide-x lg:divide-y-0">
            <SpecimenColumn
              title="Top Thriving Survivors"
              subtitle="Sustained pool liquidity and active 24h trade flow"
              emptyText="No thriving tokens indexed yet. Run `bun run sync` to populate."
              tokens={data.topThrivingTokens}
              variant="thriving"
            />
            <SpecimenColumn
              title="Fallen & Dead Specimens"
              subtitle="Peak-valuation launches that drained or stalled"
              emptyText="No dead tokens indexed yet. Run `bun run sync` to populate."
              tokens={data.notableDeadTokens}
              variant="dead"
            />
          </div>
        </section>

        {/* Transparent Scoring Formula */}
        <FormulaExplainer spec={data.formulaSpec} />

        {/* Live vs. Analyst-Key Signal Scope */}
        <AnalystTierBanner tierReport={data.tierReport} />
      </main>

      <SiteFooter />
    </div>
  );
}

function HorizonStripCell({
  label,
  stat,
}: {
  label: string;
  stat: SurvivalHorizonStat;
}) {
  const unavailable = stat.ratePct === null;
  const toneClass = unavailable
    ? "text-text-muted"
    : (stat.ratePct ?? 0) >= 50
      ? "text-status-thriving"
      : (stat.ratePct ?? 0) >= 25
        ? "text-status-surviving"
        : "text-status-zombie";

  return (
    <div
      className="px-2.5 py-2"
      title={
        unavailable
          ? `Sample too young: 0 tokens eligible for ${label}`
          : `${stat.survivedCount} of ${stat.eligibleCount} tokens alive`
      }
    >
      <div className="font-numeric text-[10px] uppercase tracking-wider text-text-muted">
        {label}
      </div>
      <div className={`mt-0.5 font-numeric text-base font-bold ${toneClass}`}>
        {formatPct(stat.ratePct)}
      </div>
      <div className="font-numeric text-[10px] text-text-muted">
        n={formatCount(stat.eligibleCount)}
      </div>
    </div>
  );
}

function SpecimenColumn({
  title,
  subtitle,
  emptyText,
  tokens,
  variant,
}: {
  title: string;
  subtitle: string;
  emptyText: string;
  tokens: TokenWithOutcome[];
  variant: "thriving" | "dead";
}) {
  return (
    <div className="min-w-0">
      <div className="flex items-center justify-between gap-2 border-b border-border-hairline bg-bg-recessed px-4 py-2.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-2">
          {variant === "thriving" ? (
            <TrendingUp
              className="h-4 w-4 shrink-0 text-status-thriving"
              aria-hidden="true"
            />
          ) : (
            <Skull className="h-4 w-4 shrink-0 text-status-dead" aria-hidden="true" />
          )}
          <h3 className="font-display text-sm font-bold uppercase tracking-[0.06em] text-text-primary">
            {title}
          </h3>
        </div>
        <span className="hidden text-[11px] text-text-muted sm:inline">
          {subtitle}
        </span>
      </div>

      {tokens.length === 0 ? (
        <div className="px-4 py-8 text-center text-xs text-text-muted sm:px-5">
          {emptyText}
        </div>
      ) : (
        <div className="divide-y divide-border-hairline">
          {tokens.map((t) => (
            <Link
              key={t.tokenAddress}
              href={`/token/${t.tokenAddress}`}
              className="group flex min-w-0 items-center justify-between gap-2.5 px-4 py-3 transition-colors hover:bg-bg-elevated/60 sm:gap-3 sm:px-5"
            >
              <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
                <TokenAvatar
                  symbol={t.symbol}
                  name={t.name}
                  imageUrl={t.imageUrl}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="shrink-0 font-semibold text-text-primary transition-colors group-hover:text-accent-amber">
                      {t.symbol}
                    </span>
                    <span className="truncate text-xs text-text-muted">
                      {t.name}
                    </span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 font-numeric text-[11px] text-text-secondary">
                    <span>{t.launchpadSlug}</span>
                    <span>·</span>
                    <span>Liq {formatUsd(t.reserveUsd)}</span>
                    <span>·</span>
                    <span>Vol {formatUsd(t.volume24hUsd)}</span>
                    {variant === "dead" &&
                    t.outcome.estimatedDaysToDeath !== null ? (
                      <>
                        <span>·</span>
                        <span>
                          Died ~{formatDays(t.outcome.estimatedDaysToDeath)}
                        </span>
                      </>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="shrink-0">
                <OutcomeBadge
                  outcome={t.outcome.outcomeClass}
                  score={t.outcome.score}
                />
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
