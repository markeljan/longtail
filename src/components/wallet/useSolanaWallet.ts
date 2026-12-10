"use client";

import { useEffect, useSyncExternalStore } from "react";
import { isValidSolanaAddress } from "@/lib/contracts";

const CONNECTED_KEY = "ditt:connected-wallet:v1";
const WALLET_STATE_EVENT = "ditt-connected-wallet-changed";

interface SolanaPublicKeyLike {
  toBase58?: () => string;
  toString: () => string;
}

export interface SolanaInjectedProvider {
  isConnected?: boolean;
  publicKey?: SolanaPublicKeyLike | null;
  connect: (options?: {
    onlyIfTrusted?: boolean;
  }) => Promise<{ publicKey?: SolanaPublicKeyLike } | void>;
  disconnect?: () => Promise<void>;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  off?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
}

export function detectSolanaProvider(): SolanaInjectedProvider | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    solana?: SolanaInjectedProvider;
    phantom?: { solana?: SolanaInjectedProvider };
    solflare?: SolanaInjectedProvider;
    backpack?: { solana?: SolanaInjectedProvider };
  };
  return (
    win.phantom?.solana ??
    win.solflare ??
    win.backpack?.solana ??
    win.solana ??
    null
  );
}

export function extractPubkey(key: unknown): string | null {
  if (!key || typeof key !== "object") return null;
  const pk = key as SolanaPublicKeyLike;
  const addr = (pk.toBase58?.() ?? pk.toString?.() ?? "").trim();
  return isValidSolanaAddress(addr) ? addr : null;
}

function readStoredWallet(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CONNECTED_KEY)?.trim() ?? "";
    return isValidSolanaAddress(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function setConnectedWalletAddress(address: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (address && isValidSolanaAddress(address)) {
      window.localStorage.setItem(CONNECTED_KEY, address.trim());
    } else {
      window.localStorage.removeItem(CONNECTED_KEY);
    }
  } catch {
    // Ignore storage errors in restricted contexts.
  }
  window.dispatchEvent(new Event(WALLET_STATE_EVENT));
}

function subscribe(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === CONNECTED_KEY || e.key === null) callback();
  };
  window.addEventListener(WALLET_STATE_EVENT, callback);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(WALLET_STATE_EVENT, callback);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * Shared read-only Solana wallet connection hook synced across SiteHeader,
 * TrenchMapVisualizer, and WalletLookupHero.
 */
export function useConnectedSolanaWallet(): {
  connectedAddress: string | null;
  connectWallet: () => Promise<{ address: string } | { error: "missing" | "failed" }>;
  disconnectWallet: () => Promise<void>;
} {
  const connectedAddress = useSyncExternalStore(
    subscribe,
    readStoredWallet,
    () => null,
  );

  useEffect(() => {
    const provider = detectSolanaProvider();
    if (!provider) return;

    // Sync immediately if the wallet extension is already connected in this tab.
    if (provider.isConnected) {
      const liveKey = extractPubkey(provider.publicKey);
      if (liveKey && liveKey !== readStoredWallet()) {
        setConnectedWalletAddress(liveKey);
      }
    }

    const handleConnect = (arg?: unknown) => {
      const liveKey = extractPubkey(arg) ?? extractPubkey(provider.publicKey);
      if (liveKey) setConnectedWalletAddress(liveKey);
    };
    const handleDisconnect = () => {
      setConnectedWalletAddress(null);
    };
    const handleAccountChanged = (nextKey?: unknown) => {
      const liveKey = extractPubkey(nextKey) ?? extractPubkey(provider.publicKey);
      setConnectedWalletAddress(liveKey);
    };

    provider.on?.("connect", handleConnect);
    provider.on?.("disconnect", handleDisconnect);
    provider.on?.("accountChanged", handleAccountChanged);

    return () => {
      const unsub = provider.off ?? provider.removeListener;
      unsub?.call(provider, "connect", handleConnect);
      unsub?.call(provider, "disconnect", handleDisconnect);
      unsub?.call(provider, "accountChanged", handleAccountChanged);
    };
  }, []);

  async function connectWallet(): Promise<
    { address: string } | { error: "missing" | "failed" }
  > {
    const provider = detectSolanaProvider();
    if (!provider) return { error: "missing" };
    try {
      let response: { publicKey?: SolanaPublicKeyLike } | void;
      try {
        response = await provider.connect({ onlyIfTrusted: false });
      } catch {
        response = await provider.connect();
      }
      const pubkey =
        extractPubkey(response?.publicKey) ?? extractPubkey(provider.publicKey);
      if (!pubkey) return { error: "failed" };
      setConnectedWalletAddress(pubkey);
      return { address: pubkey };
    } catch {
      return { error: "failed" };
    }
  }

  async function disconnectWallet(): Promise<void> {
    const provider = detectSolanaProvider();
    try {
      await provider?.disconnect?.();
    } catch {
      // Clear local connected state even if provider disconnect throws.
    }
    setConnectedWalletAddress(null);
  }

  return { connectedAddress, connectWallet, disconnectWallet };
}
