/**
 * Pure formatting helpers for Day in the Trenches.
 * Every numeric formatter returns "—" for null, undefined, or non-finite numbers
 * so missing or un-synced metrics are never misrepresented as zero.
 */

const BIDI_CONTROL_RE = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

export function sanitizeDisplayText(text: string | null | undefined): string {
  if (!text) return "";
  return text.replace(BIDI_CONTROL_RE, "");
}

export function formatSymbol(symbol: string | null | undefined): string {
  if (!symbol) return "—";
  const cleaned = sanitizeDisplayText(symbol).trim().replace(/^\$+/, "");
  return cleaned ? `$${cleaned}` : "—";
}

export function formatUsd(
  value: number | null | undefined,
  options?: { compact?: boolean; decimals?: number },
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  if (value === 0) {
    return "$0";
  }

  const compact = options?.compact ?? true;
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";

  if (compact) {
    if (abs >= 1_000_000_000) {
      return `${sign}$${(abs / 1_000_000_000).toFixed(2)}B`;
    }
    if (abs >= 1_000_000) {
      return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
    }
    if (abs >= 1_000) {
      return `${sign}$${(abs / 1_000).toFixed(1)}K`;
    }
  }

  const decimals =
    options?.decimals ?? (abs >= 100 ? 0 : abs >= 1 ? 2 : 4);
  const formatted = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(abs);
  return `${sign}${formatted}`;
}

export function formatSignedUsd(
  value: number | null | undefined,
  options?: { compact?: boolean; decimals?: number },
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  if (value === 0) {
    return "$0";
  }
  const absFormatted = formatUsd(Math.abs(value), options);
  return value > 0 ? `+${absFormatted}` : `-${absFormatted}`;
}

export function formatPriceUsd(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  if (value === 0) return "$0";
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 1000) {
    return `${sign}${new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 2,
    }).format(abs)}`;
  }
  if (abs >= 1) {
    return `${sign}$${abs.toFixed(2)}`;
  }
  if (abs >= 0.01) {
    return `${sign}$${abs.toFixed(4)}`;
  }
  if (abs >= 0.0001) {
    return `${sign}$${abs.toFixed(6)}`;
  }
  return `${sign}$${abs.toExponential(2)}`;
}

export function formatTokenAmount(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  if (value === 0) return "0";
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(1)}K`;
  if (abs >= 1) return `${sign}${abs.toFixed(2)}`;
  if (abs >= 0.0001) return `${sign}${abs.toFixed(4)}`;
  return `${sign}${abs.toExponential(2)}`;
}

export function formatPct(
  value: number | null | undefined,
  options?: { decimals?: number; signed?: boolean },
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  const decimals = options?.decimals ?? 1;
  const prefix = options?.signed && value > 0 ? "+" : "";
  return `${prefix}${value.toFixed(decimals)}%`;
}

export function formatCount(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatScore(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  return value.toFixed(1);
}

export function formatDays(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  if (value < 1) {
    const hours = Math.max(1, Math.round(value * 24));
    return `${hours}h`;
  }
  return `${value.toFixed(1)}d`;
}

export function shortAddress(
  address: string | null | undefined,
  head = 4,
  tail = 4,
): string {
  if (!address) return "—";
  if (address.length <= head + tail + 3) return address;
  return `${address.slice(0, head)}…${address.slice(-tail)}`;
}

export function formatDateUtc(
  isoOrDate: string | null | undefined,
  options?: { includeTime?: boolean },
): string {
  if (!isoOrDate) return "—";
  const parsed = new Date(isoOrDate);
  if (Number.isNaN(parsed.getTime())) {
    return isoOrDate;
  }
  const yyyy = parsed.getUTCFullYear();
  const mm = String(parsed.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(parsed.getUTCDate()).padStart(2, "0");
  if (!options?.includeTime) {
    return `${yyyy}-${mm}-${dd}`;
  }
  const hh = String(parsed.getUTCHours()).padStart(2, "0");
  const min = String(parsed.getUTCMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${min} UTC`;
}

export function getSectorCode(indexZeroBased: number): string {
  return `SEC-${String(indexZeroBased + 1).padStart(2, "0")}`;
}

export interface SectorStatusStamp {
  label: "HOLDING" | "CONTESTED" | "ZOMBIE" | "OVERRUN" | "LOST" | "NO DATA";
  tone: "thriving" | "surviving" | "zombie" | "dead" | "muted";
}

export function getSectorStatusStamp(row: {
  totalTokens: number;
  medianScore: number | null;
  outcomeCounts: {
    thriving: number;
    surviving: number;
    zombie: number;
    dead: number;
  };
}): SectorStatusStamp {
  if (row.totalTokens === 0 || row.medianScore === null) {
    return { label: "NO DATA", tone: "muted" };
  }
  const deadShare = row.outcomeCounts.dead / row.totalTokens;
  const aliveShare =
    (row.outcomeCounts.thriving + row.outcomeCounts.surviving) / row.totalTokens;

  if (deadShare >= 0.99 || (row.medianScore < 15 && aliveShare === 0)) {
    return { label: "LOST", tone: "dead" };
  }
  if (deadShare >= 0.6 || row.medianScore < 22) {
    return { label: "OVERRUN", tone: "dead" };
  }
  if (aliveShare >= 0.5 && row.medianScore >= 50) {
    return { label: "HOLDING", tone: "thriving" };
  }
  if (aliveShare >= 0.25 && row.medianScore >= 38) {
    return { label: "CONTESTED", tone: "surviving" };
  }
  return { label: "ZOMBIE", tone: "zombie" };
}

/** Badge colour follows the drawdown value: near the ATH reads neutral, deep losses read red. */
export function drawdownBadgeClass(athDrawdownPct: number): string {
  if (athDrawdownPct > -25) {
    return "border-border-strong bg-bg-recessed text-text-secondary";
  }
  if (athDrawdownPct > -60) {
    return "border-status-zombie/75 bg-status-zombie/12 text-status-zombie";
  }
  return "border-status-dead/75 bg-status-dead/12 text-status-dead";
}
