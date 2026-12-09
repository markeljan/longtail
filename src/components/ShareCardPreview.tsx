"use client";

import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  ExternalLink,
  Image as ImageIcon,
  RefreshCw,
  Share2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CoinGeckoAttribution } from "./CoinGeckoAttribution";

interface ShareCardPreviewProps {
  title: string;
  subtitle: string;
  imagePath: string;
  pagePath?: string;
  xShareText?: string;
  downloadFilename?: string;
}

function deriveDownloadFilename(imagePath: string, custom?: string): string {
  if (custom) return custom;
  const cleaned = imagePath.split("?")[0] ?? "";
  const parts = cleaned.split("/").filter(Boolean);
  const tail = parts.slice(-2).join("-") || "day-in-the-trenches-card";
  return `${tail}.png`;
}

export function ShareCardPreview({
  title,
  subtitle,
  imagePath,
  pagePath,
  xShareText,
  downloadFilename,
}: ShareCardPreviewProps) {
  const [copiedMode, setCopiedMode] = useState<"image" | "page" | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const timerRef = useRef<number | null>(null);

  const resolvedFilename = deriveDownloadFilename(imagePath, downloadFilename);
  const previewSrc =
    reloadKey > 0
      ? `${imagePath}${imagePath.includes("?") ? "&" : "?"}v=${reloadKey}`
      : imagePath;

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  async function handleCopy(targetPath: string, mode: "image" | "page") {
    try {
      const origin =
        typeof window !== "undefined"
          ? window.location.origin
          : "https://dayinthetrenches.xyz";
      await navigator.clipboard.writeText(`${origin}${targetPath}`);
      setCopiedMode(mode);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => setCopiedMode(null), 1800);
    } catch {
      setCopiedMode(null);
    }
  }

  function handleRetry() {
    setReloadKey((prev) => prev + 1);
  }

  const shareTargetUrl = pagePath
    ? `https://dayinthetrenches.xyz${pagePath}`
    : "https://dayinthetrenches.xyz";
  const xIntentHref = xShareText
    ? `https://twitter.com/intent/tweet?text=${encodeURIComponent(xShareText)}&url=${encodeURIComponent(shareTargetUrl)}`
    : null;

  return (
    <section className="border border-border-strong bg-bg-surface">
      <div className="flex flex-col gap-3 border-b border-border-strong bg-bg-elevated px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <ImageIcon
              className="h-4 w-4 shrink-0 text-accent-amber"
              aria-hidden="true"
            />
            <h2 className="font-display text-lg font-bold uppercase tracking-[0.03em] text-text-primary">
              {title}
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-text-secondary">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {pagePath ? (
            <button
              type="button"
              onClick={() => handleCopy(pagePath, "page")}
              className="inline-flex items-center gap-1.5 border border-border-strong bg-bg-recessed px-3 py-1.5 font-numeric text-[11px] font-medium uppercase tracking-wider text-text-primary transition-colors hover:border-accent-amber hover:text-accent-amber"
            >
              {copiedMode === "page" ? (
                <>
                  <Check
                    className="h-3.5 w-3.5 text-status-thriving"
                    aria-hidden="true"
                  />
                  <span className="text-status-thriving">Copied Link</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy Link</span>
                </>
              )}
            </button>
          ) : null}

          {xIntentHref ? (
            <a
              href={xIntentHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 border border-border-strong bg-bg-recessed px-3 py-1.5 font-numeric text-[11px] font-medium uppercase tracking-wider text-text-primary transition-colors hover:border-accent-amber hover:text-accent-amber"
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Share on X</span>
            </a>
          ) : null}

          <button
            type="button"
            onClick={() => handleCopy(imagePath, "image")}
            className="inline-flex items-center gap-1.5 border border-border-strong bg-bg-recessed px-3 py-1.5 font-numeric text-[11px] font-medium uppercase tracking-wider text-text-primary transition-colors hover:border-accent-amber hover:text-accent-amber"
          >
            {copiedMode === "image" ? (
              <>
                <Check
                  className="h-3.5 w-3.5 text-status-thriving"
                  aria-hidden="true"
                />
                <span className="text-status-thriving">Copied PNG URL</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy PNG URL</span>
              </>
            )}
          </button>

          <a
            href={imagePath}
            download={resolvedFilename}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 border border-border-strong bg-bg-recessed px-3 py-1.5 font-numeric text-[11px] font-medium uppercase tracking-wider text-text-primary transition-colors hover:border-status-surviving hover:text-status-surviving"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download PNG</span>
          </a>

          <a
            href={imagePath}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 border border-accent-amber/75 bg-accent-amber-soft px-3 py-1.5 font-numeric text-[11px] font-semibold uppercase tracking-wider text-accent-amber transition-colors hover:bg-accent-amber hover:text-bg-canvas"
          >
            <span>Open PNG</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>

      <div className="bg-bg-recessed p-3 sm:p-4">
        <ShareCardFrame
          key={previewSrc}
          previewSrc={previewSrc}
          imagePath={imagePath}
          title={title}
          onRetry={handleRetry}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-hairline bg-bg-recessed px-4 py-2.5 sm:px-5">
        <CoinGeckoAttribution variant="compact" />
        <span className="font-numeric text-[11px] uppercase tracking-wider text-text-muted">
          1200×630 PNG · Day in the Trenches
        </span>
      </div>
    </section>
  );
}

function ShareCardFrame({
  previewSrc,
  imagePath,
  title,
  onRetry,
}: {
  previewSrc: string;
  imagePath: string;
  title: string;
  onRetry: () => void;
}) {
  const [status, setStatus] = useState<"loading" | "loaded" | "error">("loading");

  return (
    <div className="relative aspect-[1200/630] w-full overflow-hidden border border-border-strong bg-bg-canvas">
      {status === "loading" ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-bg-canvas px-6 text-center"
        >
          <span className="font-numeric text-xs uppercase tracking-wider text-text-secondary">
            Rendering 1200×630 dispatch PNG…
          </span>
        </div>
      ) : null}

      {status === "error" ? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-bg-canvas px-6 text-center">
          <div className="inline-flex items-center gap-2 font-display text-sm font-semibold uppercase tracking-wider text-status-zombie">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            <span>PNG Preview Failed to Load</span>
          </div>
          <p className="max-w-md text-xs leading-relaxed text-text-secondary">
            Could not render{" "}
            <code className="font-mono text-text-primary">{imagePath}</code> in
            this frame. Open the route directly or retry after confirming the
            synced database snapshot is available.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 border border-border-strong bg-bg-elevated px-3 py-1.5 font-numeric text-[11px] font-medium uppercase tracking-wider text-text-primary transition-colors hover:border-accent-amber hover:text-accent-amber"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry Preview</span>
            </button>
            <a
              href={imagePath}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 border border-accent-amber/75 bg-accent-amber-soft px-3 py-1.5 font-numeric text-[11px] font-semibold uppercase tracking-wider text-accent-amber transition-colors hover:bg-accent-amber hover:text-bg-canvas"
            >
              <span>Open PNG</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={previewSrc}
          alt={title}
          width={1200}
          height={630}
          onLoad={() => setStatus("loaded")}
          onError={() => setStatus("error")}
          className="relative z-10 h-full w-full object-cover"
        />
      )}
    </div>
  );
}
