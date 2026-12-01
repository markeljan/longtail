"use client";

import { useState } from "react";

interface TokenAvatarProps {
  symbol: string;
  name: string;
  imageUrl: string | null;
  size?: "sm" | "md" | "lg";
}

const SIZE_CLASSES: Record<NonNullable<TokenAvatarProps["size"]>, string> = {
  sm: "h-7 w-7 text-[10px]",
  md: "h-9 w-9 text-xs",
  lg: "h-12 w-12 text-sm",
};

/**
 * Renders a token logo with a graceful initials avatar fallback when `imageUrl`
 * is missing or fails to load, preventing broken image icons or console noise.
 */
export function TokenAvatar({
  symbol,
  name,
  imageUrl,
  size = "md",
}: TokenAvatarProps) {
  const [failed, setFailed] = useState(false);

  const initials = (symbol || name || "?")
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 3)
    .toUpperCase() || "?";

  if (!imageUrl || failed) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center rounded-full border border-border-strong bg-bg-elevated font-mono font-semibold text-text-secondary ${SIZE_CLASSES[size]}`}
        aria-label={`${symbol || name} avatar`}
      >
        {initials}
      </span>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={imageUrl}
      alt={`${symbol || name} logo`}
      onError={() => setFailed(true)}
      loading="lazy"
      decoding="async"
      className={`shrink-0 rounded-full border border-border-hairline bg-bg-elevated object-cover ${SIZE_CLASSES[size]}`}
    />
  );
}
