import { CheckCircle2, Lock } from "lucide-react";
import type { TierCapabilityReport } from "@/lib/contracts";

interface AnalystTierBannerProps {
  tierReport: TierCapabilityReport;
}

export function AnalystTierBanner({ tierReport }: AnalystTierBannerProps) {
  const activeCount = tierReport.features.filter((f) => f.available).length;
  const totalCount = tierReport.features.length;

  return (
    <section
      id="api-tiers"
      className="rounded-xl border border-border-hairline bg-bg-surface p-5 sm:p-6"
    >
      <div className="flex flex-col gap-3 border-b border-border-hairline pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-text-muted">
            CoinGecko API Capability Matrix
          </p>
          <h2 className="font-display mt-1 text-lg font-semibold text-text-primary">
            Current Tier:{" "}
            <span
              className={
                tierReport.tier === "analyst"
                  ? "text-status-thriving"
                  : tierReport.tier === "demo"
                    ? "text-status-surviving"
                    : "text-status-zombie"
              }
            >
              {tierReport.tier === "analyst"
                ? "Analyst Pro Tier"
                : tierReport.tier === "demo"
                  ? "Demo Tier"
                  : "Public / Keyless Tier"}
            </span>
          </h2>
          <p className="mt-1 text-xs text-text-secondary">
            {tierReport.tier === "analyst"
              ? "All Analyst-gated CoinGecko endpoints are enabled on sync."
              : "Every currently active metric comes from real public responses. Add COINGECKO_API_KEY to .env and re-run `bun run sync` to unlock gated datasets automatically."}
          </p>
        </div>

        <div className="shrink-0 rounded-lg border border-border-hairline bg-bg-elevated px-3.5 py-2 text-right">
          <div className="font-mono text-[10px] uppercase tracking-wider text-text-muted">
            Analyst Endpoints
          </div>
          <div className="font-numeric mt-0.5 text-sm font-semibold text-text-primary">
            {activeCount} / {totalCount} Unlocked
          </div>
        </div>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {tierReport.features.map((feat) => (
          <div
            key={feat.id}
            className={`rounded-lg border p-3.5 ${
              feat.available
                ? "border-status-thriving/25 bg-status-thriving/5"
                : "border-border-hairline bg-bg-elevated/40"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="text-sm font-medium text-text-primary">
                {feat.label}
              </div>
              {feat.available ? (
                <span className="inline-flex shrink-0 items-center gap-1 rounded border border-status-thriving/30 bg-status-thriving/15 px-1.5 py-0.5 font-mono text-[10px] text-status-thriving">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  Active
                </span>
              ) : (
                <span className="inline-flex shrink-0 items-center gap-1 rounded border border-border-strong bg-bg-surface px-1.5 py-0.5 font-mono text-[10px] text-text-muted">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  Analyst Key
                </span>
              )}
            </div>
            <div className="mt-1 font-mono text-[10px] text-text-muted">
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
