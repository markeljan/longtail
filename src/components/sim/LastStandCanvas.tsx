"use client";

import type { LastStandCanvasProps } from "@/lib/sim/contracts";

/**
 * Gate 1 canvas placeholder — replaced by the `trench-canvas` Orca worker
 * with the full 24-hour Trench Day Replay Canvas renderer.
 */
export function LastStandCanvas({ state }: LastStandCanvasProps) {
  return (
    <div
      className="flex h-[438px] w-full items-center justify-center border border-border-strong bg-bg-recessed font-numeric text-xs text-text-secondary"
      data-trench-canvas-placeholder="true"
    >
      24h Trench Replay Canvas · {state.sectorLabel} · {state.sectorTokens.length} tokens
    </div>
  );
}
