"use client";

import { AlertTriangle, Check, Copy, FileText } from "lucide-react";
import { useState } from "react";
import type { WeeklyInsightNote } from "@/lib/contracts";
import {
  formatCount,
  formatPct,
  formatPriceUsd,
  formatScore,
} from "./Formatters";

interface WeeklyInsightCardProps {
  note: WeeklyInsightNote;
}

function buildMarkdownReport(note: WeeklyInsightNote): string {
  const lines: string[] = [
    `# ${note.headline}`,
    `_As of ${note.asOfDate} • Powered by CoinGecko API & GeckoTerminal_`,
    "",
    note.summaryParagraph,
    "",
  ];

  if (note.bullets.length > 0) {
    lines.push("## Key Findings");
    for (const b of note.bullets) {
      lines.push(`- ${b}`);
    }
    lines.push("");
  }

  if (note.dataCaveats.length > 0) {
    lines.push("## Methodology & Data Caveats");
    for (const c of note.dataCaveats) {
      lines.push(`- ${c}`);
    }
    lines.push("");
  }

  lines.push(
    "Source: Launchpad Survival (https://www.coingecko.com/en/api?utm_source=launchpad-survival&utm_medium=referral)",
  );
  return lines.join("\n");
}

export function WeeklyInsightCard({ note }: WeeklyInsightCardProps) {
  const [copied, setCopied] = useState(false);

  async function copyMarkdown() {
    try {
      await navigator.clipboard.writeText(buildMarkdownReport(note));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section
      id="weekly-note"
      className="rounded-xl border border-border-hairline bg-bg-surface p-5 sm:p-6"
    >
      <div className="flex flex-col gap-3 border-b border-border-hairline pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded border border-status-surviving/30 bg-status-surviving/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-status-surviving">
              <FileText className="h-3 w-3" aria-hidden="true" />
              Auto-Written Weekly Research Note
            </span>
            <span className="font-mono text-xs text-text-muted">
              As of {note.asOfDate}
            </span>
          </div>
          <h2 className="font-display mt-2 text-xl font-semibold tracking-tight text-text-primary sm:text-2xl">
            {note.headline}
          </h2>
        </div>

        <button
          type="button"
          onClick={copyMarkdown}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border-strong bg-bg-elevated px-3 py-1.5 text-xs font-medium text-text-primary transition-colors hover:border-status-surviving/60 hover:text-status-surviving"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-status-thriving" aria-hidden="true" />
              <span className="text-status-thriving">Copied Markdown</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Copy Markdown</span>
            </>
          )}
        </button>
      </div>

      {/* Snapshot metrics bar inside the note */}
      <dl className="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-border-hairline bg-bg-elevated/40 p-3.5 text-xs sm:grid-cols-3 lg:grid-cols-6">
        <div>
          <dt className="text-text-muted">Tracked Tokens</dt>
          <dd className="font-numeric mt-0.5 text-sm font-semibold text-text-primary">
            {formatCount(note.statsSnapshot.totalTokens)}
          </dd>
        </div>
        <div>
          <dt className="text-text-muted">Active Venues</dt>
          <dd className="font-numeric mt-0.5 text-sm font-semibold text-text-primary">
            {formatCount(note.statsSnapshot.activeLaunchpads)}
          </dd>
        </div>
        <div>
          <dt className="text-text-muted">1d Survival</dt>
          <dd className="font-numeric mt-0.5 text-sm font-semibold text-text-primary">
            {formatPct(note.statsSnapshot.overallSurvival1dPct)}
          </dd>
        </div>
        <div>
          <dt className="text-text-muted">7d Survival</dt>
          <dd className="font-numeric mt-0.5 text-sm font-semibold text-text-primary">
            {formatPct(note.statsSnapshot.overallSurvival7dPct)}
          </dd>
        </div>
        <div>
          <dt className="text-text-muted">30d Survival</dt>
          <dd className="font-numeric mt-0.5 text-sm font-semibold text-text-primary">
            {formatPct(note.statsSnapshot.overallSurvival30dPct)}
          </dd>
        </div>
        <div>
          <dt className="text-text-muted">Median Score / SOL</dt>
          <dd className="font-numeric mt-0.5 text-sm font-semibold text-text-primary">
            {formatScore(note.statsSnapshot.medianScoreOverall)} •{" "}
            {formatPriceUsd(note.statsSnapshot.solPriceUsd)}
          </dd>
        </div>
      </dl>

      <p className="mt-4 text-sm leading-relaxed text-text-secondary sm:text-[15px]">
        {note.summaryParagraph}
      </p>

      {note.bullets.length > 0 ? (
        <ul className="mt-4 space-y-2 border-l-2 border-status-surviving/40 pl-4">
          {note.bullets.map((bullet, idx) => (
            <li
              key={idx}
              className="text-sm leading-relaxed text-text-primary"
            >
              {bullet}
            </li>
          ))}
        </ul>
      ) : null}

      {note.dataCaveats.length > 0 ? (
        <div className="mt-5 rounded-lg border border-status-zombie/25 bg-status-zombie/5 p-3.5">
          <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-status-zombie">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Data Scope &amp; Caveats</span>
          </div>
          <ul className="mt-2 space-y-1 text-xs leading-relaxed text-text-secondary">
            {note.dataCaveats.map((caveat, idx) => (
              <li key={idx}>• {caveat}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
