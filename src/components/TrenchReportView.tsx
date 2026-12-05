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

const title = "mb-4 font-display text-3xl font-semibold";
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
        <div className="overflow-x-auto">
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
                <tr key={row.launchpadSlug} className="hover:bg-bg-surface">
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
        <div className="grid gap-px bg-border-hairline sm:grid-cols-2 lg:grid-cols-5">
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

/** Print layout shared by the cohort and launchpad image routes. */
export function TrenchShareCard({
  summary,
  launchpad,
  date,
}: {
  summary?: TrenchDaySummary;
  launchpad?: string;
  date?: string;
}) {
  const headline = !summary?.totalTokens
    ? "Awaiting synced launches"
    : launchpad
      ? `${launchpad} · ${summary.survivalRatePct}% of ${summary.totalTokens} tracked survived`
      : `${summary.casualtyRatePct}% of ${summary.totalTokens} tracked launches fell`;
  const sampleLine = summary?.totalTokens
    ? `Sample of ${summary.totalTokens} launches tracked via GeckoTerminal${summary.sample.firstLaunchIso && summary.sample.lastLaunchIso ? `, launched ${summary.sample.firstLaunchIso.slice(0, 10)} → ${summary.sample.lastLaunchIso.slice(0, 10)}` : ""} · not every launch`
    : null;
  const counts = summary?.counts;
  const stats = [
    ["RUGS", counts?.rug, "#ee766c"],
    ["COPYCATS", counts?.copycat, "#e8a828"],
    ["DEAD & ZOMBIE", counts && counts.dead + counts.zombie, "#a7b19e"],
    ["SURVIVORS", counts?.survivor, "#4aba6a"],
  ] as const;
  const highlights = [
    [
      "Top Survivor",
      summary?.topSurvivor
        ? `$${summary.topSurvivor.symbol}`
        : summary?.counts.survivor
          ? "None qualifies yet"
          : null,
    ],
    ["Biggest Rug", summary?.biggestRug && `$${summary.biggestRug.symbol}`],
    [
      "Biggest Clone Swarm",
      summary?.biggestSwarm &&
        `$${summary.biggestSwarm.displaySymbol} × ${summary.biggestSwarm.count}`,
    ],
  ] as const;
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: "100%",
        height: "100%",
        justifyContent: "space-between",
        padding: "38px 48px",
        background: "#111410",
        color: "#ece8dc",
        fontFamily: "sans-serif",
        borderTop: "8px solid #e8a828",
      }}
    >
      <div
        style={{
          display: "flex",
          fontSize: 62,
          lineHeight: 1.04,
          fontWeight: 700,
          textTransform: "uppercase",
          letterSpacing: -2,
        }}
      >
        {headline}
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          fontSize: 25,
        }}
      >
        <span style={{ color: "#e8a828", fontWeight: 700 }}>
          A DAY IN THE TRENCHES
        </span>
        <span>{date ?? "—"} · SOLANA</span>
      </div>
      {sampleLine && (
        <div style={{ display: "flex", fontSize: 19, color: "#a7b19e" }}>
          {sampleLine}
        </div>
      )}
      <div style={{ display: "flex", gap: 4 }}>
        {stats.map(([label, value, color]) => (
          <div
            key={label}
            style={{
              display: "flex",
              flexDirection: "column",
              flex: 1,
              background: "#1f261c",
              padding: "16px 20px",
            }}
          >
            <span style={{ fontSize: 54, fontWeight: 700, color }}>
              {value ?? "—"}
            </span>
            <span style={{ fontSize: 19 }}>{label}</span>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", gap: 24 }}>
        {highlights
          .filter(([, v]) => v)
          .map(([label, v]) => (
            <div
              key={label}
              style={{ display: "flex", flex: 1, flexDirection: "column" }}
            >
              <span style={{ fontSize: 18, color: "#a7b19e" }}>{label}</span>
              <span style={{ fontSize: 25 }}>
                {v && v.length > 21 ? v.slice(0, 20) + "…" : v}
              </span>
            </div>
          ))}
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          paddingTop: 18,
          borderTop: "1px solid #3b4635",
          fontSize: 20,
          color: "#a7b19e",
        }}
      >
        <span>Launchpad Survival · dayinthetrenches.vercel.app</span>
        <span>Data by CoinGecko API &amp; GeckoTerminal · Solana Onchain</span>
      </div>
    </div>
  );
}
