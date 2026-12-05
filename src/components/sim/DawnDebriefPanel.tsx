import { ExternalLink, RotateCcw } from "lucide-react";
import type { TrenchDaySummary } from "@/lib/scoring/trench";
import { CoinGeckoAttribution } from "../CoinGeckoAttribution";
import { CopyButton } from "../CopyButton";
import { TrenchStats } from "../TrenchBucketsExplorer";
import { formatUsd } from "../Formatters";

export function DawnDebriefPanel({
  summary,
  ogPath,
  onReplay,
  onReport,
}: {
  summary: TrenchDaySummary;
  ogPath: string;
  onReplay: () => void;
  onReport: () => void;
}) {
  const { biggestRug, topSurvivor, biggestSwarm } = summary;
  return (
    <section
      aria-label="End-of-day summary"
      className="relative space-y-4 bg-bg-recessed p-5 lg:p-7"
    >
      <h2 className="max-w-2xl text-balance font-display text-3xl font-semibold sm:text-4xl">
        {summary.headline}
      </h2>
      <TrenchStats summary={summary} />
      <dl className="grid gap-3 sm:grid-cols-3">
        {[
          [
            "Biggest Rug",
            biggestRug &&
              `$${biggestRug.symbol} · ${formatUsd(biggestRug.volume24hUsd)} vol`,
          ],
          [
            "Top Clone Swarm",
            biggestSwarm &&
              `$${biggestSwarm.displaySymbol} · ${biggestSwarm.count} launches`,
          ],
          [
            "Top Survivor",
            topSurvivor
              ? `$${topSurvivor.symbol} · ${formatUsd(topSurvivor.reserveUsd)} liq.`
              : summary.counts.survivor > 0
                ? "None qualifies yet"
                : null,
          ],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-text-muted">{label}</dt>
            <dd className="mt-1 break-words text-sm">{value ?? "—"}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <button
          className="inline-flex items-center gap-1 bg-accent-amber px-3 py-2 font-semibold text-bg-canvas"
          onClick={onReplay}
        >
          <RotateCcw size={13} />
          Replay Day
        </button>
        <button className="px-2 py-2 text-accent-amber" onClick={onReport}>
          Open Trench Report
        </button>
        <CopyButton label="Copy X Recap" text={summary.xRecapText} />
        <a
          href={ogPath}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1"
        >
          Open 1200×630 PNG <ExternalLink size={12} />
        </a>
      </div>
      <CoinGeckoAttribution variant="compact" />
    </section>
  );
}
