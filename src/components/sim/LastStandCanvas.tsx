"use client";

import type { SimInputCommand, SimState } from "@/lib/sim/contracts";

export interface LastStandCanvasProps {
  simState: SimState;
  soundEnabled: boolean;
  reducedMotion?: boolean;
  onInput: (command: SimInputCommand) => void;
  onSelectToken: (tokenAddress: string) => void;
  className?: string;
}

/**
 * Gate 1 typed placeholder — replaced by `@art-canvas` worker with the full
 * Flash-era "The Last Stand" 2D HTML5 Canvas renderer, silhouettes, and SFX.
 */
export function LastStandCanvas({
  simState,
  className = "",
}: LastStandCanvasProps) {
  return (
    <div
      className={`relative flex h-[440px] w-full items-center justify-center border border-border-strong bg-bg-recessed ${className}`}
      aria-label={`Launchpad Survival battlefield for ${simState.sectorLabel}`}
    >
      <span className="font-numeric text-xs text-text-secondary">
        Initializing Last Stand Canvas ({simState.sectorLabel})…
      </span>
    </div>
  );
}
