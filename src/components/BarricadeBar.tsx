import type { OutcomeClass } from "@/lib/contracts";

interface BarricadeBarProps {
  counts: Record<OutcomeClass, number>;
  size?: "sm" | "md" | "lg";
  showLegend?: boolean;
  animated?: boolean;
  className?: string;
}

const SEGMENTS: Array<{
  key: OutcomeClass;
  label: string;
  bgClass: string;
  textClass: string;
}> = [
  {
    key: "thriving",
    label: "Thriving",
    bgClass: "bg-status-thriving",
    textClass: "text-status-thriving",
  },
  {
    key: "surviving",
    label: "Surviving",
    bgClass: "bg-status-surviving",
    textClass: "text-status-surviving",
  },
  {
    key: "zombie",
    label: "Zombie",
    bgClass: "bg-status-zombie",
    textClass: "text-status-zombie",
  },
  {
    key: "dead",
    label: "Dead",
    bgClass: "bg-status-dead",
    textClass: "text-status-dead",
  },
];

export function BarricadeBar({
  counts,
  size = "md",
  showLegend = false,
  animated = false,
  className = "",
}: BarricadeBarProps) {
  const total =
    counts.thriving + counts.surviving + counts.zombie + counts.dead;

  const heightClass =
    size === "lg" ? "h-6 p-1 gap-1" : size === "md" ? "h-4 p-0.5 gap-0.5" : "h-3 p-0.5 gap-0.5";

  return (
    <div className={className}>
      {showLegend && (
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 font-numeric text-[11px] uppercase tracking-wider">
          {SEGMENTS.map((seg) => {
            const count = counts[seg.key];
            const pct = total > 0 ? ((count / total) * 100).toFixed(0) : "0";
            return (
              <span key={seg.key} className={`inline-flex items-center gap-1.5 ${seg.textClass}`}>
                <span className={`inline-block h-2 w-2 ${seg.bgClass}`} aria-hidden="true" />
                <span>
                  {seg.label} {count}
                </span>
                <span className="text-text-muted">({pct}%)</span>
              </span>
            );
          })}
        </div>
      )}
      <div
        className={`flex w-full items-stretch border border-border-strong bg-bg-recessed ${heightClass} ${animated ? "barricade-reveal" : ""}`}
        role="img"
        aria-label={
          total > 0
            ? `Outcome distribution: ${counts.thriving} thriving, ${counts.surviving} surviving, ${counts.zombie} zombie, ${counts.dead} dead`
            : "No tokens synced"
        }
      >
        {total === 0 ? (
          <div className="w-full bg-border-hairline" />
        ) : (
          SEGMENTS.map((seg) => {
            const count = counts[seg.key];
            if (count <= 0) return null;
            return (
              <div
                key={seg.key}
                style={{ flexGrow: count }}
                className={`min-w-[2px] ${seg.bgClass}`}
                title={`${seg.label}: ${count} (${((count / total) * 100).toFixed(1)}%)`}
              />
            );
          })
        )}
      </div>
    </div>
  );
}
