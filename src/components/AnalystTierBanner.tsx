import { CheckCircle2, Lock, Radio } from "lucide-react";
import type { TierCapabilityReport } from "@/lib/contracts";

interface AnalystTierBannerProps {
  tierReport: TierCapabilityReport;
}

export function AnalystTierBanner({ tierReport }: AnalystTierBannerProps) {
  const activeCount = tierReport.features.filter((f) => f.available).length;
  const totalCount = tierReport.features.length;

  const tierTitle =
    tierReport.tier === "analyst"
      ? "Analyst Pro Tier"
      : tierReport.tier === "demo"
        ? "Demo Tier"
        : "Public / Keyless Tier";

  const tierAccentClass =
    tierReport.tier === "analyst"
      ? "border-status-thriving/75 bg-status-thriving/15 text-status-thriving"
      : tierReport.tier === "demo"
        ? "border-status-surviving/75 bg-status-surviving/15 text-status-surviving"
        : "border-accent-amber/75 bg-accent-amber-soft text-accent-amber";

  return (
    <section
      id="api-tiers"
      className="border border-border-strong bg-bg-surface"
    >
      {/* Header Bar */}
      <div className="flex flex-col gap-3 border-b border-border-strong bg-bg-elevated px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="min-w-0">
          <h2 className="flex flex-wrap items-center gap-2.5 font-display text-xl font-bold uppercase tracking-[0.05em] text-text-primary">
            <span>Live vs. Analyst-Key Signal Scope</span>
            <span
              className={`inline-flex items-center gap-1.5 border px-2 py-0.5 font-numeric text-[11px] font-semibold uppercase tracking-wider ${tierAccentClass}`}
            >
              <Radio className="h-3 w-3" aria-hidden="true" />
              <span>{tierTitle}</span>
            </span>
          </h2>
          <p className="mt-1 text-xs text-text-secondary">
            {tierReport.tier === "analyst"
              ? "All Analyst-gated CoinGecko endpoints are enabled on sync."
              : "Every active metric comes from real public CoinGecko & GeckoTerminal responses. Add COINGECKO_API_KEY to .env and re-run `bun run sync` to unlock gated datasets automatically."}
          </p>
        </div>

        <div className="shrink-0 border border-border-strong bg-bg-recessed px-3.5 py-2 text-left sm:text-right">
          <div className="font-numeric text-[10px] uppercase tracking-wider text-text-muted">
            Analyst Endpoints
          </div>
          <div className="mt-0.5 font-numeric text-sm font-bold text-text-primary">
            {activeCount} / {totalCount} Unlocked
          </div>
        </div>
      </div>

      {/* Signal Matrix */}
      <div className="grid gap-px bg-border-hairline md:grid-cols-2 lg:grid-cols-3">
        {tierReport.features.map((feat) => (
          <div
            key={feat.id}
            className="min-w-0 bg-bg-surface p-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 text-sm font-semibold text-text-primary">
                {feat.label}
              </div>
              {feat.available ? (
                <span className="inline-flex shrink-0 items-center gap-1 border border-status-thriving/60 bg-status-thriving/15 px-1.5 py-0.5 font-numeric text-[10px] font-semibold uppercase tracking-wider text-status-thriving">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  <span>Live</span>
                </span>
              ) : (
                <span className="inline-flex shrink-0 items-center gap-1 border border-accent-amber/60 bg-accent-amber-soft px-1.5 py-0.5 font-numeric text-[10px] font-semibold uppercase tracking-wider text-accent-amber">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  <span>Analyst Key</span>
                </span>
              )}
            </div>
            <div className="mt-1.5 break-all font-numeric text-[10px] text-text-muted">
              {feat.endpoint}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-text-secondary">
              {feat.impact}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
