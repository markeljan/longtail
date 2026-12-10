"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Crosshair, LogOut, Map as MapIcon, Search, Swords, Wallet } from "lucide-react";
import { useState } from "react";
import type { WrappedPeriod } from "@/lib/contracts";
import { BrandMark } from "./BrandMark";
import { formatDateUtc, formatPriceUsd, shortAddress } from "./Formatters";
import { GlobalTokenSearch } from "./GlobalTokenSearch";
import { useConnectedSolanaWallet } from "./wallet/useSolanaWallet";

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

/** Read-only Phantom / Solflare / Backpack connect that persists connected state across pages. */
export function WalletConnectButton({
  className = "",
}: {
  period?: WrappedPeriod;
  className?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { connectedAddress, connectWallet, disconnectWallet } =
    useConnectedSolanaWallet();
  const [status, setStatus] = useState<"idle" | "connecting" | "missing" | "error">(
    "idle",
  );

  async function handleConnect() {
    setStatus("connecting");
    const result = await connectWallet();
    if ("address" in result) {
      setStatus("idle");
      router.push(`/wallet/${result.address}`);
      return;
    }
    setStatus(result.error === "missing" ? "missing" : "error");
    window.setTimeout(() => setStatus("idle"), 3200);
  }

  if (connectedAddress) {
    const viewingOwn = pathname?.startsWith(`/wallet/${connectedAddress}`);
    return (
      <div
        className={`inline-flex h-9 shrink-0 items-center overflow-hidden rounded-lg border transition-colors ${
          viewingOwn
            ? "border-accent-emerald/70 bg-accent-emerald/15"
            : "border-accent-emerald/45 bg-accent-emerald/10"
        } ${className}`}
      >
        <Link
          href={`/wallet/${connectedAddress}`}
          prefetch={false}
          title={`Connected wallet ${connectedAddress} — view your Trench Journey`}
          className="inline-flex h-full items-center gap-1.5 whitespace-nowrap px-2.5 font-numeric text-xs font-semibold text-accent-emerald transition-colors hover:bg-accent-emerald/15"
        >
          <span
            className="size-1.5 rounded-full bg-accent-emerald shadow-[0_0_8px_rgba(34,197,94,0.8)]"
            aria-hidden="true"
          />
          <span>{shortAddress(connectedAddress, 4, 4)}</span>
        </Link>
        <button
          type="button"
          onClick={() => void disconnectWallet()}
          aria-label="Disconnect wallet"
          title="Disconnect wallet"
          className="inline-flex h-full items-center justify-center border-l border-accent-emerald/25 px-2 text-accent-emerald/80 transition-colors hover:bg-accent-crimson/20 hover:text-accent-crimson"
        >
          <LogOut className="size-3.5" aria-hidden="true" />
        </button>
      </div>
    );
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
