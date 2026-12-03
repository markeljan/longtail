import { ExternalLink } from "lucide-react";

interface CoinGeckoAttributionProps {
  variant?: "inline" | "footer" | "compact";
  className?: string;
}

const COINGECKO_URL =
  "https://www.coingecko.com/en/api?utm_source=launchpad-survival&utm_medium=referral";
const GECKOTERMINAL_URL =
  "https://www.geckoterminal.com?utm_source=launchpad-survival&utm_medium=referral";

function CoinGeckoMark() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle cx="12" cy="12" r="10.5" fill="#4aba6a" fillOpacity="0.16" stroke="#4aba6a" strokeWidth="1.5" />
      <path
        d="M8.5 14.5C9.5 16 11.2 16.8 13.2 16.6C15.5 16.3 17 14.4 17 12.2C17 9.6 14.9 7.6 12.1 7.6C9.5 7.6 7.5 9.4 7.5 11.9"
        stroke="#4aba6a"
        strokeWidth="1.7"
        strokeLinecap="square"
      />
      <circle cx="13.8" cy="10.5" r="1.2" fill="#e8a828" />
    </svg>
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
        <CoinGeckoMark />
        <span>
          Data by{" "}
          <a
            href={COINGECKO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-text-primary underline decoration-border-strong hover:text-accent-amber"
          >
            CoinGecko API
          </a>{" "}
          &amp;{" "}
          <a
            href={GECKOTERMINAL_URL}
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

  if (variant === "footer") {
    return (
      <div
        className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-text-secondary ${className}`}
      >
        <CoinGeckoMark />
        <span>
          Powered by{" "}
          <a
            href={COINGECKO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-text-primary underline decoration-border-strong hover:text-accent-amber"
          >
            CoinGecko API
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>{" "}
          · On-chain Solana DEX data provided by{" "}
          <a
            href={GECKOTERMINAL_URL}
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
        <CoinGeckoMark />
        <span>
          Powered by{" "}
          <a
            href={COINGECKO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-text-primary underline decoration-border-strong hover:text-accent-amber"
          >
            CoinGecko API
          </a>{" "}
          · On-chain pool telemetry by{" "}
          <a
            href={GECKOTERMINAL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-text-primary underline decoration-border-strong hover:text-accent-amber"
          >
            GeckoTerminal
          </a>
        </span>
      </div>
      <span className="font-numeric text-[11px] text-text-muted">
        Independent analytics · Real API snapshots only
      </span>
    </div>
  );
}
