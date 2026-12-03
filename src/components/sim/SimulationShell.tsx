"use client";

import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { ArrowRight, ChartNoAxesColumn, Shield } from "lucide-react";
import { BarricadeBar } from "@/components/BarricadeBar";
import { CoinGeckoAttribution } from "@/components/CoinGeckoAttribution";
import { formatCount, formatPct } from "@/components/Formatters";
import type { ApiTier, LaunchpadLeaderboardRow } from "@/lib/contracts";
import {
  createInitialSimState,
  getSimHudSnapshot,
  stepSimulation,
  type SimState,
  type SimInputCommand,
  type SimSectorId,
  type SimTokenPayload,
  type SimSpeed,
} from "@/lib/sim";
import { DawnDebriefPanel } from "./DawnDebriefPanel";
import { GameHudOverlay } from "./GameHudOverlay";
import { LastStandCanvas } from "./LastStandCanvas";
import { TokenInspectDrawer } from "./TokenInspectDrawer";

type Mode = "simulation" | "analyst";
interface Props {
  simulationTokens: SimTokenPayload[];
  leaderboard: LaunchpadLeaderboardRow[];
  solPriceUsd: number | null;
  asOfIso: string | null;
  tier: ApiTier;
  initialMode: Mode;
  initialSector?: SimSectorId;
  analystView: ReactNode;
}

function overrun(row: LaunchpadLeaderboardRow) {
  return (
    (100 * (row.outcomeCounts.dead + row.outcomeCounts.zombie)) /
    row.totalTokens
  );
}

const analystAnchors = new Set([
  "#leaderboard",
  "#compare",
  "#cohorts",
  "#methodology",
  "#weekly-note",
  "#barricade-wave",
]);
const modeButton =
  "flex min-h-11 min-w-0 items-center justify-center gap-2 px-3 font-display text-sm font-bold uppercase tracking-wide hover:text-accent-amber aria-pressed:bg-accent-amber aria-pressed:text-bg-canvas sm:px-5 sm:text-base";

export function SimulationShell({
  simulationTokens,
  leaderboard,
  initialMode,
  initialSector = "all",
  analystView,
}: Props) {
  const [mode, setMode] = useState(initialMode);
  const [sector, setSector] = useState(initialSector);
  const [wave, setWave] = useState(1);
  const [run, setRun] = useState(0);
  const [sound, setSound] = useState(false);
  const [speed, setSpeed] = useState<SimSpeed>(1);
  const [auto, setAuto] = useState(true);
  const active = useMemo(
    () => leaderboard.filter((row) => row.totalTokens > 0),
    [leaderboard],
  );
  const fallen = active.reduce(
    (n, row) => n + row.outcomeCounts.zombie + row.outcomeCounts.dead,
    0,
  );

  const switchMode = useCallback((next: Mode, hash = "") => {
    const url = new URL(window.location.href);
    url.searchParams.set("mode", next === "analyst" ? "analyst" : "sim");
    url.hash = hash;
    window.history.replaceState(null, "", url);
    setMode(next);
    if (hash)
      document
        .getElementById(hash.slice(1))
        ?.scrollIntoView({ behavior: "instant" });
  }, []);

  useEffect(() => {
    const restore = () => {
      const url = new URL(location.href);
      if (analystAnchors.has(url.hash)) switchMode("analyst", url.hash);
      else
        setMode(
          url.searchParams.get("mode") === "analyst" ? "analyst" : "simulation",
        );
    };
    const followAnchor = (event: MouseEvent) => {
      if (
        event.button ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const anchor =
        event.target instanceof Element &&
        event.target.closest<HTMLAnchorElement>("a[href]");
      if (!anchor) return;
      const url = new URL(anchor.href);
      if (
        url.origin !== location.origin ||
        url.pathname !== "/" ||
        !analystAnchors.has(url.hash)
      )
        return;
      event.preventDefault();
      switchMode("analyst", url.hash);
    };
    restore();
    document.addEventListener("click", followAnchor, true);
    window.addEventListener("hashchange", restore);
    window.addEventListener("popstate", restore);
    return () => {
      document.removeEventListener("click", followAnchor, true);
      window.removeEventListener("hashchange", restore);
      window.removeEventListener("popstate", restore);
    };
  }, [switchMode]);

  useEffect(() => {
    if (mode === "analyst" && analystAnchors.has(location.hash)) {
      document
        .getElementById(location.hash.slice(1))
        ?.scrollIntoView({ behavior: "instant" });
    }
  }, [mode]);

  const selectSector = (id: SimSectorId) => {
    setSector(id);
    setWave(1);
    setRun((n) => n + 1);
    const url = new URL(location.href);
    if (id === "all") url.searchParams.delete("sector");
    else url.searchParams.set("sector", id);
    window.history.replaceState(null, "", url);
  };
  const inspectAnalyst = () => {
    switchMode("analyst");
    document.getElementById("command-mode")?.scrollIntoView();
    document.getElementById("analyst-mode")?.focus({ preventScroll: true });
  };

  return (
    <>
      <div
        id="command-mode"
        className="border-b border-border-strong bg-bg-elevated"
      >
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-x-5 gap-y-2 px-4 py-2 sm:px-6 lg:px-8">
          <div
            role="group"
            aria-label="Command mode"
            className="grid max-w-full grid-cols-[auto_auto] divide-x divide-border-strong border border-border-strong bg-bg-recessed"
          >
            <button
              type="button"
              className={modeButton}
              aria-pressed={mode === "simulation"}
              onClick={() => switchMode("simulation")}
            >
              <Shield size={16} /> Survival Simulation
            </button>
            <button
              type="button"
              id="analyst-mode"
              className={modeButton}
              aria-pressed={mode === "analyst"}
              onClick={() => switchMode("analyst")}
            >
              <ChartNoAxesColumn size={16} /> Analyst Mode
            </button>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 font-numeric text-xs text-text-secondary">
            <span>{formatCount(simulationTokens.length)} Solana tokens</span>
            <span>
              {formatPct(
                simulationTokens.length
                  ? (fallen / simulationTokens.length) * 100
                  : null,
              )}{" "}
              overrun
            </span>
            <span>{active.length} active sectors</span>
          </div>
        </div>
      </div>
      {mode === "analyst" && analystView}
      <div hidden={mode !== "simulation"}>
        <main className="mx-auto max-w-[1400px] space-y-5 px-4 py-4 sm:px-6 lg:px-8">
          <Battlefield
            key={sector + "/" + wave + "/" + run}
            tokens={simulationTokens}
            sectors={active}
            visible={mode === "simulation"}
            sector={sector}
            wave={wave}
            sound={sound}
            speed={speed}
            auto={auto}
            onSector={selectSector}
            onSound={() => setSound(!sound)}
            onSpeed={setSpeed}
            onAuto={() => setAuto(!auto)}
            onNext={() => setWave((n) => n + 1)}
            onReplay={() => setRun((n) => n + 1)}
            onAnalyst={inspectAnalyst}
          />
          <section aria-label="Sector barricades">
            <h2 className="mb-2 font-display text-xl font-bold uppercase">
              Sector Barricades
            </h2>
            <div className="grid grid-cols-2 gap-px border border-border-strong bg-border-strong sm:grid-cols-4 xl:grid-cols-8">
              {active.map((row) => (
                <button
                  key={row.launchpadSlug}
                  aria-pressed={row.launchpadSlug === sector}
                  type="button"
                  onClick={() => {
                    selectSector(row.launchpadSlug);
                    document.getElementById("command-mode")?.scrollIntoView();
                  }}
                  className="min-w-0 space-y-1.5 bg-bg-surface p-2.5 text-left hover:bg-bg-elevated aria-pressed:bg-accent-amber-soft"
                >
                  <span className="block truncate text-sm font-semibold">
                    {row.shortName}
                  </span>
                  <span className="block font-numeric text-xs text-text-secondary">
                    {formatPct(overrun(row))} overrun
                  </span>
                  <BarricadeBar size="sm" counts={row.outcomeCounts} />
                </button>
              ))}
            </div>
          </section>
          <button
            type="button"
            onClick={inspectAnalyst}
            className="flex w-full items-center justify-between gap-3 border border-border-strong bg-bg-elevated px-4 py-3 text-left font-display text-base font-semibold uppercase text-accent-amber hover:border-accent-amber"
          >
            Switch to Analyst Mode for Full Leaderboard, Sector Compare &amp;
            Cohort Waves <ArrowRight size={18} className="shrink-0" />
          </button>
        </main>
      </div>
    </>
  );
}

function subscribeMotion(callback: () => void) {
  const query = matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}
const reducedMotion = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;
const serverMotion = () => true;
const MemoDrawer = memo(TokenInspectDrawer);

interface BattlefieldProps {
  tokens: SimTokenPayload[];
  sectors: LaunchpadLeaderboardRow[];
  sector: SimSectorId;
  wave: number;
  visible: boolean;
  auto: boolean;
  speed: SimSpeed;
  sound: boolean;
  onSector: (id: SimSectorId) => void;
  onAuto: () => void;
  onSpeed: (value: SimSpeed) => void;
  onSound: () => void;
  onNext: () => void;
  onReplay: () => void;
  onAnalyst: () => void;
}

function Battlefield({
  tokens,
  sectors,
  sector,
  wave,
  visible,
  auto,
  speed,
  sound,
  onSector,
  onAuto,
  onSpeed,
  onSound,
  onNext,
  onReplay,
  onAnalyst,
}: BattlefieldProps) {
  const [start] = useState(() => createInitialSimState(tokens, sector, wave));
  const units = useMemo(
    () => [
      ...start.defenders
        .map((unit) => unit.token)
        .sort(
          (a, b) =>
            Number(b.outcomeClass === "thriving") -
              Number(a.outcomeClass === "thriving") || b.score - a.score,
        ),
      ...start.hostiles.map((unit) => unit.token),
    ],
    [start],
  );
  const [state, setState] = useState<SimState>(() => ({
    ...start,
    selectedTokenAddress: units[0]?.tokenAddress ?? start.selectedTokenAddress,
  }));
  const reduce = useSyncExternalStore(
    subscribeMotion,
    reducedMotion,
    serverMotion,
  );
  const [manualPause, setManualPause] = useState<boolean | null>(null);
  const paused = manualPause ?? reduce;
  const pending = useRef<SimInputCommand>({});
  const queueInput = useCallback(
    (input: SimInputCommand) => {
      if (!paused) pending.current = { ...pending.current, ...input };
    },
    [paused],
  );
  const selectToken = useCallback((address: string) => {
    setState((prev) => ({ ...prev, selectedTokenAddress: address }));
  }, []);

  const dawnSettling =
    state.phase === "dawn" &&
    (state.playerMuzzleFlashMs > 0 ||
      state.barricadeHitFlashMs > 0 ||
      state.projectiles.length > 0 ||
      state.particles.length > 0 ||
      state.defenders.some((d) => d.muzzleFlashMs > 0) ||
      state.hostiles.some(
        (h) => h.hitFlashMs > 0 || (h.state === "neutralized" && h.fadeMs > 0),
      ));

  useEffect(() => {
    pending.current = {};
    if (!visible || paused || (state.phase === "dawn" && !dawnSettling)) return;
    let frame = 0;
    let previous: number | null = null;
    const tick = (now: number) => {
      if (document.hidden) return;
      if (previous !== null) {
        const elapsed = Math.min(now - previous, 100);
        const input = pending.current;
        pending.current = {};
        setState((prev) =>
          stepSimulation(
            { ...prev, paused: false, autoDefend: auto, speed },
            elapsed,
            input,
          ),
        );
      }
      previous = now;
      frame = requestAnimationFrame(tick);
    };
    const resume = () => {
      cancelAnimationFrame(frame);
      previous = null;
      pending.current = {};
      if (!document.hidden) frame = requestAnimationFrame(tick);
    };
    resume();
    document.addEventListener("visibilitychange", resume);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", resume);
      pending.current = {};
    };
  }, [auto, speed, paused, visible, state.phase, dawnSettling]);

  if (!visible) return null;
  const hud = getSimHudSnapshot(state);
  const selected =
    state.sectorTokens.find(
      (t) => t.tokenAddress === state.selectedTokenAddress,
    ) ??
    units[0] ??
    null;
  return (
    <div className="space-y-3">
      <GameHudOverlay
        hud={hud}
        totalTokens={tokens.length}
        sectors={sectors}
        paused={paused}
        speed={speed}
        autoDefend={auto}
        soundEnabled={sound}
        onSector={onSector}
        onPlayPause={() => setManualPause(!paused)}
        onSpeed={onSpeed}
        onAutoDefend={onAuto}
        onSound={onSound}
        onReload={() => queueInput({ reload: true })}
      />
      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 border border-border-strong bg-bg-recessed">
          <LastStandCanvas
            simState={{ ...state, paused, speed, autoDefend: auto }}
            soundEnabled={sound}
            reducedMotion={reduce}
            onInput={queueInput}
            onSelectToken={selectToken}
          />
          {state.phase === "dawn" && state.dawnDebrief && (
            <DawnDebriefPanel
              debrief={state.dawnDebrief}
              hasNext={state.waveNumber < state.totalWavesInSector}
              onNext={onNext}
              onReplay={onReplay}
              onReplaySector={() => onSector(sector)}
              onAnalyst={onAnalyst}
            />
          )}
          <CoinGeckoAttribution variant="inline" />
        </div>
        <MemoDrawer token={selected} units={units} onSelect={selectToken} />
      </div>
    </div>
  );
}
