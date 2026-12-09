import { ExternalLink } from "lucide-react";

interface CoinGeckoAttributionProps {
  variant?: "inline" | "footer" | "compact" | "card";
  className?: string;
}

export const COINGECKO_ATTRIBUTION_URL =
  "https://www.coingecko.com/en/api?utm_source=day-in-the-trenches&utm_medium=referral";
export const GECKOTERMINAL_ATTRIBUTION_URL =
  "https://www.geckoterminal.com?utm_source=day-in-the-trenches&utm_medium=referral";

function SourceBadge() {
  return (
    <span className="inline-flex shrink-0 items-center border border-status-thriving/60 bg-bg-recessed px-1.5 py-0.5 font-numeric text-[10px] font-semibold uppercase tracking-wider text-status-thriving">
      COINGECKO API
    </span>
  );
}

export function CoinGeckoAttribution({
  variant = "inline",
  className = "",
}: CoinGeckoAttributionProps) {
  if (variant === "compact") {
    return (
      <div
        className={`inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-text-secondary ${className}`}
      >
        <SourceBadge />
        <span>
          Data powered by{" "}
          <a
            href={COINGECKO_ATTRIBUTION_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-text-primary underline decoration-border-strong hover:text-accent-amber"
          >
            CoinGecko API
          </a>{" "}
          &amp;{" "}
          <a
            href={GECKOTERMINAL_ATTRIBUTION_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-text-primary underline decoration-border-strong hover:text-accent-amber"
          >
            GeckoTerminal
          </a>
        </span>
      </div>
    );
  }

  if (variant === "card") {
    return (
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-t border-border-hairline bg-bg-recessed px-4 py-2 text-[11px] text-text-secondary ${className}`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <SourceBadge />
          <span>
            Data powered by{" "}
            <a
              href={COINGECKO_ATTRIBUTION_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-text-primary underline decoration-border-strong hover:text-accent-amber"
            >
              CoinGecko API
            </a>{" "}
            &amp;{" "}
            <a
              href={GECKOTERMINAL_ATTRIBUTION_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-text-primary underline decoration-border-strong hover:text-accent-amber"
            >
              GeckoTerminal
            </a>
          </span>
        </div>
        <span className="font-numeric text-[10px] uppercase tracking-wider text-text-muted">
          dayinthetrenches.xyz
        </span>
      </div>
    );
  }

  if (variant === "footer") {
    return (
      <div
        className={`flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-text-secondary ${className}`}
      >
        <SourceBadge />
        <span>
          Data powered by{" "}
          <a
            href={COINGECKO_ATTRIBUTION_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-text-primary underline decoration-border-strong hover:text-accent-amber"
          >
            CoinGecko API
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>{" "}
          &amp;{" "}
          <a
            href={GECKOTERMINAL_ATTRIBUTION_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-text-primary underline decoration-border-strong hover:text-accent-amber"
          >
            GeckoTerminal
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        </span>
      </div>
    );
  }

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 border-t border-border-hairline bg-bg-recessed px-4 py-2.5 text-xs text-text-secondary ${className}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <SourceBadge />
        <span>
          Data powered by{" "}
          <a
            href={COINGECKO_ATTRIBUTION_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-text-primary underline decoration-border-strong hover:text-accent-amber"
          >
            CoinGecko API
          </a>{" "}
          &amp;{" "}
          <a
            href={GECKOTERMINAL_ATTRIBUTION_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-text-primary underline decoration-border-strong hover:text-accent-amber"
          >
            GeckoTerminal
          </a>
        </span>
      </div>
      <span className="font-numeric text-[11px] text-text-muted">
        Real Solana onchain telemetry · zero synthetic baselines
      </span>
    </div>
  );
}
