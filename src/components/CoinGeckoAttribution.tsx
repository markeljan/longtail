import { ExternalLink } from "lucide-react";

const COINGECKO_REFERRAL_URL =
  "https://www.coingecko.com/en/api?utm_source=launchpad-survival&utm_medium=referral";
const GECKOTERMINAL_REFERRAL_URL =
  "https://www.geckoterminal.com?utm_source=launchpad-survival&utm_medium=referral";

interface CoinGeckoAttributionProps {
  variant?: "inline" | "footer";
  className?: string;
}

/**
 * Complies with CoinGecko's brand attribution guidelines by clearly crediting
 * CoinGecko API and GeckoTerminal with outbound referral links without
 * implying partnership or endorsement.
 */
export function CoinGeckoAttribution({
  variant = "inline",
  className = "",
}: CoinGeckoAttributionProps) {
  if (variant === "footer") {
    return (
      <div
        className={`flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-text-secondary ${className}`}
      >
        <CoinGeckoGlyph />
        <span>
          Powered by{" "}
          <a
            href={COINGECKO_REFERRAL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-text-primary underline decoration-border-strong underline-offset-4 transition-colors hover:text-status-thriving"
          >
            CoinGecko API
            <ExternalLink className="h-3 w-3 opacity-70" aria-hidden="true" />
          </a>{" "}
          <span className="text-text-muted">•</span> On-chain data by{" "}
          <a
            href={GECKOTERMINAL_REFERRAL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-text-primary underline decoration-border-strong underline-offset-4 transition-colors hover:text-status-surviving"
          >
            GeckoTerminal
            <ExternalLink className="h-3 w-3 opacity-70" aria-hidden="true" />
          </a>
        </span>
      </div>
    );
  }

  return (
    <div
      className={`inline-flex flex-wrap items-center gap-2 rounded-md border border-border-hairline bg-bg-surface/80 px-2.5 py-1.5 text-[11px] text-text-secondary ${className}`}
    >
      <CoinGeckoGlyph />
      <span>
        Powered by{" "}
        <a
          href={COINGECKO_REFERRAL_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-text-primary underline decoration-border-strong underline-offset-2 hover:text-status-thriving"
        >
          CoinGecko API
        </a>
        {" • "}
        On-chain data by{" "}
        <a
          href={GECKOTERMINAL_REFERRAL_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-text-primary underline decoration-border-strong underline-offset-2 hover:text-status-surviving"
        >
          GeckoTerminal
        </a>
      </span>
    </div>
  );
}

function CoinGeckoGlyph() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle
        cx="12"
        cy="12"
        r="10.5"
        fill="#141a24"
        stroke="#8dc63f"
        strokeWidth="1.5"
      />
      <circle cx="12" cy="12" r="6" fill="#8dc63f" fillOpacity="0.2" />
      <circle cx="14" cy="10" r="1.5" fill="#8dc63f" />
      <path
        d="M8 14.5C9.3 15.8 11.4 16.2 13.5 15.4"
        stroke="#8dc63f"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
