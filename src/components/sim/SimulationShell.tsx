"use client";

import { useSearchParams } from "next/navigation";
import {
  Suspense,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { ChartNoAxesColumn, Play } from "lucide-react";
import { type ScoringFormulaSpec } from "@/lib/contracts";
import {
  buildCopycatSwarms,
  buildTrenchDaySummary,
  type CopycatSwarm,
  type LaunchpadTrenchRow,
  type TrenchDaySummary,
  type TrenchToken,
} from "@/lib/scoring/trench";
import {
  createInitialReplayState,
  filterSectorTokens,
  getReplayHudSnapshot,
  getSectorLabel,
  hasActiveSummaryEffects,
  seekReplayToMinute,
  stepReplay,
  type SimInputCommand,
  type SimSectorId,
  type SimSpeed,
} from "@/lib/sim";
import { LastStandCanvas } from "@/components/sim/LastStandCanvas";
import { CoinGeckoAttribution } from "../CoinGeckoAttribution";
import { TrenchReportView } from "../TrenchReportView";
import { TrenchBucketsExplorer, TrenchStats } from "../TrenchBucketsExplorer";
import { DawnDebriefPanel } from "./DawnDebriefPanel";
import { GameHudOverlay } from "./GameHudOverlay";
import { TokenInspectDrawer } from "./TokenInspectDrawer";

interface Props {
  tokens: TrenchToken[];
  rows: LaunchpadTrenchRow[];
  summary: TrenchDaySummary;
  swarms: CopycatSwarm[];
  formula: ScoringFormulaSpec;
  initialMode?: string;
  initialSector?: string;
}

function UrlQuerySync({ onSync }: { onSync: (qs: string) => void }) {
  const params = useSearchParams();
  const serialized = params ? params.toString() : "";
  useEffect(() => {
    onSync(serialized);
  }, [serialized, onSync]);
  return null;
}

export function SimulationShell({
  tokens,
  rows,
  summary,
  swarms,
  formula,
  initialMode,
  initialSector,
}: Props) {
  const [queryString, setQueryString] = useState<string | null>(null);
  const query = useMemo(
    () => (queryString !== null ? new URLSearchParams(queryString) : null),
    [queryString],
  );
  const mode = query ? query.get("mode") : initialMode;
  const report = mode === "report" || mode === "analyst";
  const scopeParam = query ? query.get("sector") : initialSector;
  const sector =
    rows.find((r) => r.launchpadSlug === scopeParam)?.launchpadSlug ?? "all";
  function navigate(key: string, value: string | null) {
    const url = new URL(window.location.href);
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
    if (url.href !== window.location.href) {
      window.history.pushState(null, "", url);
      setQueryString(url.searchParams.toString());
    }
  }
  const scopedTokens = useMemo(
    () => (sector === "all" ? tokens : filterSectorTokens(tokens, sector)),
    [sector, tokens],
  );
  const scopedSummary = useMemo(
    () =>
      sector === "all"
        ? summary
        : buildTrenchDaySummary(scopedTokens, {
            scopeLabel: getSectorLabel(sector),
            asOfIso: summary.asOfIso,
          }),
    [scopedTokens, sector, summary],
  );
  const scopedSwarms = useMemo(
    () => (sector === "all" ? swarms : buildCopycatSwarms(scopedTokens)),
    [scopedTokens, sector, swarms],
  );
  const ogPath =
    sector === "all" ? "/api/og/cohort/latest" : `/api/og/launchpad/${sector}`;
  const active = "bg-accent-amber text-bg-canvas";
  const inactive = "text-text-secondary hover:bg-bg-surface";
  return (
    <>
      <Suspense fallback={null}>
        <UrlQuerySync onSync={setQueryString} />
      </Suspense>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-hairline pb-4">
        <div className="flex border border-border-strong bg-bg-recessed font-display text-sm font-semibold uppercase tracking-wide [&_button]:flex [&_button]:items-center [&_button]:gap-2 [&_button]:px-4 [&_button]:py-2">
          <button
            aria-pressed={!report}
            className={!report ? active : inactive}
            onClick={() => navigate("mode", null)}
          >
            <Play size={14} />
            Day Replay
          </button>
          <button
            aria-pressed={report}
            className={report ? active : inactive}
            onClick={() => navigate("mode", "report")}
          >
            <ChartNoAxesColumn size={14} />
            Trench Report
          </button>
        </div>
        <label className="flex items-center gap-2 text-xs text-text-secondary">
          Launchpad
          <select
            value={sector}
            onChange={(e) =>
              navigate(
                "sector",
                e.target.value === "all" ? null : e.target.value,
              )
            }
            className="border border-border-strong bg-bg-surface px-3 py-2 text-text-primary"
          >
            <option value="all">All Trenches</option>
            {rows.map((r) => (
              <option key={r.launchpadSlug} value={r.launchpadSlug}>
                {r.launchpadName}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl font-bold uppercase leading-none tracking-tight sm:text-5xl">
            {report ? "Trench Report" : "A Day in the Trenches"}
          </h1>
          <p className="mt-2 text-sm text-text-secondary">
            {report
              ? scopedSummary.windowLabel
              : `${scopedSummary.windowLabel} — select any token to inspect its verdict.`}
          </p>
        </div>
        <CoinGeckoAttribution variant="compact" />
      </div>
      <TrenchStats summary={scopedSummary} />
      {report ? (
        <TrenchReportView
          summary={scopedSummary}
          rows={
            sector === "all"
              ? rows
              : rows.filter((r) => r.launchpadSlug === sector)
          }
          swarms={scopedSwarms}
          formula={formula}
          ogPath={ogPath}
        />
      ) : (
        <>
          {scopedTokens.length ? (
            <Replay
              key={`replay-${sector}`}
              tokens={scopedTokens}
              sector={sector}
              asOfIso={summary.asOfIso}
              ogPath={ogPath}
              onReport={() => navigate("mode", "report")}
            />
          ) : (
            <p className="bg-bg-surface p-5 text-text-secondary">
              Awaiting synced Solana launches.
            </p>
          )}
          <TrenchBucketsExplorer
            key={sector}
            tokens={scopedTokens}
            swarms={scopedSwarms}
          />
        </>
      )}
    </>
  );
}

const MemoDrawer = memo(TokenInspectDrawer);
const motionQuery = "(prefers-reduced-motion: reduce)";
function subscribeMotion(callback: () => void) {
  const media = window.matchMedia(motionQuery);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}
const reducedMotion = () => window.matchMedia(motionQuery).matches;
const serverMotion = () => true;

function Replay({
  tokens,
  sector,
  asOfIso,
  ogPath,
  onReport,
}: {
  tokens: TrenchToken[];
  sector: SimSectorId;
  asOfIso: string | null;
  ogPath: string;
  onReport: () => void;
}) {
  const [state, setState] = useState(() =>
    createInitialReplayState(tokens, sector, { asOfIso }),
  );
  const reduce = useSyncExternalStore(
    subscribeMotion,
    reducedMotion,
    serverMotion,
  );
  const [manualPause, setManualPause] = useState<boolean | null>(null);
  const [speed, setSpeed] = useState<SimSpeed>(1);
  const [sound, setSound] = useState(false);
  const paused = manualPause ?? reduce;
  const pending = useRef<SimInputCommand>({});
  const onSelect = useCallback(
    (address: string) =>
      setState((s) => ({ ...s, selectedTokenAddress: address })),
    [],
  );
  const onInput = useCallback(
    (input: SimInputCommand) => {
      if (paused) setState((s) => stepReplay({ ...s, paused: true }, 0, input));
      else pending.current = { ...pending.current, ...input };
    },
    [paused],
  );
  const running =
    tokens.length > 0 &&
    (state.phase === "summary" ? hasActiveSummaryEffects(state) : !paused);
  useEffect(() => {
    if (!running) return;
    let frame = 0;
    let previous: number | null = null;
    function tick(now: number) {
      if (document.hidden) return;
      if (previous !== null) {
        const dt = Math.min(100, now - previous);
        const input = pending.current;
        pending.current = {};
        setState((s) => stepReplay({ ...s, paused: false, speed }, dt, input));
      }
      previous = now;
      frame = requestAnimationFrame(tick);
    }
    function restart() {
      cancelAnimationFrame(frame);
      previous = null;
      if (!document.hidden) frame = requestAnimationFrame(tick);
    }
    restart();
    document.addEventListener("visibilitychange", restart);
    return () => {
      cancelAnimationFrame(frame);
      pending.current = {};
      document.removeEventListener("visibilitychange", restart);
    };
  }, [running, speed]);
  function seek(minute: number) {
    pending.current = {};
    setState((s) => seekReplayToMinute(s, minute));
  }
  function replay() {
    pending.current = {};
    setState(createInitialReplayState(tokens, sector, { asOfIso }));
    setManualPause(false);
  }
  const minute = Math.floor(state.clockMinute);
  const ordered = useMemo(
    () => [...tokens].sort((a, b) => b.minuteOfDayUtc - a.minuteOfDayUtc),
    [tokens],
  );
  const feed = useMemo(
    () => ordered.filter((t) => t.minuteOfDayUtc <= minute).slice(0, 20),
    [ordered, minute],
  );
  const selected =
    tokens.find((t) => t.tokenAddress === state.selectedTokenAddress) ??
    feed[0] ??
    null;
  return (
    <div className="space-y-2">
      <GameHudOverlay
        hud={getReplayHudSnapshot(state)}
        buckets={state.daySummary.hourlyBuckets}
        paused={paused}
        speed={speed}
        sound={sound}
        onSeek={seek}
        onPlay={() => setManualPause(!paused)}
        onSpeed={() => setSpeed((s) => (s === 4 ? 1 : s === 2 ? 4 : 2))}
        onSound={() => setSound((s) => !s)}
        onReplay={replay}
      />
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid min-w-0 bg-bg-recessed">
          <div
            className="col-start-1 row-start-1"
            inert={state.phase === "summary"}
          >
            <LastStandCanvas
              state={{ ...state, paused, speed }}
              soundEnabled={sound}
              reducedMotion={reduce}
              onInput={onInput}
              onSelectToken={onSelect}
              onSoundToggle={() => setSound((s) => !s)}
            />
          </div>
          {state.phase === "summary" && (
            <div className="z-10 col-start-1 row-start-1 self-center">
              <DawnDebriefPanel
                summary={state.daySummary}
                ogPath={ogPath}
                onReplay={replay}
                onReport={onReport}
              />
            </div>
          )}
        </div>
        <MemoDrawer token={selected} feed={feed} onSelect={onSelect} />
      </div>
    </div>
  );
}
