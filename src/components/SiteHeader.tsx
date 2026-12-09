"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Crosshair, Map as MapIcon, Search, Swords, Wallet } from "lucide-react";
import { useState } from "react";
import { isValidSolanaAddress, type WrappedPeriod } from "@/lib/contracts";
import { BrandMark } from "./BrandMark";
import { formatDateUtc, formatPriceUsd } from "./Formatters";
import { GlobalTokenSearch } from "./GlobalTokenSearch";

export type PrimaryNavKey = "wrapped" | "traders" | "launchpads" | "report";

const NAV_ITEMS: ReadonlyArray<{
  key: PrimaryNavKey;
  href: string;
  label: string;
  icon: typeof MapIcon;
}> = [
  { key: "wrapped", href: "/", label: "Trench Map", icon: MapIcon },
  { key: "traders", href: "/traders", label: "Traders", icon: Swords },
  {
    key: "launchpads",
    href: "/launchpad/pump-fun",
    label: "Launchpads",
    icon: Crosshair,
  },
];

/* ── Shared header primitives (also used by the trench map & trader board) ── */

/**
 * External token icon / trader PFP with a monogram fallback. Always a plain
 * <img> (never next/image) so un-configured CDN hosts cannot throw.
 */
export function TrenchAvatar({
  src,
  label,
  className = "",
  textClassName = "text-xs",
}: {
  src: string | null | undefined;
  label: string;
  className?: string;
  textClassName?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const cleaned = label.replace(/^[@$]+/, "").trim();
  const monogram = (cleaned.slice(0, 3) || "?").toUpperCase();
  const safeSrc =
    src && /^https?:\/\//i.test(src.trim()) && !/missing\.png$/i.test(src.trim())
      ? src.trim()
      : null;
  const showImage = Boolean(safeSrc) && failedSrc !== safeSrc;

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-bg-elevated font-display font-bold text-text-primary ${className}`}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={safeSrc as string}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          draggable={false}
          ref={(el) => {
            // The image may fail before hydration attaches onError.
            if (el && el.complete && el.naturalWidth === 0 && safeSrc) {
              setFailedSrc(safeSrc);
            }
          }}
          onError={() => setFailedSrc(safeSrc ?? null)}
          className="size-full object-cover"
        />
      ) : (
        <span aria-hidden="true" className={textClassName}>
          {monogram}
        </span>
      )}
    </span>
  );
}

interface SolanaPublicKeyLike {
  toBase58?: () => string;
  toString: () => string;
}

interface SolanaInjectedProvider {
  publicKey?: SolanaPublicKeyLike | null;
  connect: (options?: {
    onlyIfTrusted?: boolean;
  }) => Promise<{ publicKey?: SolanaPublicKeyLike } | void>;
}

function detectSolanaProvider(): SolanaInjectedProvider | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    solana?: SolanaInjectedProvider;
    phantom?: { solana?: SolanaInjectedProvider };
    solflare?: SolanaInjectedProvider;
    backpack?: { solana?: SolanaInjectedProvider };
  };
  return (
    win.phantom?.solana ?? win.solflare ?? win.backpack?.solana ?? win.solana ?? null
  );
}

/** Read-only Phantom / Solflare / Backpack connect that routes to the wallet journey. */
export function WalletConnectButton({
  period = "weekly",
  className = "",
}: {
  period?: WrappedPeriod;
  className?: string;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<"idle" | "connecting" | "missing" | "error">(
    "idle",
  );

  async function handleConnect() {
    const provider = detectSolanaProvider();
    if (!provider) {
      setStatus("missing");
      window.setTimeout(() => setStatus("idle"), 3200);
      return;
    }
    setStatus("connecting");
    try {
      const response = await provider.connect();
      const key = response?.publicKey ?? provider.publicKey;
      const pubkey = key?.toBase58?.() ?? key?.toString?.() ?? "";
      if (!isValidSolanaAddress(pubkey)) {
        setStatus("error");
        return;
      }
      setStatus("idle");
      router.push(
        period === "weekly" ? `/wallet/${pubkey}` : `/wallet/${pubkey}/${period}`,
      );
    } catch {
      setStatus("error");
      window.setTimeout(() => setStatus("idle"), 3200);
    }
  }

  const label =
    status === "connecting"
      ? "Connecting…"
      : status === "missing"
        ? "No wallet found"
        : status === "error"
          ? "Connect failed"
          : "Connect Wallet";

  return (
    <button
      type="button"
      onClick={handleConnect}
      disabled={status === "connecting"}
      title="Read-only: we only read your public key, never request signatures"
      className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-accent-emerald/50 bg-accent-emerald/10 px-3 text-xs font-semibold text-accent-emerald transition-colors hover:bg-accent-emerald/20 disabled:opacity-70 ${className}`}
    >
      <Wallet className="size-3.5" aria-hidden="true" />
      <span aria-live="polite">{label}</span>
    </button>
  );
}

export function SiteHeader({
  solPriceUsd,
  asOfIso,
  activeNav,
}: {
  solPriceUsd?: number | null;
  asOfIso?: string | null;
  activeNav?: PrimaryNavKey;
}) {
  const pathname = usePathname();
  // The trench map embeds its own omni-search; avoid a duplicate search box (and id).
  const showSearch = !(pathname === "/" || pathname?.startsWith("/wrapped"));
  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-bg-canvas/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-5 gap-y-2.5 px-4 py-2.5 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex min-w-0 items-center gap-2 font-display text-sm font-bold tracking-wide sm:text-lg"
        >
          <BrandMark className="size-7 shrink-0" />
          <span className="whitespace-nowrap text-text-primary">
            DAY IN THE TRENCHES
          </span>
          <span className="hidden whitespace-nowrap rounded border border-accent-amber/40 bg-accent-amber-soft px-1.5 py-0.5 font-numeric text-[9px] font-semibold tracking-wider text-accent-amber sm:inline">
            SOLANA
          </span>
        </Link>

        <nav
          aria-label="Primary"
          className="order-3 flex w-full min-w-0 items-center gap-1 overflow-x-auto text-[13px] scroll-slim md:order-none md:w-auto"
        >
          {NAV_ITEMS.map((item) => {
            const isActive =
              activeNav === item.key ||
              (item.key === "wrapped" && activeNav === "report");
            const Icon = item.icon;
            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium transition-colors ${
                  isActive
                    ? "bg-white/[0.07] text-text-primary"
                    : "text-text-secondary hover:bg-white/[0.04] hover:text-text-primary"
                }`}
              >
                <Icon
                  className={`size-3.5 ${isActive ? "text-accent-emerald" : ""}`}
                  aria-hidden="true"
                />
                {item.label}
              </Link>
            );
          })}
          <a
            href="#global-trench-search"
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium text-text-secondary transition-colors hover:bg-white/[0.04] hover:text-text-primary ${showSearch ? "lg:hidden" : ""}`}
          >
            <Search className="size-3.5" aria-hidden="true" />
            Search
          </a>
        </nav>

        {showSearch ? (
          <div className="order-last w-full min-w-0 lg:order-none lg:ml-auto lg:w-56 xl:w-72">
            <GlobalTokenSearch className="sm:w-full" />
          </div>
        ) : null}

        <div
          className={`flex min-w-0 items-center justify-end gap-2 ${showSearch ? "ml-auto lg:ml-0" : "ml-auto"}`}
        >
          <span
            title={`Latest synced CoinGecko snapshot · ${formatDateUtc(asOfIso, { includeTime: true })}`}
            className={`hidden h-9 items-center gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 font-numeric text-[11px] text-text-primary sm:inline-flex ${showSearch ? "lg:hidden xl:inline-flex" : ""}`}
          >
            <span
              aria-hidden="true"
              className="telemetry-pulse inline-block size-1.5 rounded-full bg-accent-emerald"
            />
            SOL {formatPriceUsd(solPriceUsd)}
          </span>
          <WalletConnectButton />
        </div>
      </div>
    </header>
  );
}
