import Link from "next/link";
import type { ScoringFormulaSpec } from "@/lib/contracts";
import {
  VERDICT_META,
  type CopycatSwarm,
  type LaunchpadTrenchRow,
  type TrenchDaySummary,
  type TrenchVerdict,
} from "@/lib/scoring/trench";
import { ShareCardPreview } from "./ShareCardPreview";
import { CopyButton } from "./CopyButton";
import { SwarmDetails, VerdictBadge } from "./TrenchBucketsExplorer";
import { CoinGeckoAttribution } from "./CoinGeckoAttribution";
import { formatPct } from "./Formatters";

const title = "mb-4 font-display text-3xl font-semibold uppercase tracking-wide";
const headings = [
  "Launchpad",
  "Tracked",
  "Survivors",
  "Rugs",
  "Copycats",
  "Dead / Zombie",
  "Survival %",
];
const verdicts: TrenchVerdict[] = [
  "survivor",
  "rug",
  "copycat",
  "zombie",
  "dead",
];

export function TrenchReportView({
  summary,
  rows,
  swarms,
  formula,
  ogPath,
}: {
  summary: TrenchDaySummary;
  rows: LaunchpadTrenchRow[];
  swarms: CopycatSwarm[];
  formula: ScoringFormulaSpec;
  ogPath: string;
}) {
  return (
    <div className="space-y-10">
      <section className="grid items-start gap-6 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <h2 className="max-w-2xl text-balance font-display text-3xl font-semibold leading-tight sm:text-4xl">
            {summary.headline}
          </h2>
          <ul className="my-5 max-w-prose space-y-3 border-y border-border-hairline py-4 text-sm leading-relaxed text-text-secondary">
            {summary.briefBullets.map((line) => (
              <li
                className="list-inside list-disc marker:text-accent-amber"
                key={line}
              >
                {line}
              </li>
            ))}
          </ul>
          <CopyButton label="Copy X Thread" text={summary.xRecapText} />
        </div>
        <div className="min-w-0 [&>section>div:first-child]:flex-col [&>section>div:first-child]:items-start">
          <ShareCardPreview
            title="Daily Trench Card"
            subtitle={summary.windowLabel}
            imagePath={ogPath}
          />
        </div>
      </section>
      <section>
        <h2 className={title}>Launchpad Survival</h2>
        <div className="overflow-x-auto border border-border-hairline bg-bg-surface">
          <table className="w-full min-w-[620px] text-right text-sm">
            <thead className="bg-bg-elevated font-numeric text-xs text-text-secondary">
              <tr>
                {headings.map((h) => (
                  <th key={h} scope="col" className="p-3 first:text-left">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border-hairline">
              {rows.map((row) => (
                <tr key={row.launchpadSlug} className="hover:bg-bg-elevated/50">
                  <th scope="row" className="text-left">
                    <Link
                      className="block p-3 text-accent-amber hover:underline"
                      href={`/launchpad/${row.launchpadSlug}`}
                    >
                      {row.shortName}
                    </Link>
                  </th>
                  {[
                    row.totalTokens,
                    row.survivorsCount,
                    row.rugsCount,
                    row.copycatsCount,
                    row.deadCount + row.zombiesCount,
                    formatPct(row.survivalRatePct),
                  ].map((v, i) => (
                    <td key={headings[i + 1]} className="p-3 font-numeric">
                      {v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && (
          <p className="py-4 text-text-muted">No launches synced.</p>
        )}
        <CoinGeckoAttribution variant="compact" className="mt-3" />
      </section>
      <section>
        <h2 className={title}>Clone Swarm Watch</h2>
        {swarms.length ? (
          <div className="grid items-start gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {swarms.slice(0, 6).map((s) => (
              <SwarmDetails key={s.normalizedSymbol} swarm={s} />
            ))}
          </div>
        ) : (
          <p className="text-text-secondary">
            No duplicate ticker swarms in this scope.
          </p>
        )}
      </section>
      <section>
        <h2 className={title}>How We Classify</h2>
        <div className="grid gap-px border border-border-hairline bg-border-hairline sm:grid-cols-2 lg:grid-cols-5">
          {verdicts.map((v) => (
            <article key={v} className="bg-bg-surface p-4">
              <VerdictBadge
                verdict={v}
                label={VERDICT_META[v].label.toUpperCase()}
              />
              <p className="mt-3 text-sm leading-relaxed text-text-secondary">
                {VERDICT_META[v].description}
              </p>
            </article>
          ))}
        </div>
        <details className="mt-4 border-y border-border-hairline py-3 text-sm">
          <summary className="cursor-pointer text-accent-amber">
            Scoring weights and missing observations
          </summary>
          <ul className="my-3 space-y-1">
            {formula.components.map((c) => (
              <li key={c.key}>
                <b>{c.baseWeight}%</b> · {c.label}
              </li>
            ))}
          </ul>
          <p className="text-text-secondary">{formula.reweightingPolicy}</p>
        </details>
      </section>
    </div>
  );
}
