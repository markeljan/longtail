"use client";

import { useState } from "react";

interface TokenAvatarProps {
  src?: string | null;
  imageUrl?: string | null;
  symbol: string;
  name?: string;
  size?: number | "sm" | "md" | "lg";
}

function resolveAvatarSize(size: number | "sm" | "md" | "lg"): number {
  if (typeof size === "number") return size;
  if (size === "sm") return 30;
  if (size === "lg") return 48;
  return 36;
}

export function TokenAvatar({
  src,
  imageUrl,
  symbol,
  name,
  size = 36,
}: TokenAvatarProps) {
  const [failed, setFailed] = useState(false);
  const px = resolveAvatarSize(size);
  const resolvedSrc = src ?? imageUrl ?? null;
  const initials = (symbol.replace(/[^a-zA-Z0-9]/g, "").slice(0, 3) || "?").toUpperCase();

  if (!resolvedSrc || failed) {
    return (
      <div
        style={{ width: px, height: px }}
        className="flex shrink-0 items-center justify-center border border-border-strong bg-bg-elevated font-display text-xs font-bold uppercase tracking-wider text-accent-amber"
        aria-hidden="true"
      >
        {initials}
      </div>
    );
  }

  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={resolvedSrc}
      alt={`${name ?? symbol} token icon`}
      width={px}
      height={px}
      onError={() => setFailed(true)}
      className="shrink-0 border border-border-strong bg-bg-recessed object-cover"
      style={{ width: px, height: px }}
    />
  );
}
