"use client";

import { ArrowRight, RotateCcw, Share2, Sunrise } from "lucide-react";
import { formatCount, formatPct } from "@/components/Formatters";
import type { SimDawnDebrief } from "@/lib/sim";

interface Props {
  debrief: SimDawnDebrief;
  hasNext: boolean;
  onNext: () => void;
  onReplay: () => void;
  onReplaySector: () => void;
  onAnalyst: () => void;
}

const button =
  "inline-flex items-center justify-center gap-2 border border-border-strong px-3 py-2 text-sm hover:border-accent-amber disabled:opacity-50";

export function DawnDebriefPanel({
  debrief,
  hasNext,
  onNext,
  onReplay,
  onReplaySector,
  onAnalyst,
}: Props) {
  return (
    <section
      aria-label="Dawn mortality debrief"
      className="border-t border-border-strong bg-bg-surface"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 bg-bg-elevated px-4 py-3">
        <h2 className="flex items-center gap-2 font-display text-2xl font-bold uppercase">
          <Sunrise size={21} /> Dawn Mortality Debrief
        </h2>
        <span className="font-numeric text-xs text-text-secondary">
          {debrief.sectorLabel} · Wave {debrief.waveNumber}
        </span>
      </div>
      <div className="space-y-3 p-4">
        <h3 className="font-display text-xl font-bold uppercase">
          {debrief.barricadeHeld ? "Barricade held" : "Barricade breached"}
        </h3>
        <p className="text-sm text-text-secondary">
          Integrity {formatPct(debrief.barricadeIntegrityPct)} ·{" "}
          {debrief.neutralizedCount} neutralized · {debrief.shotsFired} shots
          fired
        </p>
        <h4 className="font-display text-base font-semibold uppercase">
          Sector outcomes · {formatCount(debrief.realTotalTokens)} tokens
        </h4>
        <dl className="flex flex-wrap items-center gap-x-5 gap-y-2 border-y border-border-hairline py-3">
          {(
            [
              ["Thriving", debrief.realThrivingCount, "text-status-thriving"],
              [
                "Surviving",
                debrief.realSurvivingCount,
                "text-status-surviving",
              ],
              ["Zombie", debrief.realZombieCount, "text-status-zombie"],
              ["Dead", debrief.realDeadCount, "text-status-dead"],
            ] as const
          ).map(([label, count, tone]) => (
            <div className="flex items-baseline gap-2" key={label}>
              <dt className="text-sm text-text-secondary">{label}</dt>
              <dd className={`font-numeric text-sm ${tone}`}>
                {formatCount(count)}
              </dd>
            </div>
          ))}
        </dl>
        <p className="break-words text-sm">
          Top surviving defender{" "}
          <strong>{debrief.topDefender?.symbol ?? "None"}</strong> · Deadliest
          hostile <strong>{debrief.deadliestHostile?.symbol ?? "None"}</strong>
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={button + " bg-accent-amber font-semibold text-bg-canvas"}
            onClick={onNext}
            disabled={!hasNext}
          >
            Next Wave <ArrowRight size={15} />
          </button>
          <button type="button" className={button} onClick={onReplay}>
            <RotateCcw size={15} /> Replay Wave
          </button>
          {debrief.waveNumber > 1 && (
            <button type="button" className={button} onClick={onReplaySector}>
              Replay Sector
            </button>
          )}
          <a
            className={button}
            href={debrief.ogCardPath}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Share2 size={15} />
            Share OG Card
          </a>
          <button type="button" className={button} onClick={onAnalyst}>
            Inspect in Analyst Mode
          </button>
        </div>
      </div>
    </section>
  );
}
