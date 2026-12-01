"use client";

import { Check, Copy, ExternalLink, Image as ImageIcon } from "lucide-react";
import { useState } from "react";

interface ShareCardPreviewProps {
  title: string;
  subtitle: string;
  imagePath: string;
}

export function ShareCardPreview({
  title,
  subtitle,
  imagePath,
}: ShareCardPreviewProps) {
  const [copied, setCopied] = useState(false);
  const [imgError, setImgError] = useState(false);

  async function handleCopyUrl() {
    try {
      const origin =
        typeof window !== "undefined" ? window.location.origin : "";
      await navigator.clipboard.writeText(`${origin}${imagePath}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="rounded-xl border border-border-hairline bg-bg-surface p-5">
      <div className="flex flex-col gap-3 border-b border-border-hairline pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <ImageIcon
              className="h-4 w-4 text-status-surviving"
              aria-hidden="true"
            />
            <h2 className="font-display text-base font-semibold text-text-primary">
              {title}
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-text-secondary">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyUrl}
            className="inline-flex items-center gap-1.5 rounded-md border border-border-hairline bg-bg-elevated px-3 py-1.5 text-xs font-medium text-text-primary transition-colors hover:border-border-strong"
          >
            {copied ? (
              <>
                <Check
                  className="h-3.5 w-3.5 text-status-thriving"
                  aria-hidden="true"
                />
                <span className="text-status-thriving">Copied URL</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy Image URL</span>
              </>
            )}
          </button>

          <a
            href={imagePath}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-md border border-status-surviving/40 bg-status-surviving/15 px-3 py-1.5 text-xs font-medium text-text-primary transition-colors hover:bg-status-surviving/25"
          >
            <span>Open PNG</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>

      <div className="mt-4 overflow-hidden rounded-lg border border-border-strong bg-bg-canvas">
        {imgError ? (
          <div className="flex aspect-[1200/630] w-full items-center justify-center p-6 text-center text-xs text-text-muted">
            Preview unavailable in offline render — open{" "}
            <code className="mx-1 font-mono text-text-secondary">
              {imagePath}
            </code>{" "}
            directly.
          </div>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={imagePath}
            alt={title}
            onError={() => setImgError(true)}
            className="aspect-[1200/630] w-full object-cover"
          />
        )}
      </div>
    </section>
  );
}
