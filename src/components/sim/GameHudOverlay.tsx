"use client";

import {
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  FastForward,
  SkipForward,
} from "lucide-react";
import { DAY_MINUTES, type SimHudSnapshot, type SimSpeed } from "@/lib/sim";
import type { TrenchHourlyBucket } from "@/lib/scoring/trench";

interface Props {
  hud: SimHudSnapshot;
  buckets: TrenchHourlyBucket[];
  paused: boolean;
  speed: SimSpeed;
  sound: boolean;
  onSeek: (minute: number) => void;
  onPlay: () => void;
  onSpeed: () => void;
  onSound: () => void;
  onReplay: () => void;
}

export function GameHudOverlay({
  hud,
  buckets,
  paused,
  speed,
  sound,
  onSeek,
  onPlay,
  onSpeed,
  onSound,
  onReplay,
}: Props) {
  const maxDensity = Math.max(1, ...buckets.map((b) => b.total));
  return (
    <section
      aria-label="Replay controls"
      className="space-y-3 bg-bg-surface px-4 py-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <strong className="font-numeric text-lg text-accent-amber">
            {hud.clockLabel} UTC
          </strong>
          <span className="text-xs text-text-secondary">
            {hud.loggedTotalCount} / {hud.totalTokensInSector} launches logged
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1 text-xs [&_button]:inline-flex [&_button]:items-center [&_button]:gap-1.5 [&_button]:px-2.5 [&_button]:py-2 [&_button:hover]:bg-bg-elevated [&_svg]:size-3.5">
          <button
            onClick={onPlay}
            disabled={hud.phase === "summary"}
            className="bg-bg-recessed disabled:opacity-50"
          >
            {paused || hud.phase === "summary" ? <Play /> : <Pause />}
            {paused || hud.phase === "summary" ? "Play" : "Pause"}
          </button>
          <button
            onClick={onSpeed}
            aria-label={`Replay speed ${speed}×, click to change`}
          >
            <FastForward />
            {speed}×
          </button>
          <button onClick={onSound} aria-pressed={sound}>
            {sound ? <Volume2 /> : <VolumeX />}
            {sound ? "Sound on" : "Muted"}
          </button>
          <button onClick={onReplay}>
            <RotateCcw />
            Replay
          </button>
          <button
            onClick={() => onSeek(DAY_MINUTES)}
            className="text-accent-amber"
          >
            <SkipForward />
            Day Summary
          </button>
        </div>
      </div>
      <div>
        <div className="relative flex h-8 gap-px bg-bg-recessed">
          {buckets.map((b) => (
            <button
              key={b.hourUtc}
              className="flex min-w-0 flex-1 items-end hover:bg-bg-elevated"
              aria-label={`${b.label} UTC, ${b.total} launches`}
              title={`${b.label} UTC · ${b.total} launches`}
              onClick={() => onSeek(b.hourUtc * 60)}
            >
              <span
                className="w-full bg-text-muted"
                style={{ height: `${(b.total / maxDensity) * 100}%` }}
              />
            </button>
          ))}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 w-0.5 bg-accent-amber"
            style={{
              left: `clamp(0px, ${hud.dayProgressPct}%, calc(100% - 2px))`,
            }}
          />
        </div>
        <input
          className="block h-3 w-full cursor-ew-resize accent-accent-amber"
          type="range"
          aria-label="Replay time"
          aria-valuetext={`${hud.clockLabel} UTC`}
          min={0}
          max={DAY_MINUTES}
          step={1}
          value={Math.floor(hud.clockMinute)}
          onChange={(e) => onSeek(e.currentTarget.valueAsNumber)}
        />
        <div className="flex justify-between font-numeric text-xs text-text-muted">
          <span>00:00</span>
          <span>06:00</span>
          <span>12:00</span>
          <span>18:00</span>
          <span>23:59</span>
        </div>
      </div>
    </section>
  );
}
