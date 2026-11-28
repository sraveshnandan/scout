"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Eye, Hand, Monitor, Play, Power, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { PlatformIcon } from "@/components/app/brand";
import { ComputerScreen, usePreviewUrl } from "@/components/app/computer-screen";
import { READ_ONLY_NOTICE, SOCIAL_CONFIG, SOCIAL_PLATFORMS } from "@/lib/social-platforms";
import type { SocialPlatform, SocialStatus } from "@/db/schema";
import { cn } from "@/lib/utils";

export type ConnectionView = {
  platform: SocialPlatform;
  status: SocialStatus;
  accountHandle: string | null;
  lastVerifiedAt: string | null;
};

const HEARTBEAT_MS = 15_000;

async function post<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
}

export function ConnectSocials({
  configured,
  initialState,
  initialConnections,
}: {
  configured: boolean;
  initialState: string | null;
  initialConnections: ConnectionView[];
}) {
  const [connections, setConnections] = useState(() => toMap(initialConnections));
  const [state, setState] = useState<string | null>(initialState);
  const [active, setActive] = useState<SocialPlatform | null>(
    () => initialConnections.find((c) => c.status === "connecting")?.platform ?? null
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "error" | "info" | "success"; text: string } | null>(null);
  const [viewOnly, setViewOnly] = useState(false);

  const running = state === "running";
  const preview = usePreviewUrl(viewOnly, running);

  // Live state + heartbeat (while the computer is on screen, a finishing deep run won't stop it).
  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`/api/computer?viewing=1`, { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { computer: { state: string } | null; connections: ConnectionView[] };
      setState(data.computer?.state ?? null);
      setConnections(toMap(data.connections));
    } catch {}
  }, []);

  useEffect(() => {
    if (!configured) return;
    const initial = setTimeout(() => void refresh(), 0);
    const t = setInterval(() => document.visibilityState === "visible" && refresh(), HEARTBEAT_MS);
    return () => {
      clearTimeout(initial);
      clearInterval(t);
    };
  }, [configured, refresh]);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setMessage(null);
    try {
      await fn();
    } catch (err) {
      setMessage({ tone: "error", text: (err as Error).message });
    } finally {
      setBusy(null);
    }
  };

  const connect = (platform: SocialPlatform) =>
    run(`connect:${platform}`, async () => {
      setState((s) => (s === "running" ? s : "starting"));
      try {
        await post("/api/computer/connect", { platform });
      } catch (err) {
        await refresh();
        throw err;
      }
      setState("running");
      setViewOnly(false);
      setActive(platform);
      patch(platform, { status: "connecting" });
    });

  const verify = (platform: SocialPlatform) =>
    run("verify", async () => {
      const r = await post<{ status: SocialStatus; accountHandle?: string | null; message?: string }>("/api/computer/verify", { platform });
      if (r.status === "connected") {
        patch(platform, { status: "connected", accountHandle: r.accountHandle ?? null });
        setActive(null);
        setMessage({ tone: "success", text: `${SOCIAL_CONFIG[platform].label} connected${r.accountHandle ? ` as ${r.accountHandle}` : ""}.` });
      } else {
        setMessage({ tone: "info", text: r.message ?? "Not signed in yet." });
      }
    });

  const disconnect = (platform: SocialPlatform) =>
    run(`disconnect:${platform}`, async () => {
      await post("/api/computer/disconnect", { platform });
      patch(platform, { status: "not_connected", accountHandle: null });
      if (active === platform) setActive(null);
    });

  const start = () =>
    run("start", async () => {
      setState("starting");
      try {
        await post("/api/computer/start");
      } catch (err) {
        await refresh();
        throw err;
      }
      setState("running");
    });

  const stop = () =>
    run("stop", async () => {
      await post("/api/computer/stop");
      setState("stopped");
      setActive(null);
    });

  function patch(platform: SocialPlatform, p: Partial<ConnectionView>) {
    setConnections((m) => ({ ...m, [platform]: { ...(m[platform] ?? emptyConn(platform)), ...p } }));
  }

  const starting = state === "starting" || state === "creating" || busy === "start" || (!!busy?.startsWith("connect:") && !running);

  return (
    <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
      <div className="space-y-3">
        <p className="flex items-start gap-2 rounded-xl border border-primary/25 bg-primary/5 p-3 text-xs text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
          {READ_ONLY_NOTICE}
        </p>
        {SOCIAL_PLATFORMS.map((platform) => {
          const c = connections[platform] ?? emptyConn(platform);
          const label = SOCIAL_CONFIG[platform].label;
          const connecting = busy === `connect:${platform}`;
          return (
            <div
              key={platform}
              className={cn("flex items-center justify-between gap-3 rounded-xl border bg-card p-4", active === platform && "border-primary/50")}
            >
              <div className="flex min-w-0 items-center gap-3">
                <PlatformIcon platform={platform} size="lg" />
                <div className="min-w-0">
                  <p className="font-medium">{label}</p>
                  <p className={cn("truncate text-xs", c.status === "expired" ? "text-amber-300" : "text-muted-foreground")}>
                    {c.status === "connected"
                      ? c.accountHandle || "Signed in"
                      : c.status === "connecting"
                        ? "Waiting for sign-in…"
                        : c.status === "expired"
                          ? "Sign-in expired"
                          : "Not connected"}
                  </p>
                </div>
              </div>
              {c.status === "connected" ? (
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                    Connected <Check className="size-3.5" />
                  </span>
                  <span className="flex gap-2 text-xs text-muted-foreground">
                    <button type="button" className="hover:text-foreground disabled:opacity-50" disabled={!!busy || !configured} onClick={() => connect(platform)}>
                      Reconnect
                    </button>
                    ·
                    <button type="button" className="hover:text-destructive disabled:opacity-50" disabled={!!busy} onClick={() => disconnect(platform)}>
                      Disconnect
                    </button>
                  </span>
                </div>
              ) : (
                <Button
                  variant={c.status === "expired" ? "default" : "outline"}
                  size="sm"
                  disabled={!!busy || !configured}
                  onClick={() => (c.status === "connecting" && running ? setActive(platform) : connect(platform))}
                >
                  {connecting ? <Spinner /> : c.status === "expired" ? "Reconnect" : c.status === "connecting" && running ? "Continue" : "Connect"}
                </Button>
              )}
            </div>
          );
        })}
      </div>

      {/* Browser frame */}
      <section className="flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card">
        <div className="flex flex-wrap items-center gap-2 border-b px-4 py-2.5">
          <span className="flex gap-1.5" aria-hidden>
            <span className="size-2.5 rounded-full bg-red-400/70" />
            <span className="size-2.5 rounded-full bg-amber-400/70" />
            <span className="size-2.5 rounded-full bg-emerald-400/70" />
          </span>
          <span className="ml-2 flex items-center gap-1.5 text-xs text-muted-foreground">
            <Monitor className="size-3.5" /> Cloud computer ·{" "}
            <span className={cn(running ? "text-emerald-400" : starting ? "text-primary" : "text-muted-foreground")}>
              {!configured ? "not configured" : starting ? "starting…" : (state ?? "not started")}
            </span>
          </span>
          <span className="flex-1" />
          {running && (
            <>
              <Button size="sm" variant="ghost" className="gap-1.5" onClick={() => setViewOnly((v) => !v)}>
                {viewOnly ? <Hand className="size-3.5" /> : <Eye className="size-3.5" />}
                {viewOnly ? "Take over" : "Give back to agent"}
              </Button>
              <Button size="sm" variant="ghost" className="gap-1.5 text-muted-foreground" onClick={stop} disabled={!!busy}>
                {busy === "stop" ? <Spinner /> : <Power className="size-3.5" />} Stop computer
              </Button>
            </>
          )}
        </div>

        {active && running && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-primary/5 px-4 py-3">
            <p className="text-sm">
              Sign in to <span className="font-medium">{SOCIAL_CONFIG[active].label}</span> in the window below, then click{" "}
              <span className="font-medium">I&apos;m signed in</span>.
            </p>
            <Button size="sm" onClick={() => verify(active)} disabled={!!busy} className="gap-1.5">
              {busy === "verify" ? <Spinner /> : <Check className="size-4" />} I&apos;m signed in
            </Button>
          </div>
        )}

        {message && (
          <p
            className={cn(
              "border-b px-4 py-2 text-sm",
              message.tone === "error" && "text-destructive",
              message.tone === "info" && "text-amber-300",
              message.tone === "success" && "text-emerald-400"
            )}
          >
            {message.text}
          </p>
        )}

        <div className="flex-1">
          {!configured ? (
            <Placeholder>
              <p>The cloud computer isn&apos;t configured. Add COMPUTERS_API_URL and COMPUTERS_API_KEY to your server env.</p>
            </Placeholder>
          ) : starting ? (
            <div className="relative aspect-[1280/800] w-full">
              <Skeleton className="absolute inset-0 rounded-none" />
              <p className="absolute inset-0 grid place-items-center text-sm text-muted-foreground">
                <span className="flex items-center gap-2">
                  <Spinner /> Starting your cloud computer…
                </span>
              </p>
            </div>
          ) : running ? (
            <ComputerScreen url={preview.url} error={preview.error} onReload={preview.reload} />
          ) : (
            <Placeholder>
              <p className="max-w-sm">
                {state === "stopped" || state === "archived"
                  ? "Your cloud computer is stopped. Your files and sign-ins are kept, and nothing is charged while it's stopped."
                  : "Pick a platform to connect, or start your cloud computer. You'll sign in yourself in a private cloud browser."}
              </p>
              <Button onClick={start} disabled={!!busy} className="gap-1.5">
                <Play className="size-4" /> Start computer
              </Button>
            </Placeholder>
          )}
        </div>
      </section>
    </div>
  );
}

function Placeholder({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid aspect-[1280/800] w-full place-items-center p-6 text-center">
      <div className="flex flex-col items-center gap-4 text-sm text-muted-foreground">{children}</div>
    </div>
  );
}

function emptyConn(platform: SocialPlatform): ConnectionView {
  return { platform, status: "not_connected", accountHandle: null, lastVerifiedAt: null };
}

function toMap(list: ConnectionView[]) {
  return Object.fromEntries(list.map((c) => [c.platform, c])) as Partial<Record<SocialPlatform, ConnectionView>>;
}
