import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { formatPct, formatUsd } from "../Formatters";
import { VerdictBadge } from "../TrenchBucketsExplorer";
import type { TrenchToken } from "@/lib/scoring/trench";
import { formatClockMinute } from "@/lib/sim";

export function TokenInspectDrawer({
  token,
  feed,
  onSelect,
}: {
  token: TrenchToken | null;
  feed: TrenchToken[];
  onSelect: (address: string) => void;
}) {
  return (
    <aside className="min-w-0 bg-bg-surface">
      <div className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg">Forensic Verdict</h2>
          {token && (
            <VerdictBadge
              verdict={token.verdict}
              label={token.verdictLabel.toUpperCase()}
            />
          )}
        </div>
        {token ? (
          <>
            <strong className="mt-3 block break-all font-display text-3xl">
              ${token.symbol}
            </strong>
            <p className="my-3 text-sm leading-relaxed text-text-secondary">
              {token.verdictReason}
            </p>
            <dl className="grid grid-cols-2 gap-3 border-y border-border-hairline py-3">
              {[
                ["Liquidity", formatUsd(token.reserveUsd)],
                ["24h Vol", formatUsd(token.volume24hUsd)],
                [
                  "24h / ATH",
                  `${formatPct(token.priceChange24hPct)} / ${formatPct(token.athDrawdownPct)}`,
                ],
                ["Launchpad", token.launchpadName],
              ].map(([key, v]) => (
                <div key={key}>
                  <dt className="text-xs text-text-muted">{key}</dt>
                  <dd className="mt-1 font-numeric text-xs">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
              <Link
                className="inline-flex items-center gap-1 font-semibold text-accent-amber"
                href={`/token/${token.tokenAddress}`}
              >
                Full Autopsy <ArrowRight size={14} />
              </Link>
              <a
                href={`https://solscan.io/token/${token.tokenAddress}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Solscan
              </a>
              <a
                href={`https://www.geckoterminal.com/solana/pools/${token.poolAddress}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                GeckoTerminal
              </a>
            </div>
          </>
        ) : (
          <p className="py-4 text-sm text-text-secondary">
            Select a launch to inspect its verdict.
          </p>
        )}
      </div>
      <h2 className="border-y border-border-hairline bg-bg-elevated px-4 py-2 font-display text-lg">
        Live Trench Feed
      </h2>
      {feed.length ? (
        <ul className="max-h-48 overflow-y-auto">
          {feed.map((t) => (
            <li key={t.tokenAddress}>
              <button
                onClick={() => onSelect(t.tokenAddress)}
                aria-pressed={t.tokenAddress === token?.tokenAddress}
                className="flex w-full items-center gap-2 px-4 py-2 text-left text-xs hover:bg-bg-elevated aria-pressed:bg-bg-elevated"
              >
                <span className="font-numeric text-text-muted">
                  {t.poolCreatedAt ? formatClockMinute(t.minuteOfDayUtc) : "—"}
                </span>
                <strong className="min-w-0 flex-1 truncate">${t.symbol}</strong>
                <VerdictBadge verdict={t.verdict} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="p-4 text-xs text-text-secondary">
          Awaiting the first launch.
        </p>
      )}
    </aside>
  );
}
