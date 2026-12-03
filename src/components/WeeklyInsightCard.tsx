"use client";

import {
  AlertTriangle,
  Check,
  ChevronRight,
  Copy,
  MessageSquareText,
  Minus,
  Radio,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { WeeklyInsightNote } from "@/lib/contracts";
import { CoinGeckoAttribution } from "./CoinGeckoAttribution";
import {
  formatCount,
  formatPct,
  formatPriceUsd,
  formatScore,
} from "./Formatters";

interface WeeklyInsightCardProps {
  note: WeeklyInsightNote;
}

type CopyMode = "markdown" | "thread";

const COINGECKO_ATTRIBUTION_URL =
  "https://www.coingecko.com/en/api?utm_source=launchpad-survival&utm_medium=referral";

function buildMarkdownReport(note: WeeklyInsightNote): string {
  const { statsSnapshot } = note;
  const medianScoreText =
    statsSnapshot.medianScoreOverall !== null
      ? `${formatScore(statsSnapshot.medianScoreOverall)}/100`
      : "—";

  const lines: string[] = [
    `# ${note.headline}`,
    `_Safehouse Radio Weekly Dispatch · As of ${note.asOfDate} · Powered by CoinGecko API & GeckoTerminal_`,
    "",
    `- **Tracked Tokens:** ${formatCount(statsSnapshot.totalTokens)} (${formatCount(statsSnapshot.activeLaunchpads)} active launchpads)`,
    `- **Survival Rates:** 1d ${formatPct(statsSnapshot.overallSurvival1dPct)} | 7d ${formatPct(statsSnapshot.overallSurvival7dPct)} | 30d ${formatPct(statsSnapshot.overallSurvival30dPct)}`,
    `- **Median Score:** ${medianScoreText} · **SOL Spot:** ${formatPriceUsd(statsSnapshot.solPriceUsd)}`,
    "",
    note.summaryParagraph,
    "",
  ];

  if (note.bullets.length > 0) {
    lines.push("## Key Findings");
    for (const bullet of note.bullets) {
      lines.push(`- ${bullet}`);
    }
    lines.push("");
  }

  if (note.dataCaveats.length > 0) {
    lines.push("## Data Caveats");
    for (const caveat of note.dataCaveats) {
      lines.push(`- ${caveat}`);
    }
    lines.push("");
  }

  lines.push(
    `Attribution: Powered by CoinGecko API (${COINGECKO_ATTRIBUTION_URL}) & GeckoTerminal.`,
  );
  return lines.join("\n");
}

function buildXThread(note: WeeklyInsightNote): string {
  const { statsSnapshot } = note;
  const medianScoreText =
    statsSnapshot.medianScoreOverall !== null
      ? `${formatScore(statsSnapshot.medianScoreOverall)}/100`
      : "—";

  const posts: string[] = [];

  posts.push(
    [
      note.headline,
      "",
      note.summaryParagraph,
      "",
      `Tracked: ${formatCount(statsSnapshot.totalTokens)} Solana tokens across ${formatCount(statsSnapshot.activeLaunchpads)} launchpads`,
      `1d: ${formatPct(statsSnapshot.overallSurvival1dPct)} | 7d: ${formatPct(statsSnapshot.overallSurvival7dPct)} | 30d: ${formatPct(statsSnapshot.overallSurvival30dPct)}`,
      `Median Score: ${medianScoreText} | SOL: ${formatPriceUsd(statsSnapshot.solPriceUsd)}`,
    ].join("\n"),
  );

  for (const bullet of note.bullets) {
    posts.push(bullet);
  }

  const closingLines = [
    `Snapshot as of ${note.asOfDate}.`,
    ...(note.dataCaveats.length > 0
      ? [`Data caveats: ${note.dataCaveats[0]}`]
      : []),
    "",
    "Powered by CoinGecko API & GeckoTerminal:",
    COINGECKO_ATTRIBUTION_URL,
  ];
  posts.push(closingLines.join("\n"));

  const total = posts.length;
  return posts.map((post, idx) => `${idx + 1}/${total} ${post}`).join("\n\n---\n\n");
}

export function WeeklyInsightCard({ note }: WeeklyInsightCardProps) {
  const [copiedMode, setCopiedMode] = useState<CopyMode | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  async function handleCopy(mode: CopyMode) {
    const payload =
      mode === "markdown" ? buildMarkdownReport(note) : buildXThread(note);
    try {
      await navigator.clipboard.writeText(payload);
      setCopiedMode(mode);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => setCopiedMode(null), 1800);
    } catch {
      setCopiedMode(null);
    }
  }

  const snapshotCells = [
    {
      label: "Tracked",
      value: formatCount(note.statsSnapshot.totalTokens),
    },
    {
      label: "Active Venues",
      value: formatCount(note.statsSnapshot.activeLaunchpads),
    },
    {
      label: "1d Survival",
      value: formatPct(note.statsSnapshot.overallSurvival1dPct),
    },
    {
      label: "7d Survival",
      value: formatPct(note.statsSnapshot.overallSurvival7dPct),
    },
    {
      label: "30d Survival",
      value: formatPct(note.statsSnapshot.overallSurvival30dPct),
    },
    {
      label: "Median / SOL",
      value: `${
        note.statsSnapshot.medianScoreOverall !== null
          ? formatScore(note.statsSnapshot.medianScoreOverall)
          : "—"
      } / ${formatPriceUsd(note.statsSnapshot.solPriceUsd)}`,
    },
  ];

  return (
    <section
      id="weekly-note"
      aria-label="Safehouse Radio Weekly Dispatch"
      className="border border-border-strong bg-bg-surface"
    >
      {/* Dispatch Header — heading leads directly with zero kicker above it */}
      <div className="border-b border-border-strong bg-bg-elevated px-4 py-4 sm:px-5">
        <h3 className="font-display text-xl font-bold uppercase tracking-[0.02em] leading-snug text-text-primary sm:text-2xl">
          {note.headline}
        </h3>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 font-numeric text-[11px] uppercase tracking-wider">
            <span className="inline-flex items-center gap-1.5 border border-accent-amber/60 bg-accent-amber-soft px-2 py-0.5 font-semibold text-accent-amber">
              <Radio className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>Safehouse Radio</span>
            </span>
            <span className="text-text-muted">As of {note.asOfDate}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleCopy("markdown")}
              className="inline-flex items-center gap-1.5 border border-border-strong bg-bg-recessed px-2.5 py-1.5 font-numeric text-[11px] font-medium uppercase tracking-wider text-text-primary transition-colors hover:border-accent-amber hover:text-accent-amber"
            >
              {copiedMode === "markdown" ? (
                <>
                  <Check
                    className="h-3.5 w-3.5 text-status-thriving"
                    aria-hidden="true"
                  />
                  <span className="text-status-thriving">Copied Markdown</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy Markdown</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleCopy("thread")}
              className="inline-flex items-center gap-1.5 border border-accent-amber/70 bg-accent-amber-soft px-2.5 py-1.5 font-numeric text-[11px] font-medium uppercase tracking-wider text-accent-amber transition-colors hover:bg-accent-amber hover:text-bg-canvas"
            >
              {copiedMode === "thread" ? (
                <>
                  <Check
                    className="h-3.5 w-3.5 text-status-thriving"
                    aria-hidden="true"
                  />
                  <span className="text-status-thriving">Copied Thread</span>
                </>
              ) : (
                <>
                  <MessageSquareText
                    className="h-3.5 w-3.5"
                    aria-hidden="true"
                  />
                  <span>Copy X Thread</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Full-bleed hairline-divided snapshot telemetry */}
      <dl className="grid grid-cols-2 border-b border-border-hairline bg-bg-recessed sm:grid-cols-3">
        {snapshotCells.map((cell, idx) => (
          <div
            key={cell.label}
            className={`px-3.5 py-2.5 ${
              idx % 2 === 0 ? "border-r border-border-hairline" : ""
            } ${
              idx % 3 !== 2 ? "sm:border-r sm:border-border-hairline" : "sm:border-r-0"
            } ${
              idx < 4 ? "border-b border-border-hairline" : ""
            } ${
              idx < 3 ? "sm:border-b sm:border-border-hairline" : "sm:border-b-0"
            }`}
          >
            <dt className="font-numeric text-[10px] uppercase tracking-wider text-text-muted">
              {cell.label}
            </dt>
            <dd className="font-numeric mt-0.5 text-sm font-semibold text-text-primary">
              {cell.value}
            </dd>
          </div>
        ))}
      </dl>

      {/* Dispatch Body */}
      <div className="space-y-4 px-4 py-4 sm:px-5">
        <p className="max-w-[70ch] text-sm leading-relaxed text-text-secondary">
          {note.summaryParagraph}
        </p>

        {note.bullets.length > 0 ? (
          <ul className="space-y-2">
            {note.bullets.map((bullet, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 border border-border-hairline bg-bg-recessed px-3.5 py-2.5 text-sm leading-relaxed text-text-primary"
              >
                <ChevronRight
                  className="mt-0.5 h-4 w-4 shrink-0 text-accent-amber"
                  aria-hidden="true"
                />
                <span>{bullet}</span>
              </li>
            ))}
          </ul>
        ) : null}

        {note.dataCaveats.length > 0 ? (
          <div className="border border-status-zombie/55 bg-status-zombie/8 px-3.5 py-3">
            <div className="flex items-center gap-1.5 font-display text-xs font-semibold uppercase tracking-[0.08em] text-status-zombie">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Data Caveats</span>
            </div>
            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-text-secondary">
              {note.dataCaveats.map((caveat, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <Minus
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-status-zombie"
                    aria-hidden="true"
                  />
                  <span>{caveat}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      {/* Attribution footer strip */}
      <div className="border-t border-border-hairline bg-bg-recessed px-4 py-2.5 sm:px-5">
        <CoinGeckoAttribution variant="compact" />
      </div>
    </section>
  );
}
