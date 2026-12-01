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
import { CohortSurvivalChart } from "@/components/CohortSurvivalChart";
import { CoinGeckoAttribution } from "@/components/CoinGeckoAttribution";
import {
  formatCount,
  formatDateUtc,
  formatDays,
  formatPct,
  formatPriceUsd,
  formatScore,
  formatUsd,
} from "@/components/Formatters";
import { FormulaExplainer } from "@/components/FormulaExplainer";
import { LeaderboardTable } from "@/components/LeaderboardTable";
import { OutcomeBadge } from "@/components/OutcomeBadge";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { TokenAvatar } from "@/components/TokenAvatar";
import { WeeklyInsightCard } from "@/components/WeeklyInsightCard";
import { getDashboardData } from "@/lib/app-data";
import {
  INACTIVE_SOLANA_LAUNCHPADS,
  OUTCOME_CLASS_META,
  type OutcomeClass,
  type SurvivalHorizonStat,
  type TokenWithOutcome,
} from "@/lib/contracts";

export const dynamic = "force-dynamic";

const OUTCOME_KEYS: OutcomeClass[] = [
  "thriving",
  "surviving",
  "zombie",
  "dead",
];

export default async function HomePage() {
  const data = await getDashboardData();
  const isEmpty = data.totalTokens === 0;
  const latestCohortKey =
    data.weeklyCohorts.length > 0
      ? [...data.weeklyCohorts].sort((a, b) =>
          a.cohortKey.localeCompare(b.cohortKey),
        )[data.weeklyCohorts.length - 1]?.cohortKey ?? "latest"
      : "latest";

  return (
    <div className="min-h-screen bg-bg-canvas text-text-primary">
      <SiteHeader
        asOfIso={data.asOfIso}
        solPriceUsd={data.solPriceUsd}
        tierReport={data.tierReport}
      />

      <main className="mx-auto max-w-7xl space-y-10 px-4 py-8 sm:px-6 sm:py-10">
        {/* Hero Header */}
        <section className="space-y-6">
          <div className="flex flex-col gap-4 border-b border-border-hairline pb-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded border border-status-surviving/30 bg-status-surviving/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.18em] text-status-surviving">
                  Solana Onchain Cohort Study
                </span>
                <span className="font-mono text-xs text-text-muted">
                  1d / 7d / 30d Liquidity Mortality
                </span>
              </div>
              <h1 className="font-display text-3xl font-semibold tracking-tight text-text-primary sm:text-4xl lg:text-[42px] lg:leading-[1.12]">
                How Many Solana Launchpad Tokens Survive Past Launch Hype?
              </h1>
              <p className="text-sm leading-relaxed text-text-secondary sm:text-base">
                Tracking real pool liquidity, trading flow, peak drawdown, and
                survival horizons across Solana bonding curves and graduated
                AMMs—computed strictly from live CoinGecko &amp; GeckoTerminal
                snapshots with zero fabricated baselines.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href={`/api/og/cohort/${latestCohortKey}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md border border-border-strong bg-bg-surface px-3.5 py-2 text-xs font-medium text-text-primary transition-colors hover:border-status-surviving/60 hover:text-status-surviving"
              >
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Shareable Latest Cohort Card</span>
              </a>
              <Link
                href="#methodology"
                className="inline-flex items-center gap-1.5 rounded-md border border-border-hairline bg-bg-elevated/60 px-3.5 py-2 text-xs font-medium text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary"
              >
                <span>Scoring Rules</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Empty state banner before `bun run sync` */}
          {isEmpty ? (
            <div className="rounded-xl border border-status-surviving/30 bg-bg-surface p-5 sm:p-6">
              <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-status-surviving">
                    <Database className="h-4 w-4" aria-hidden="true" />
                    <span>Awaiting Initial Snapshot Sync</span>
                  </div>
                  <h2 className="font-display text-lg font-semibold text-text-primary">
                    Local SQLite database has 0 synced tokens
                  </h2>
                  <p className="max-w-2xl text-sm leading-relaxed text-text-secondary">
                    This index never displays mock or placeholder numbers. Run
                    the sync pipeline to ingest live Solana launchpad pools,
                    OHLCV candles, and token metadata from CoinGecko and
                    GeckoTerminal into local SQLite.
                  </p>
                </div>

                <div className="shrink-0 rounded-lg border border-border-strong bg-bg-canvas px-4 py-3 font-mono text-xs text-text-primary">
                  <div className="flex items-center gap-2 text-text-muted">
                    <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Run in project root</span>
                  </div>
                  <code className="mt-1.5 block text-sm font-semibold text-status-thriving">
                    bun run sync
                  </code>
                </div>
              </div>
            </div>
          ) : null}

          {/* Hero KPI Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <KpiCard
              label="Tracked Tokens"
              value={formatCount(data.totalTokens)}
              sub={`${formatCount(data.activeLaunchpadCount)} active launchpads`}
            />
            <SurvivalKpiCard
              label="1d Survival"
              stat={data.overallSurvival1d}
              horizon="1d"
            />
            <SurvivalKpiCard
              label="7d Survival"
              stat={data.overallSurvival7d}
              horizon="7d"
            />
            <SurvivalKpiCard
              label="30d Survival"
              stat={data.overallSurvival30d}
              horizon="30d"
            />
            <KpiCard
              label="Median Score"
              value={
                data.overallMedianScore !== null
                  ? `${formatScore(data.overallMedianScore)}/100`
                  : "—"
              }
              sub={
                isEmpty
                  ? "No scored tokens yet"
                  : "Composite survival & liquidity"
              }
            />
            <KpiCard
              label="SOL / As-Of"
              value={formatPriceUsd(data.solPriceUsd)}
              sub={
                data.asOfIso
                  ? formatDateUtc(data.asOfIso, { includeTime: true })
                  : "Awaiting bun run sync"
              }
            />
          </div>

          {/* Overall Outcome Class Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {OUTCOME_KEYS.map((key) => {
              const meta = OUTCOME_CLASS_META[key];
              const count = data.overallOutcomeCounts[key];
              const sharePct =
                data.totalTokens > 0
                  ? (count / data.totalTokens) * 100
                  : null;
              return (
                <div
                  key={key}
                  className="flex items-center justify-between rounded-lg border border-border-hairline bg-bg-surface px-4 py-3"
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs font-medium text-text-secondary">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: meta.colorHex }}
                      />
                      <span>{meta.label}</span>
                    </div>
                    <div className="font-numeric mt-1 text-xl font-semibold text-text-primary">
                      {data.totalTokens > 0 ? formatCount(count) : "—"}
                    </div>
                  </div>
                  <div className="font-numeric text-right text-xs text-text-muted">
                    {formatPct(sharePct)}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Main Launchpad Leaderboard */}
        <section className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="font-display text-xl font-semibold tracking-tight text-text-primary">
                Launchpad Survival Leaderboard
              </h2>
              <p className="mt-0.5 text-xs text-text-secondary">
                Compare survival horizons, median scores, outcome splits, and
                valuation milestones across Solana launchpad venues.
              </p>
            </div>
            <CoinGeckoAttribution variant="inline" />
          </div>

          <LeaderboardTable rows={data.leaderboard} />

          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-text-muted">
            <span>
              Null survival rates (<span className="font-mono">—</span>) mean no
              tracked pools on that venue have reached the horizon age yet
              (sample too young).
            </span>
            <span>
              Inactive venues returning 0 pools in live probes:{" "}
              {INACTIVE_SOLANA_LAUNCHPADS.map((lp) => lp.name).join(", ")}.
            </span>
          </div>
        </section>

        {/* Cohort Survival Explorer */}
        <section className="space-y-3">
          <CohortSurvivalChart
            weeklyCohorts={data.weeklyCohorts}
            dailyCohorts={data.dailyCohorts}
            launchpadFilterOptions={data.leaderboard.map((row) => ({
              slug: row.launchpadSlug,
              label: row.shortName,
            }))}
          />
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <CoinGeckoAttribution variant="inline" />
            <a
              href={`/api/og/cohort/${latestCohortKey}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-status-surviving hover:underline"
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Share latest cohort PNG ({latestCohortKey})</span>
            </a>
          </div>
        </section>

        {/* Auto-Written Weekly Insight Note */}
        <WeeklyInsightCard note={data.weeklyNote} />

        {/* Notable Outcomes Spotlight */}
        <section className="grid gap-5 lg:grid-cols-2">
          <SpotlightColumn
            title="Top Thriving Tokens"
            subtitle="Highest composite survival scores with active liquidity & 24h trade flow"
            emptyText="No thriving tokens indexed yet. Run `bun run sync` to populate."
            tokens={data.topThrivingTokens}
            variant="thriving"
          />
          <SpotlightColumn
            title="Notable Dead Tokens"
            subtitle="Collapsed liquidity or effectively untraded pools illustrating mortality speed"
            emptyText="No dead tokens indexed yet. Run `bun run sync` to populate."
            tokens={data.notableDeadTokens}
            variant="dead"
          />
        </section>

        {/* Transparent Scoring Formula */}
        <FormulaExplainer spec={data.formulaSpec} />

        {/* API Tier Capability Matrix */}
        <AnalystTierBanner tierReport={data.tierReport} />
      </main>

      <SiteFooter />
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub: string;
}) {
  return (
    <div className="rounded-lg border border-border-hairline bg-bg-surface px-4 py-3.5">
      <div className="font-mono text-[10px] uppercase tracking-wider text-text-muted">
        {label}
      </div>
      <div className="font-numeric mt-1.5 text-xl font-semibold text-text-primary sm:text-2xl">
        {value}
      </div>
      <div className="mt-1 truncate text-[11px] text-text-secondary">{sub}</div>
    </div>
  );
}

function SurvivalKpiCard({
  label,
  stat,
  horizon,
}: {
  label: string;
  stat: SurvivalHorizonStat;
  horizon: string;
}) {
  const unavailable = stat.ratePct === null;
  return (
    <div
      className="rounded-lg border border-border-hairline bg-bg-surface px-4 py-3.5"
      title={
        unavailable
          ? `Sample too young: 0 tokens have reached ${horizon} age`
          : `${stat.survivedCount} of ${stat.eligibleCount} tokens alive at ${horizon}`
      }
    >
      <div className="font-mono text-[10px] uppercase tracking-wider text-text-muted">
        {label}
      </div>
      <div
        className={`font-numeric mt-1.5 text-xl font-semibold sm:text-2xl ${
          unavailable
            ? "text-text-muted"
            : (stat.ratePct ?? 0) >= 50
              ? "text-status-thriving"
              : "text-status-surviving"
        }`}
      >
        {formatPct(stat.ratePct)}
      </div>
      <div className="font-numeric mt-1 text-[11px] text-text-secondary">
        {unavailable
          ? "Sample too young (n=0)"
          : `${formatCount(stat.survivedCount)}/${formatCount(stat.eligibleCount)} alive`}
      </div>
    </div>
  );
}

function SpotlightColumn({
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
    <div className="rounded-xl border border-border-hairline bg-bg-surface p-5">
      <div className="flex items-start justify-between gap-2 border-b border-border-hairline pb-3.5">
        <div>
          <div className="flex items-center gap-2">
            {variant === "thriving" ? (
              <TrendingUp
                className="h-4 w-4 text-status-thriving"
                aria-hidden="true"
              />
            ) : (
              <Skull
                className="h-4 w-4 text-status-dead"
                aria-hidden="true"
              />
            )}
            <h2 className="font-display text-base font-semibold text-text-primary">
              {title}
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-text-secondary">{subtitle}</p>
        </div>
      </div>

      {tokens.length === 0 ? (
        <div className="mt-4 rounded-lg border border-dashed border-border-strong bg-bg-elevated/30 px-4 py-8 text-center text-xs text-text-muted">
          {emptyText}
        </div>
      ) : (
        <div className="mt-3 divide-y divide-border-hairline">
          {tokens.map((t) => (
            <Link
              key={t.tokenAddress}
              href={`/token/${t.tokenAddress}`}
              className="group flex items-center justify-between gap-3 py-3 transition-colors hover:bg-bg-elevated/30"
            >
              <div className="flex min-w-0 items-center gap-3">
                <TokenAvatar
                  symbol={t.symbol}
                  name={t.name}
                  imageUrl={t.imageUrl}
                  size="sm"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-text-primary group-hover:text-status-surviving">
                      {t.symbol}
                    </span>
                    <span className="truncate text-xs text-text-muted">
                      {t.name}
                    </span>
                  </div>
                  <div className="font-numeric mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-text-secondary">
                    <span>{t.launchpadSlug}</span>
                    <span>•</span>
                    <span>Liq {formatUsd(t.reserveUsd)}</span>
                    <span>•</span>
                    <span>Vol {formatUsd(t.volume24hUsd)}</span>
                    {variant === "dead" &&
                    t.outcome.estimatedDaysToDeath !== null ? (
                      <>
                        <span>•</span>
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
