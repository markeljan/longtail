"use client";

import {
  Crosshair,
  Pause,
  Play,
  RotateCw,
  Volume2,
  VolumeX,
} from "lucide-react";
import { formatCount, formatPct } from "@/components/Formatters";
import type { LaunchpadLeaderboardRow } from "@/lib/contracts";
import type { SimHudSnapshot, SimSectorId, SimSpeed } from "@/lib/sim";

interface Props {
  hud: SimHudSnapshot;
  sectors: LaunchpadLeaderboardRow[];
  totalTokens: number;
  paused: boolean;
  autoDefend: boolean;
  soundEnabled: boolean;
  speed: SimSpeed;
  onSector: (id: SimSectorId) => void;
  onPlayPause: () => void;
  onAutoDefend: () => void;
  onSound: () => void;
  onSpeed: (speed: SimSpeed) => void;
  onReload: () => void;
}

const control =
  "inline-flex min-h-10 items-center justify-center gap-2 border border-border-strong bg-bg-recessed px-3 text-xs font-semibold text-text-primary hover:border-accent-amber focus-visible:z-10 disabled:opacity-50 aria-pressed:bg-accent-amber-soft aria-pressed:text-accent-amber";

export function GameHudOverlay({
  hud,
  sectors,
  totalTokens,
  paused,
  autoDefend,
  soundEnabled,
  speed,
  onSector,
  onPlayPause,
  onAutoDefend,
  onSound,
  onSpeed,
  onReload,
}: Props) {
  const stopped = hud.phase === "dawn";
  return (
    <section
      aria-label="Game controls"
      className="min-w-0 border border-border-strong bg-bg-surface"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-b border-border-strong px-4 py-3">
        <div>
          <h1 className="font-display text-3xl font-bold uppercase leading-tight sm:text-4xl">
            The Last Stand
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            Surviving tokens defend the wall. Tap advancing dead or zombie
            tokens to fire.
          </p>
        </div>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs text-text-secondary">
          <strong className="font-numeric text-sm text-accent-amber">
            Wave {hud.waveNumber}/{hud.totalWavesInSector}
          </strong>
          <span>{hud.cohortLabel}</span>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 px-3 py-2 sm:px-4">
        <label className="flex min-w-0 max-w-full items-center gap-2 text-xs text-text-secondary">
          Sector
          <select
            value={hud.sectorId}
            onChange={(e) => onSector(e.target.value as SimSectorId)}
            className="h-10 min-w-0 max-w-full border border-border-strong bg-bg-recessed px-2 text-text-primary"
          >
            <option value="all">
              All sectors ({formatCount(totalTokens)})
            </option>
            {sectors.map((row) => (
              <option key={row.launchpadSlug} value={row.launchpadSlug}>
                {row.shortName} ({formatCount(row.totalTokens)})
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className={control}
          disabled={stopped}
          onClick={onPlayPause}
        >
          {paused ? <Play size={15} /> : <Pause size={15} />}{" "}
          {paused ? "Play" : "Pause"}
        </button>
        <button
          type="button"
          className={control}
          aria-pressed={autoDefend}
          onClick={onAutoDefend}
        >
          <Crosshair size={15} /> Auto-defend
        </button>
        <div className="flex" role="group" aria-label="Simulation speed">
          {([1, 2, 4] as const).map((value) => (
            <button
              key={value}
              type="button"
              className={control}
              aria-label={value + "× speed"}
              aria-pressed={value === speed}
              onClick={() => onSpeed(value)}
            >
              {value}×
            </button>
          ))}
        </div>
        <button
          type="button"
          className={control}
          disabled={
            paused ||
            stopped ||
            hud.reloading ||
            hud.playerAmmo === hud.playerMaxAmmo
          }
          onClick={onReload}
        >
          <RotateCw size={15} />
          {hud.reloading ? "Reloading" : "Reload"}
        </button>
        <button type="button" className={control} onClick={onSound}>
          {soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}{" "}
          {soundEnabled ? "Mute" : "Unmute"}
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border-hairline bg-bg-recessed px-4 py-2 font-numeric text-xs text-text-secondary">
        <label className="flex flex-wrap items-center gap-2">
          Integrity{" "}
          <meter
            aria-label="Barricade integrity"
            className="w-16 accent-accent-amber"
            min={0}
            max={100}
            value={hud.barricadeIntegrityPct}
          />{" "}
          {formatPct(hud.barricadeIntegrityPct, { decimals: 0 })}
        </label>
        <span>
          Ammo {hud.playerAmmo}/{hud.playerMaxAmmo}
        </span>
        <span>
          Dead <b className="text-status-dead">{hud.realDeadCount}</b>
        </span>
        <span>
          Zombie <b className="text-status-zombie">{hud.realZombieCount}</b>
        </span>
        <span>
          Survivors <b className="text-status-thriving">{hud.realAliveCount}</b>
        </span>
      </div>
    </section>
  );
}
