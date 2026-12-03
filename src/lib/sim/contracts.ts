import type { LaunchpadSlug } from "../contracts";
import type {
  TrenchDaySummary,
  TrenchToken,
  TrenchVerdict,
} from "../scoring/trench";

/**
 * Shared deterministic contracts for "A Day in the Trenches" — the 24-hour
 * Last Stand Solana launchpad replay simulation.
 *
 * One unified metaphor:
 * - Left barricade: ONE lone Trench Lookout (the Solana trader watching the day unfold)
 *   beside a glowing emerald Extraction Gate.
 * - Right-to-left field across 00:00 -> 23:59 UTC: Real Solana tokens emerging at
 *   their actual UTC launch hour:
 *   - `rug` (crimson brute charging the barricade)
 *   - `copycat` (flickering amber doppelganger clone)
 *   - `dead` (ash/rust collapsing walker)
 *   - `zombie` (olive crawling husk)
 *   - `survivor` (emerald flare runner passing safely through the Extraction Gate)
 *
 * Every unit, clock timestamp, count, and summary derives strictly from real
 * CoinGecko / GeckoTerminal Solana data — zero fabricated baselines.
 */

export type SimSectorId = "all" | LaunchpadSlug;

export type SimPhase = "replaying" | "summary";

export type SimSpeed = 1 | 2 | 4;

export type SimTokenPayload = TrenchToken;

export type SimUnitState =
  | "advancing"
  | "at_barricade"
  | "repelled"
  | "extracted";

export interface SimSectorSummary {
  id: SimSectorId;
  label: string;
  shortLabel: string;
  totalTokens: number;
  survivorsCount: number;
  rugsCount: number;
  copycatsCount: number;
  deadCount: number;
  zombiesCount: number;
  survivalRatePct: number;
}

/**
 * The lone Trench Lookout holding watch behind the sandbag barricade.
 * Automatically tracks and tags incoming threats (watch-first mode) and
 * optionally responds to harmless manual clicks while holding fire for Survivors.
 */
export interface SimLookout {
  aimX: number;
  aimY: number;
  muzzleFlashMs: number;
  fireCooldownMs: number;
  shotsFired: number;
  manualClicks: number;
}

/**
 * A single real Solana token traversing the 24-hour trench battlefield.
 */
export interface SimFieldToken {
  id: string;
  token: TrenchToken;
  verdict: TrenchVerdict;
  /** Normalized arena coordinates: x in [0.06..1.04], y in [0.38..0.90] */
  x: number;
  y: number;
  /** Normalized units per second moving leftward */
  speed: number;
  /** Scale multiplier derived from real volume/valuation tier (0.85..1.42) */
  scale: number;
  hp: number;
  maxHp: number;
  /** Walking/running animation phase in radians */
  stridePhase: number;
  /** Brief flash when tagged/repelled by lookout */
  hitFlashMs: number;
  state: SimUnitState;
  /** Remaining fade time in ms after repelled or extracted */
  fadeMs: number;
  /** Exact UTC minute-of-day (0..1439) when this token enters the replay */
  spawnMinuteOfDay: number;
  spawned: boolean;
}

export interface SimProjectile {
  id: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  ttlMs: number;
  maxTtlMs: number;
  /** Lookout warning/repel shot vs manual user click */
  source: "lookout" | "manual";
  /** Color hint matching the threat verdict */
  verdict: TrenchVerdict;
}

export interface SimParticle {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ttlMs: number;
  maxTtlMs: number;
  kind: "spark" | "rug_burst" | "clone_glitch" | "flare" | "dust";
}

export interface SimInputCommand {
  /** Pointer aim in normalized arena coordinates (0..1) */
  aimAt?: { x: number; y: number } | null;
  /** Click/tap on battlefield: inspects token & optionally fires harmless repel shot on threats */
  clickAt?: { x: number; y: number } | null;
  /** Directly select a token for inspection by mint address */
  inspectTokenAddress?: string | null;
  /** Scrub the 24-hour replay clock directly to a UTC minute (0..1440) */
  seekMinute?: number | null;
  /** Jump directly to the 24h End-of-Day Trench Summary */
  jumpToSummary?: boolean;
}

export interface SimReplayState {
  phase: SimPhase;
  sectorId: SimSectorId;
  sectorLabel: string;
  /** Current 24-hour UTC replay clock in minutes [0..1440] */
  clockMinute: number;
  /** Total wall-clock duration at 1x speed for a full 24h replay (ms) */
  dayDurationMs: number;
  elapsedMs: number;
  paused: boolean;
  /** Watch-first auto-lookout mode (true by default) */
  autoWatch: boolean;
  speed: SimSpeed;
  /** Visual barricade strain (0..100) from rug/threat impacts — never truncates the 24h replay */
  barricadeStrain: number;
  barricadeHitFlashMs: number;
  /** Emerald pulse (ms) on the Extraction Gate when a real Survivor passes safely */
  gatePulseMs: number;
  lookout: SimLookout;
  /** Real tokens scheduled across the 24-hour trench day */
  units: SimFieldToken[];
  projectiles: SimProjectile[];
  particles: SimParticle[];
  /** Currently inspected real Solana token mint address */
  selectedTokenAddress: string | null;
  /** Running counts of tokens that have entered the trench up to `clockMinute` */
  loggedCounts: Record<TrenchVerdict, number>;
  /** All real tokens in the active sector */
  sectorTokens: TrenchToken[];
  /** Authoritative 24h Trench Day Summary computed from real sector tokens */
  daySummary: TrenchDaySummary;
  nextEntitySeq: number;
}

export interface SimHudSnapshot {
  phase: SimPhase;
  sectorId: SimSectorId;
  sectorLabel: string;
  clockMinute: number;
  clockLabel: string;
  dayProgressPct: number;
  activeUnitsCount: number;
  loggedTotalCount: number;
  totalTokensInSector: number;
  loggedCounts: Record<TrenchVerdict, number>;
  finalCounts: Record<TrenchVerdict, number>;
  survivalRatePct: number;
  barricadeStrain: number;
  lookoutShotsFired: number;
}

export interface LastStandCanvasProps {
  state: SimReplayState;
  soundEnabled: boolean;
  reducedMotion: boolean;
  onInput: (input: SimInputCommand) => void;
  onSelectToken: (tokenAddress: string) => void;
  onSoundToggle?: () => void;
}

export const BARRICADE_X = 0.19;
export const EXTRACTION_GATE_Y = 0.45;
export const ARENA_GROUND_TOP_Y = 0.38;
export const ARENA_GROUND_BOTTOM_Y = 0.90;
export const DAY_MINUTES = 1440;
export const DEFAULT_DAY_DURATION_MS = 48_000;
