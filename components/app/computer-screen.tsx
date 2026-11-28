"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MonitorX, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const SCREEN_W = 1280;
const SCREEN_H = 800;
/** Preview links work for an hour; ask for a new one a bit before that. */
const REFRESH_MS = 50 * 60_000;

/**
 * Fetches a live-preview URL for the signed-in user's cloud computer from our server.
 * The browser never talks to CloudHike's API — it only receives this URL.
 */
export function usePreviewUrl(viewOnly: boolean, enabled = true) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);
  const invalidate = useCallback(() => { seq.current++; }, []);

  const load = useCallback(
    async (fresh = false) => {
      const id = ++seq.current;
      setError(null);
      try {
        const res = await fetch("/api/computer/preview", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ viewOnly, fresh }),
        });
        const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
        if (id !== seq.current) return;
        if (!res.ok || !data.url) throw new Error(data.error || "Could not open the live view.");
        setUrl(data.url);
      } catch (err) {
        if (id === seq.current) {
          setUrl(null);
          setError((err as Error).message);
        }
      }
    },
    [viewOnly]
  );

  useEffect(() => {
    if (!enabled) {
      invalidate();
      return;
    }
    const initial = setTimeout(() => void load(), 0);
    const t = setInterval(() => load(true), REFRESH_MS);
    return () => {
      clearTimeout(initial);
      clearInterval(t);
      invalidate();
    };
  }, [enabled, load, invalidate]);

  return { url: enabled ? url : null, error, reload: () => load(true) };
}

/** The live desktop in an iframe. `variant="thumb"` renders a 300×188 non-interactive, scaled-down view. */
export function ComputerScreen({
  url,
  error,
  onReload,
  variant = "full",
  className,
}: {
  url: string | null;
  error?: string | null;
  onReload?: () => void;
  variant?: "full" | "thumb";
  className?: string;
}) {
  if (variant === "thumb") {
    const width = 300;
    const scale = width / SCREEN_W;
    return (
      <div className={cn("relative overflow-hidden rounded-md bg-black", className)} style={{ width, height: Math.round(SCREEN_H * scale) }}>
        {url ? (
          <iframe
            src={url}
            title="Live cloud computer"
            tabIndex={-1}
            className="pointer-events-none absolute top-0 left-0 origin-top-left border-0"
            style={{ width: SCREEN_W, height: SCREEN_H, transform: `scale(${scale})` }}
          />
        ) : (
          <Skeleton className="size-full rounded-none" />
        )}
      </div>
    );
  }

  return (
    <div className={cn("relative aspect-[1280/800] w-full overflow-hidden bg-black", className)}>
      {url ? (
        <iframe
          key={url}
          src={url}
          title="Live cloud computer"
          className="absolute inset-0 size-full border-0"
          allow="clipboard-read; clipboard-write"
          onError={onReload}
        />
      ) : error ? (
        <div className="absolute inset-0 grid place-items-center p-6 text-center">
          <div className="flex flex-col items-center gap-3 text-sm text-muted-foreground">
            <MonitorX className="size-6" />
            <p>{error}</p>
            {onReload && (
              <Button size="sm" variant="outline" className="gap-1.5" onClick={onReload}>
                <RefreshCw className="size-3.5" /> Reconnect view
              </Button>
            )}
          </div>
        </div>
      ) : (
        <Skeleton className="absolute inset-0 rounded-none" />
      )}
    </div>
  );
}

/** "2:41" countdown to an ISO deadline, ticking every second. */
export function useCountdown(deadlineAt: string | null, active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(t);
  }, [active]);
  if (!deadlineAt) return null;
  const s = Math.max(0, Math.round((Date.parse(deadlineAt) - now) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
