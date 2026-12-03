import { OUTCOME_CLASS_META, type OutcomeClass } from "@/lib/contracts";
import { formatScore } from "./Formatters";

interface OutcomeBadgeProps {
  outcome?: OutcomeClass | null;
  outcomeClass?: OutcomeClass | null;
  score?: number | null;
  size?: "sm" | "md";
}

const STAMP_STYLES: Record<OutcomeClass, string> = {
  thriving:
    "border-status-thriving/80 bg-status-thriving/12 text-status-thriving",
  surviving:
    "border-status-surviving/80 bg-status-surviving/12 text-status-surviving",
  zombie: "border-status-zombie/80 bg-status-zombie/12 text-status-zombie",
  dead: "border-status-dead/85 bg-status-dead/14 text-status-dead",
};

const SCORE_TONES: Record<OutcomeClass, string> = {
  thriving: "text-status-thriving",
  surviving: "text-status-surviving",
  zombie: "text-status-zombie",
  dead: "text-status-dead",
};

export function OutcomeBadge({
  outcome,
  outcomeClass,
  score,
  size = "sm",
}: OutcomeBadgeProps) {
  const resolvedOutcome = outcomeClass ?? outcome ?? null;
  if (!resolvedOutcome) {
    return (
      <span className="inline-flex items-center border border-border-strong bg-bg-recessed px-2 py-0.5 font-display text-[11px] font-semibold uppercase tracking-[0.08em] text-text-muted">
        Unclassified
      </span>
    );
  }

  const meta = OUTCOME_CLASS_META[resolvedOutcome];
  const pad = size === "md" ? "px-2.5 py-1 text-xs" : "px-2 py-0.5 text-[11px]";

  return (
    <span className="inline-flex items-center gap-2">
      <span
        className={`inline-flex items-center border font-display font-semibold uppercase tracking-[0.09em] ${pad} ${STAMP_STYLES[resolvedOutcome]}`}
        title={meta.description}
      >
        {meta.shortLabel}
      </span>
      {score !== undefined && score !== null && Number.isFinite(score) && (
        <span
          className={`font-numeric font-semibold ${size === "md" ? "text-sm" : "text-xs"} ${SCORE_TONES[resolvedOutcome]}`}
        >
          {formatScore(score)}
          <span className="text-text-muted">/100</span>
        </span>
      )}
    </span>
  );
}
