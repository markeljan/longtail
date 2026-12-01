import { OUTCOME_CLASS_META, type OutcomeClass } from "@/lib/contracts";

const OUTCOME_STYLE: Record<OutcomeClass, string> = {
  thriving:
    "border-status-thriving/30 bg-status-thriving/10 text-status-thriving",
  surviving:
    "border-status-surviving/30 bg-status-surviving/10 text-status-surviving",
  zombie: "border-status-zombie/30 bg-status-zombie/10 text-status-zombie",
  dead: "border-status-dead/30 bg-status-dead/10 text-status-dead",
};

const OUTCOME_DOT: Record<OutcomeClass, string> = {
  thriving: "bg-status-thriving",
  surviving: "bg-status-surviving",
  zombie: "bg-status-zombie",
  dead: "bg-status-dead",
};

interface OutcomeBadgeProps {
  outcome: OutcomeClass | null | undefined;
  score?: number | null;
  size?: "sm" | "md";
  showDescriptionTitle?: boolean;
}

export function OutcomeBadge({
  outcome,
  score,
  size = "sm",
  showDescriptionTitle = true,
}: OutcomeBadgeProps) {
  if (!outcome) {
    return (
      <span className="inline-flex items-center rounded border border-border-hairline bg-bg-elevated px-2 py-0.5 font-mono text-[11px] text-text-muted">
        —
      </span>
    );
  }

  const meta = OUTCOME_CLASS_META[outcome];
  const pad = size === "md" ? "px-2.5 py-1 text-xs" : "px-2 py-0.5 text-[11px]";

  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        title={showDescriptionTitle ? meta.description : undefined}
        className={`inline-flex items-center gap-1.5 rounded border font-medium tracking-tight ${pad} ${OUTCOME_STYLE[outcome]}`}
      >
        <span
          className={`h-1.5 w-1.5 rounded-full ${OUTCOME_DOT[outcome]}`}
          aria-hidden="true"
        />
        <span>{meta.label}</span>
      </span>
      {score !== undefined && score !== null && Number.isFinite(score) ? (
        <span
          className={`font-numeric inline-flex items-center rounded border border-border-hairline bg-bg-elevated px-1.5 py-0.5 text-text-primary ${
            size === "md" ? "text-xs font-semibold" : "text-[11px] font-medium"
          }`}
          title="Composite survival & quality score (0–100)"
        >
          {Math.round(score)}
          <span className="ml-0.5 text-[10px] text-text-muted">/100</span>
        </span>
      ) : null}
    </span>
  );
}
