import type { LaunchpadSlug, OutcomeClass } from "../contracts";

/**
 * Shared deterministic contracts for the Launchpad Survival "The Last Stand"
 * barricade defense simulation. Every unit, wave, and metric derives strictly
 * from real CoinGecko/GeckoTerminal Solana token records — zero fabricated data.
 */

export type SimSectorId = "all" | LaunchpadSlug;

export type SimPhase = "briefing" | "wave" | "dawn";

export type SimUnitRole = "defender" | "crawler" | "walker";

export type SimSpeed = 1 | 2 | 4;

/**
 * Lightweight, serializable real-token payload passed from Server Components
 * (`src/app/page.tsx`) into the client-side simulation engine.
 */
export interface SimTokenPayload {
  tokenAddress: string;
  poolAddress: string;
  launchpadSlug: LaunchpadSlug;
  launchpadName: string;
  symbol: string;
  name: string;
  imageUrl: string | null;
  outcomeClass: OutcomeClass;
  score: number;
  reserveUsd: number;
  volume24hUsd: number;
  effectiveValuationUsd: number | null;
  peakValuationUsd: number | null;
  athDrawdownPct: number | null;
  txTotal24h: number;
  ageDays: number;
  estimatedDaysToDeath: number | null;
  cohortDay: string;
  cohortWeek: string;
  holdersCount: number | null;
  hasTop40Holders: boolean;
  graduationCompleted: boolean | null;
}

export interface SimSectorSummary {
  id: SimSectorId;
  label: string;
  shortLabel: string;
  totalTokens: number;
  defendersCount: number;
  crawlersCount: number;
  walkersCount: number;
  medianScore: number | null;
  survival1dPct: number | null;
  survival7dPct: number | null;
  survival30dPct: number | null;
  overrunPct: number;
}

export interface SimDefender {
  id: string;
  token: SimTokenPayload;
  /** Barricade slot index (0..N-1) along the left defensive wall */
  slotIndex: number;
  /** Normalized y lane position (0.38..0.88) */
  y: number;
  /** Fire cadence derived from real score & volume */
  fireCooldownMs: number;
  cooldownRemainingMs: number;
  /** Damage per shot derived from real reserveUsd & score */
  damagePerShot: number;
  /** Milliseconds remaining on muzzle flash animation */
  muzzleFlashMs: number;
  /** Current aim angle in radians */
  aimAngleRad: number;
  shotsFired: number;
  kills: number;
}

export interface SimHostile {
  id: string;
  token: SimTokenPayload;
  role: "walker" | "crawler";
  /** Normalized arena coordinates: x in [BARRICADE_X..1.05], y in [0.38..0.90] */
  x: number;
  y: number;
  /** Normalized units per second moving leftward */
  speed: number;
  /** Scale multiplier derived from real valuation/FDV tier (0.85..1.45) */
  scale: number;
  hp: number;
  maxHp: number;
  /** Damage per second dealt to the barricade upon reaching BARRICADE_X */
  attackDps: number;
  /** Walking animation phase */
  stridePhase: number;
  /** Brief flash when hit by player/defender shot */
  hitFlashMs: number;
  state: "advancing" | "attacking" | "neutralized";
  /** Time remaining before corpse fades after neutralization */
  fadeMs: number;
  /** Spawn delay from start of wave in ms */
  spawnAtMs: number;
  spawned: boolean;
}

export interface SimProjectile {
  id: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  /** Remaining visual tracer lifetime in ms */
  ttlMs: number;
  maxTtlMs: number;
  source: "player" | "defender";
}

export interface SimParticle {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ttlMs: number;
  maxTtlMs: number;
  kind: "spark" | "blood" | "casing" | "dust";
}

export interface SimWaveDefinition {
  waveNumber: number;
  sectorId: SimSectorId;
  sectorLabel: string;
  cohortLabel: string;
  totalTokensInSector: number;
  defenders: SimTokenPayload[];
  hostiles: SimTokenPayload[];
}

export interface SimDawnDebrief {
  sectorId: SimSectorId;
  sectorLabel: string;
  waveNumber: number;
  barricadeHeld: boolean;
  barricadeIntegrityPct: number;
  realTotalTokens: number;
  realThrivingCount: number;
  realSurvivingCount: number;
  realZombieCount: number;
  realDeadCount: number;
  neutralizedCount: number;
  shotsFired: number;
  accuracyPct: number;
  topDefender: SimTokenPayload | null;
  deadliestHostile: SimTokenPayload | null;
  ogCardPath: string;
}

export interface SimInputCommand {
  /** Player manual shot at normalized arena coordinates (x in 0..1, y in 0..1) */
  shootAt?: { x: number; y: number } | null;
  /** Current pointer aim in normalized arena coordinates */
  aimAt?: { x: number; y: number } | null;
  /** Select/inspect unit closest to normalized coordinates */
  inspectAt?: { x: number; y: number } | null;
  /** Reload player marksman rifle */
  reload?: boolean;
}

export interface SimState {
  phase: SimPhase;
  sectorId: SimSectorId;
  sectorLabel: string;
  waveNumber: number;
  totalWavesInSector: number;
  cohortLabel: string;
  elapsedMs: number;
  paused: boolean;
  autoDefend: boolean;
  speed: SimSpeed;
  /** Barricade integrity (0..100) */
  barricadeHp: number;
  barricadeMaxHp: number;
  barricadeHitFlashMs: number;
  /** Player marksman rifle state */
  playerAimX: number;
  playerAimY: number;
  playerAmmo: number;
  playerMaxAmmo: number;
  playerReloadMs: number;
  playerFireCooldownMs: number;
  playerMuzzleFlashMs: number;
  playerShotsFired: number;
  playerHits: number;
  /** Entities grounded in real CoinGecko tokens */
  defenders: SimDefender[];
  hostiles: SimHostile[];
  projectiles: SimProjectile[];
  particles: SimParticle[];
  /** Currently inspected real Solana token */
  selectedTokenAddress: string | null;
  /** Summary computed when wave transitions to "dawn" */
  dawnDebrief: SimDawnDebrief | null;
  /** All tokens in current sector for accurate debrief & wave progression */
  sectorTokens: SimTokenPayload[];
  nextEntitySeq: number;
}

export interface SimHudSnapshot {
  phase: SimPhase;
  sectorId: SimSectorId;
  sectorLabel: string;
  waveNumber: number;
  totalWavesInSector: number;
  cohortLabel: string;
  barricadeIntegrityPct: number;
  activeHostilesCount: number;
  remainingHostilesCount: number;
  neutralizedHostilesCount: number;
  defendersCount: number;
  playerAmmo: number;
  playerMaxAmmo: number;
  reloading: boolean;
  realDeadCount: number;
  realZombieCount: number;
  realAliveCount: number;
}

export const BARRICADE_X = 0.19;
export const ARENA_GROUND_TOP_Y = 0.38;
export const ARENA_GROUND_BOTTOM_Y = 0.90;
