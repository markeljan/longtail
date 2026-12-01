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
  liquidity: "#38bdf8",
  valuation: "#10b981",
  volume: "#a78bfa",
  drawdown: "#f59e0b",
  holdersSecurity: "#22d3ee",
};

export function FormulaExplainer({ spec }: FormulaExplainerProps) {
  const totalBaseWeight = spec.components.reduce(
    (sum, c) => sum + c.baseWeight,
    0,
  );

  return (
    <section
      id="methodology"
      className="rounded-xl border border-border-hairline bg-bg-surface p-5 sm:p-6"
    >
      <div className="flex flex-col gap-2 border-b border-border-hairline pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-status-surviving">
            Transparent Methodology • v{spec.version}
          </p>
          <h2 className="font-display mt-1 text-xl font-semibold tracking-tight text-text-primary">
            How Survival &amp; Composite Scores Are Computed
          </h2>
        </div>
        <div className="font-numeric rounded-md border border-border-hairline bg-bg-elevated px-3 py-1 text-xs text-text-secondary">
          Scale: {spec.scale.min}–{spec.scale.max} pts
        </div>
      </div>

      {/* Survival definition & Outcome thresholds */}
      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-border-hairline bg-bg-elevated/45 p-4">
          <div className="font-mono text-[11px] uppercase tracking-wider text-text-muted">
            Survival Horizon Definition
          </div>
          <p className="mt-2 text-sm leading-relaxed text-text-primary">
            {spec.survivalDefinition.summary}
          </p>
          <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-border-hairline pt-3 text-xs">
            <div>
              <dt className="text-text-muted">Min Liquidity</dt>
              <dd className="font-numeric mt-0.5 font-semibold text-text-primary">
                {formatUsd(spec.survivalDefinition.minReserveUsd, {
                  compact: false,
                  decimals: 0,
                })}
              </dd>
            </div>
            <div>
              <dt className="text-text-muted">Min 24h Vol</dt>
              <dd className="font-numeric mt-0.5 font-semibold text-text-primary">
                {formatUsd(spec.survivalDefinition.minVolume24hUsd, {
                  compact: false,
                  decimals: 0,
                })}
              </dd>
            </div>
            <div>
              <dt className="text-text-muted">Min 24h Tx</dt>
              <dd className="font-numeric mt-0.5 font-semibold text-text-primary">
                {spec.survivalDefinition.minTx24h}
              </dd>
            </div>
          </dl>
        </div>

        <div className="rounded-lg border border-border-hairline bg-bg-elevated/45 p-4">
          <div className="font-mono text-[11px] uppercase tracking-wider text-text-muted">
            Proportional Re-Weighting Policy
          </div>
          <p className="mt-2 text-sm leading-relaxed text-text-secondary">
            {spec.reweightingPolicy}
          </p>
        </div>
      </div>

      {/* Component weight bar chart */}
      <div className="mt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-mono text-xs uppercase tracking-wider text-text-muted">
            Composite Score Component Weights
          </h3>
          {totalBaseWeight > 0 ? (
            <span className="font-numeric text-xs text-text-secondary">
              Total Base Weight: {Math.round(totalBaseWeight)}%
            </span>
          ) : null}
        </div>

        {spec.components.length === 0 ? (
          <div className="mt-3 rounded-lg border border-dashed border-border-strong bg-bg-elevated/30 px-4 py-6 text-center text-xs text-text-secondary">
            Detailed component weight breakdown populates once the scoring engine
            spec is wired.
          </div>
        ) : (
          <div className="mt-3 space-y-4">
            {/* Stacked 100% bar */}
            <div className="flex h-3 w-full overflow-hidden rounded-full border border-border-hairline bg-bg-elevated">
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
                      backgroundColor: COMPONENT_COLORS[comp.key] ?? "#64748b",
                    }}
                    title={`${comp.label}: ${comp.baseWeight}%`}
                  />
                );
              })}
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {spec.components.map((comp) => (
                <div
                  key={comp.key}
                  className="rounded-lg border border-border-hairline bg-bg-elevated/40 p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{
                          backgroundColor:
                            COMPONENT_COLORS[comp.key] ?? "#64748b",
                        }}
                      />
                      <span className="text-sm font-medium text-text-primary">
                        {comp.label}
                      </span>
                    </div>
                    <span className="font-numeric rounded border border-border-hairline bg-bg-surface px-2 py-0.5 text-xs font-semibold text-text-primary">
                      {comp.baseWeight}%
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-text-secondary">
                    {comp.description}
                  </p>
                  <div className="mt-2 border-t border-border-hairline pt-2 font-mono text-[10px] text-text-muted">
                    {comp.optional ? "Optional (re-weighted if absent)" : "Core metric"}{" "}
                    • {comp.benchmarks}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Outcome classification rules */}
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {OUTCOME_KEYS.map((key) => {
          const meta = OUTCOME_CLASS_META[key];
          return (
            <div
              key={key}
              className="rounded-lg border border-border-hairline bg-bg-elevated/35 p-3.5"
            >
              <div className="flex items-center gap-2">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: meta.colorHex }}
                />
                <span className="text-sm font-semibold text-text-primary">
                  {meta.label}
                </span>
              </div>
              <p className="mt-1.5 font-mono text-[11px] leading-relaxed text-text-secondary">
                {spec.outcomeThresholds[key]}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
