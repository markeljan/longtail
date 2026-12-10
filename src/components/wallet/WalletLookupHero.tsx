"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookmarkCheck,
  ShieldCheck,
  Trash2,
  Wallet,
} from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import {
  isValidSolanaAddress,
  type MarketWrappedData,
  type WrappedPeriod,
} from "@/lib/contracts";
import { formatSignedUsd, shortAddress } from "../Formatters";
import { setConnectedWalletAddress } from "./useSolanaWallet";

const STORAGE_KEY = "ditt:recent-wallets:v1";
const WALLET_EVENT = "ditt-wallets-updated";
const MAX_SAVED_WALLETS = 6;

export interface RecentWalletEntry {
  address: string;
  label?: string;
  savedAtIso: string;
}

const SERVER_SNAPSHOT: RecentWalletEntry[] = [];
let cachedRawJson: string | null = null;
let cachedList: RecentWalletEntry[] = [];

function readRecentWalletsSnapshot(): RecentWalletEntry[] {
  if (typeof window === "undefined") return SERVER_SNAPSHOT;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRawJson) return cachedList;
    cachedRawJson = raw;
    if (!raw) {
      cachedList = [];
      return cachedList;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      cachedList = [];
      return cachedList;
    }
    cachedList = parsed
      .filter(
        (item): item is RecentWalletEntry =>
          Boolean(item) &&
          typeof item === "object" &&
          typeof (item as RecentWalletEntry).address === "string" &&
          isValidSolanaAddress((item as RecentWalletEntry).address),
      )
      .slice(0, MAX_SAVED_WALLETS);
    return cachedList;
  } catch {
    return cachedList;
  }
}

function subscribeRecentWallets(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => onStoreChange();
  window.addEventListener("storage", handler);
  window.addEventListener(WALLET_EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(WALLET_EVENT, handler);
  };
}

export function useRecentWallets(): RecentWalletEntry[] {
  return useSyncExternalStore(
    subscribeRecentWallets,
    readRecentWalletsSnapshot,
    () => SERVER_SNAPSHOT,
  );
}

export function saveRecentWallet(address: string, label?: string): void {
  if (typeof window === "undefined") return;
  const trimmed = address.trim();
  if (!isValidSolanaAddress(trimmed)) return;
  const current = readRecentWalletsSnapshot();
  const next: RecentWalletEntry[] = [
    {
      address: trimmed,
      label: label?.trim() || undefined,
      savedAtIso: new Date().toISOString(),
    },
    ...current.filter((w) => w.address !== trimmed),
  ].slice(0, MAX_SAVED_WALLETS);
  const json = JSON.stringify(next);
  try {
    window.localStorage.setItem(STORAGE_KEY, json);
    cachedRawJson = json;
    cachedList = next;
    window.dispatchEvent(new Event(WALLET_EVENT));
  } catch {
    // Ignore storage quota errors in restricted browsing modes.
  }
}

export function removeRecentWallet(address: string): void {
  if (typeof window === "undefined") return;
  const next = readRecentWalletsSnapshot().filter((w) => w.address !== address);
  const json = JSON.stringify(next);
  try {
    window.localStorage.setItem(STORAGE_KEY, json);
    cachedRawJson = json;
    cachedList = next;
    window.dispatchEvent(new Event(WALLET_EVENT));
  } catch {
    // Ignore storage errors.
  }
}

export function buildWalletWrappedPath(
  address: string,
  _period?: WrappedPeriod,
): string {
  void _period;
  return `/wallet/${address}`;
}

interface SolanaPublicKeyLike {
  toBase58?: () => string;
  toString: () => string;
}

interface SolanaInjectedProvider {
  isPhantom?: boolean;
  isSolflare?: boolean;
  isBackpack?: boolean;
  publicKey?: SolanaPublicKeyLike | null;
  connect: (options?: {
    onlyIfTrusted?: boolean;
  }) => Promise<{ publicKey?: SolanaPublicKeyLike } | void>;
}

interface WindowWithSolanaWallets {
  solana?: SolanaInjectedProvider;
  phantom?: { solana?: SolanaInjectedProvider };
  solflare?: SolanaInjectedProvider;
  backpack?: { solana?: SolanaInjectedProvider };
}

function detectInjectedSolanaWallet(): {
  provider: SolanaInjectedProvider;
  name: string;
} | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as WindowWithSolanaWallets;
  if (win.phantom?.solana) {
    return { provider: win.phantom.solana, name: "Phantom" };
  }
  if (win.solflare) {
    return { provider: win.solflare, name: "Solflare" };
  }
  if (win.backpack?.solana) {
    return { provider: win.backpack.solana, name: "Backpack" };
  }
  if (win.solana) {
    const label = win.solana.isPhantom
      ? "Phantom"
      : win.solana.isSolflare
        ? "Solflare"
        : win.solana.isBackpack
          ? "Backpack"
          : "Solana Wallet";
    return { provider: win.solana, name: label };
  }
  return null;
}

interface WalletLookupHeroProps {
  period: WrappedPeriod;
  sampleWallets?: MarketWrappedData["sampleWallets"];
  compact?: boolean;
  initialAddress?: string;
}

const PERIOD_OPTIONS: ReadonlyArray<{ id: WrappedPeriod; label: string }> = [
  { id: "daily", label: "Daily (24h)" },
  { id: "weekly", label: "Weekly (7d)" },
  { id: "monthly", label: "Monthly (30d)" },
];

export function WalletLookupHero({
  period,
  sampleWallets = [],
  compact = false,
  initialAddress = "",
}: WalletLookupHeroProps) {
  const router = useRouter();
  const recentWallets = useRecentWallets();
  const [addressInput, setAddressInput] = useState(initialAddress);
  const [selectedPeriod, setSelectedPeriod] = useState<WrappedPeriod>(period);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [walletStatus, setWalletStatus] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);

  function goToWallet(rawAddr: string, label?: string) {
    const trimmed = rawAddr.trim();
    if (!isValidSolanaAddress(trimmed)) {
      setErrorMsg(
        "Enter a valid Solana base58 wallet address (32–44 characters).",
      );
      return;
    }
    setErrorMsg(null);
    saveRecentWallet(trimmed, label);
    router.push(buildWalletWrappedPath(trimmed, selectedPeriod));
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    goToWallet(addressInput);
  }

  async function handleReadOnlyConnect() {
    setErrorMsg(null);
    setWalletStatus(null);
    const detected = detectInjectedSolanaWallet();
    if (!detected) {
      setWalletStatus(
        "No Solana browser wallet extension found (Phantom, Solflare, or Backpack). Paste any public Solana address above or click a live sample trader below.",
      );
      return;
    }

    setConnecting(true);
    try {
      let response: { publicKey?: SolanaPublicKeyLike } | void;
      try {
        response = await detected.provider.connect({ onlyIfTrusted: false });
      } catch {
        response = await detected.provider.connect();
      }
      const keyObj = response?.publicKey ?? detected.provider.publicKey;
      const pubkey = keyObj?.toBase58?.() ?? keyObj?.toString?.() ?? "";
      if (!isValidSolanaAddress(pubkey)) {
        setErrorMsg(
          `Connected ${detected.name}, but no valid public address was returned.`,
        );
        return;
      }
      setConnectedWalletAddress(pubkey);
      setAddressInput(pubkey);
      setWalletStatus(`Connected ${detected.name} (read-only public key).`);
      goToWallet(pubkey, detected.name);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Wallet connection cancelled.";
      setErrorMsg(msg);
    } finally {
      setConnecting(false);
    }
  }

  return (
    <div
      className={`border border-border-strong bg-bg-surface ${
        compact ? "p-4" : "p-4 sm:p-6"
      }`}
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="min-w-0 flex-1">
            <label htmlFor="wallet-wrapped-input" className="sr-only">
              Solana wallet public address
            </label>
            <input
              id="wallet-wrapped-input"
              type="text"
              value={addressInput}
              onChange={(e) => {
                setAddressInput(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="Paste any Solana wallet address (base58) for Trench Wrapped…"
              className="w-full border border-border-strong bg-bg-recessed px-3.5 py-2.5 font-numeric text-xs text-text-primary placeholder:text-text-muted focus:border-accent-amber focus:outline-none sm:text-sm"
            />
          </div>

          {/* Period Selector */}
          <div
            role="group"
            aria-label="Wrapped period"
            className="inline-flex shrink-0 border border-border-strong bg-bg-recessed p-0.5"
          >
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={selectedPeriod === opt.id}
                onClick={() => setSelectedPeriod(opt.id)}
                className={`px-3 py-2 font-display text-xs font-semibold uppercase tracking-[0.07em] transition-colors ${
                  selectedPeriod === opt.id
                    ? "bg-accent-amber text-bg-canvas"
                    : "text-text-secondary hover:text-text-primary"
                }`}
              >
                {compact ? opt.id : opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 border border-accent-amber bg-accent-amber px-4 py-2.5 font-display text-xs font-bold uppercase tracking-[0.08em] text-bg-canvas transition-colors hover:bg-accent-amber/90"
            >
              <span>Inspect Wrapped</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={handleReadOnlyConnect}
              disabled={connecting}
              className="inline-flex items-center justify-center gap-2 border border-border-strong bg-bg-elevated px-3.5 py-2.5 font-display text-xs font-semibold uppercase tracking-[0.07em] text-text-primary transition-colors hover:border-accent-amber hover:text-accent-amber disabled:opacity-60"
            >
              <Wallet className="h-3.5 w-3.5 text-accent-amber" aria-hidden="true" />
              <span>
                {connecting ? "Connecting…" : "Connect Wallet (Read-Only)"}
              </span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-text-muted">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck
              className="h-3.5 w-3.5 text-status-thriving"
              aria-hidden="true"
            />
            <span>
              Read-only public lookup · never requests a signature or transaction
            </span>
          </span>
          {walletStatus ? (
            <span className="text-accent-amber">{walletStatus}</span>
          ) : null}
        </div>

        {errorMsg ? (
          <p role="alert" className="text-xs font-medium text-status-dead">
            {errorMsg}
          </p>
        ) : null}
      </form>

      {/* Sample live traders from MarketWrappedData */}
      {!compact && sampleWallets.length > 0 ? (
        <div className="mt-4 border-t border-border-hairline pt-3.5">
          <div className="mb-2 font-numeric text-[11px] uppercase tracking-wider text-text-muted">
            1-Click Live Sample Traders (Real CoinGecko Wallet Data)
          </div>
          <div className="flex flex-wrap gap-2">
            {sampleWallets.map((sample) => (
              <Link
                key={sample.address}
                href={buildWalletWrappedPath(sample.address, selectedPeriod)}
                prefetch={false}
                onClick={() => saveRecentWallet(sample.address, sample.label)}
                className="group flex min-w-0 items-center gap-2.5 border border-border-strong bg-bg-recessed px-3 py-1.5 text-xs transition-colors hover:border-accent-amber hover:bg-bg-elevated"
              >
                <span
                  className={`dispatch-stamp ${
                    sample.kind === "winner"
                      ? "text-status-thriving"
                      : sample.kind === "loser"
                        ? "text-status-dead"
                        : "text-accent-amber"
                  }`}
                >
                  {sample.kind}
                </span>
                <span className="font-semibold text-text-primary group-hover:text-accent-amber">
                  {sample.label}
                </span>
                <span className="font-numeric text-[11px] text-text-muted">
                  {shortAddress(sample.address)}
                </span>
                {sample.pnlUsd !== null ? (
                  <span
                    className={`font-numeric text-[11px] font-semibold ${
                      sample.pnlUsd >= 0
                        ? "text-status-thriving"
                        : "text-status-dead"
                    }`}
                  >
                    {formatSignedUsd(sample.pnlUsd)}
                  </span>
                ) : null}
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      {/* Zero-auth localStorage Recent / Saved Wallets */}
      {recentWallets.length > 0 ? (
        <div className="mt-3 border-t border-border-hairline pt-3">
          <div className="mb-2 flex items-center gap-1.5 font-numeric text-[11px] uppercase tracking-wider text-text-muted">
            <BookmarkCheck className="h-3.5 w-3.5 text-accent-amber" aria-hidden="true" />
            <span>Recent / Saved Wallets (Browser Local)</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {recentWallets.map((entry) => (
              <div
                key={entry.address}
                className="inline-flex items-center border border-border-strong bg-bg-recessed text-xs"
              >
                <Link
                  href={buildWalletWrappedPath(entry.address, selectedPeriod)}
                  prefetch={false}
                  className="px-2.5 py-1 font-numeric text-[11px] text-text-secondary hover:text-accent-amber"
                >
                  {entry.label ? `${entry.label} · ` : ""}
                  {shortAddress(entry.address, 5, 4)}
                </Link>
                <button
                  type="button"
                  onClick={() => removeRecentWallet(entry.address)}
                  className="border-l border-border-hairline px-1.5 py-1 text-text-muted hover:text-status-dead"
                  aria-label={`Remove saved wallet ${shortAddress(entry.address)}`}
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
