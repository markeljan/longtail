import {
  OUTCOME_CLASS_META,
  type OutcomeClass,
  type ScoringFormulaSpec,
} from "@/lib/contracts";
import { formatUsd } from "./Formatters";

interface FormulaExplainerProps {
  spec: ScoringFormulaSpec;
}

const OUTCOME_KEYS: OutcomeClass[] = [
  "thriving",
  "surviving",
  "zombie",
  "dead",
];

const COMPONENT_COLORS: Record<string, string> = {
  liquidity: "#4a90b8",
  valuation: "#4aba6a",
  volume: "#e8a828",
  drawdown: "#d98a22",
  holdersSecurity: "#8fb86c",
};

export function FormulaExplainer({ spec }: FormulaExplainerProps) {
  const totalBaseWeight = spec.components.reduce(
    (sum, c) => sum + c.baseWeight,
    0,
  );

  return (
    <section
      id="methodology"
      className="border border-border-strong bg-bg-surface"
    >
      {/* Header Bar */}
      <div className="flex flex-col gap-2 border-b border-border-strong bg-bg-elevated px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div>
          <h2 className="font-display text-xl font-bold uppercase tracking-[0.05em] text-text-primary">
            Transparent Scoring Formula
          </h2>
          <p className="mt-0.5 text-xs text-text-secondary">
            Deterministic survival horizons and proportional 0–100 composite
            scoring from verified pool and OHLCV snapshots.
          </p>
        </div>
        <div className="flex items-center gap-2 font-numeric text-xs">
          <span className="border border-border-strong bg-bg-recessed px-2.5 py-1 text-accent-amber">
            v{spec.version}
          </span>
          <span className="border border-border-strong bg-bg-recessed px-2.5 py-1 text-text-secondary">
            Scale {spec.scale.min}–{spec.scale.max} pts
          </span>
        </div>
      </div>

      {/* Survival definition & Re-weighting policy */}
      <div className="grid divide-y divide-border-hairline border-b border-border-hairline lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        <div className="p-4 sm:p-5">
          <div className="font-numeric text-[11px] uppercase tracking-wider text-accent-amber">
            Survival Horizon Definition
          </div>
          <p className="mt-2 text-sm leading-relaxed text-text-primary">
            {spec.survivalDefinition.summary}
          </p>
          <dl className="mt-3 grid grid-cols-3 divide-x divide-border-hairline border border-border-hairline bg-bg-recessed text-xs">
            <div className="p-2.5">
              <dt className="text-text-muted">Min Liquidity</dt>
              <dd className="mt-0.5 font-numeric font-semibold text-text-primary">
                {formatUsd(spec.survivalDefinition.minReserveUsd, {
                  compact: false,
                  decimals: 0,
                })}
              </dd>
            </div>
            <div className="p-2.5">
              <dt className="text-text-muted">Min 24h Vol</dt>
              <dd className="mt-0.5 font-numeric font-semibold text-text-primary">
                {formatUsd(spec.survivalDefinition.minVolume24hUsd, {
                  compact: false,
                  decimals: 0,
                })}
              </dd>
            </div>
            <div className="p-2.5">
              <dt className="text-text-muted">Min 24h Tx</dt>
              <dd className="mt-0.5 font-numeric font-semibold text-text-primary">
                {spec.survivalDefinition.minTx24h}
              </dd>
            </div>
          </dl>
        </div>

        <div className="p-4 sm:p-5">
          <div className="font-numeric text-[11px] uppercase tracking-wider text-accent-amber">
            Proportional Re-Weighting Policy
          </div>
          <p className="mt-2 text-sm leading-relaxed text-text-secondary">
            {spec.reweightingPolicy}
          </p>
        </div>
      </div>

      {/* Component weights */}
      <div className="border-b border-border-hairline p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-sm font-bold uppercase tracking-[0.07em] text-text-primary">
            Composite Score Component Weights
          </h3>
          {totalBaseWeight > 0 ? (
            <span className="font-numeric text-xs text-accent-amber">
              Total Base Weight: {Math.round(totalBaseWeight)}%
            </span>
          ) : null}
        </div>

        {spec.components.length === 0 ? (
          <div className="mt-3 border border-dashed border-border-strong bg-bg-recessed px-4 py-6 text-center text-xs text-text-secondary">
            Detailed component weight breakdown populates once the scoring engine
            spec is wired.
          </div>
        ) : (
          <div className="mt-3 space-y-4">
            {/* Segmented weight bar inside recessed trough */}
            <div className="flex h-5 w-full items-stretch gap-1 border border-border-strong bg-bg-recessed p-1">
              {spec.components.map((comp) => {
                const pct =
                  totalBaseWeight > 0
                    ? (comp.baseWeight / totalBaseWeight) * 100
                    : 0;
                return (
                  <div
                    key={comp.key}
                    style={{
                      width: `${pct}%`,
                      backgroundColor: COMPONENT_COLORS[comp.key] ?? "#828d79",
                    }}
                    title={`${comp.label}: ${comp.baseWeight}%`}
                  />
                );
              })}
            </div>

            <div className="grid gap-px border border-border-hairline bg-border-hairline sm:grid-cols-2 lg:grid-cols-5">
              {spec.components.map((comp) => (
                <div key={comp.key} className="bg-bg-surface p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 shrink-0"
                        style={{
                          backgroundColor:
                            COMPONENT_COLORS[comp.key] ?? "#828d79",
                        }}
                        aria-hidden="true"
                      />
                      <span className="truncate text-xs font-semibold text-text-primary">
                        {comp.label}
                      </span>
                    </div>
                    <span className="shrink-0 border border-border-strong bg-bg-recessed px-1.5 py-0.5 font-numeric text-xs font-bold text-accent-amber">
                      {comp.baseWeight}%
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-text-secondary">
                    {comp.description}
                  </p>
                  <div className="mt-2.5 border-t border-border-hairline pt-2 font-numeric text-[10px] text-text-muted">
                    {comp.optional
                      ? "Optional (re-weighted if absent)"
                      : "Core metric"}{" "}
                    · {comp.benchmarks}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Outcome classification rules */}
      <div className="grid gap-px bg-border-hairline sm:grid-cols-2 lg:grid-cols-4">
        {OUTCOME_KEYS.map((key) => {
          const meta = OUTCOME_CLASS_META[key];
          return (
            <div key={key} className="bg-bg-surface p-4">
              <div className="flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 shrink-0"
                  style={{ backgroundColor: meta.colorHex }}
                  aria-hidden="true"
                />
                <span className="font-display text-sm font-bold uppercase tracking-[0.06em] text-text-primary">
                  {meta.label}
                </span>
              </div>
              <p className="mt-1.5 font-numeric text-[11px] leading-relaxed text-text-secondary">
                {spec.outcomeThresholds[key]}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
