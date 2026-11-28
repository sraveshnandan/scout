"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, ChevronUp, Hand, Info, Maximize2, MousePointer2, PartyPopper, RotateCcw, Square, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { Toaster, toast } from "@/components/ui/toast";
import { PlatformIcon, ScoreBadge } from "@/components/app/brand";
import { ComputerScreen, useCountdown, usePreviewUrl } from "@/components/app/computer-screen";
import type { Usage } from "@/lib/plans";
import type { RunStatus } from "@/lib/leads";
import { cn } from "@/lib/utils";

const POLL_MS = 2_000;
const DONE_VISIBLE_MS = 4_000;
const isActive = (run: RunStatus | null) => run?.status === "queued" || run?.status === "running";

export type RunMode = "quick" | "deep";

type LeadRunContext = {
  businessId: string | null;
  run: RunStatus | null;
  active: boolean;
  starting: boolean;
  startError: string | null;
  usage: Usage | null;
  refreshUsage: () => Promise<void>;
  observeRun: (runId: string) => Promise<void>;
  resetCountdown: string | null;
  /** "quick" = free public web; "deep" = web + the user's cloud computer (connected accounts). */
  startRun: (mode?: RunMode) => Promise<void>;
  /** Bumps whenever lead data changed (new leads saved, run finished) so views can refetch. */
  dataVersion: number;
};

const Ctx = createContext<LeadRunContext | null>(null);

export function useLeadRun() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useLeadRun must be used inside <LeadRunProvider>");
  return ctx;
}

export function LeadRunProvider({
  businessId,
  initialUsage,
  children,
}: {
  businessId: string | null;
  initialUsage: Usage | null;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [run, setRun] = useState<RunStatus | null>(null);
  const [starting, setStarting] = useState(false);
  const [usageSnapshot, setUsageSnapshot] = useState<Usage | null>(null);
  const [initialSnapshot, setInitialSnapshot] = useState(initialUsage);
  if (initialSnapshot !== initialUsage) {
    setInitialSnapshot(initialUsage);
    setUsageSnapshot(null);
  }
  const usage = usageSnapshot ?? initialUsage;
  const [resetCountdown, setResetCountdown] = useState<string | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const [dataVersion, setDataVersion] = useState(0);
  const [card, setCard] = useState<"hidden" | "open" | "collapsed">("hidden");
  const [doneRun, setDoneRun] = useState<RunStatus | null>(null);
  // Large live view: "watch" (expanded from the card) or "help" (the agent needs the user).
  const [liveView, setLiveView] = useState<"watch" | "help" | null>(null);

  // Runs we have seen while queued/running in this session — only those trigger "Done" UI.
  const watched = useRef(new Set<string>());
  const lastLeads = useRef<number>(0);
  const pollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollRequest = useRef<AbortController | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastedHelp = useRef<string | null>(null);

  const refreshUsage = useCallback(async () => {
    try {
      const response = await fetch("/api/usage", { cache: "no-store" });
      if (response.ok) setUsageSnapshot(await response.json() as Usage);
    } catch {
      // Keep the last usage until the next successful refresh.
    }
  }, []);

  const resetAt = usage?.resetsAt;
  useEffect(() => {
    if (!resetAt) return;
    function updateClock() {
      const minutes = Math.max(0, Math.ceil((Date.parse(resetAt!) - Date.now()) / 60_000));
      const hours = Math.floor(minutes / 60);
      setResetCountdown(hours ? `${hours}h ${minutes % 60}m` : `${minutes}m`);
    }
    const tick = window.setTimeout(updateClock, 0);
    const clock = window.setInterval(updateClock, 30_000);
    const reset = window.setTimeout(() => void refreshUsage(), Math.max(0, Date.parse(resetAt) - Date.now()) + 250);
    return () => {
      window.clearTimeout(tick);
      window.clearInterval(clock);
      window.clearTimeout(reset);
    };
  }, [resetAt, refreshUsage]);

  useEffect(() => {
    const refresh = () => void refreshUsage();
    const timer = window.setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [refreshUsage]);

  const apply = useCallback(
    (next: RunStatus | null) => {
      setRun(next);
      if (!next) return;

      if (isActive(next)) {
        if (!watched.current.has(next.id)) void refreshUsage();
        watched.current.add(next.id);
        const helpKey = next.needsHuman ? `${next.id}:${next.humanReason}` : null;
        if (helpKey && toastedHelp.current !== helpKey) {
          toastedHelp.current = helpKey;
          setCard("open");
          toast.add({
            type: "warning",
            title: "Your agent needs you",
            description: next.humanReason || "It hit a sign-in or verification step.",
            timeout: 15_000,
          });
        }
        if (!next.needsHuman) setLiveView((v) => (v === "help" ? null : v));
        if (hideTimer.current) clearTimeout(hideTimer.current);
        setCard((c) => (c === "hidden" ? "open" : c));
        if (next.leadsFound !== lastLeads.current) {
          lastLeads.current = next.leadsFound;
          setDataVersion((v) => v + 1);
        }
        return;
      }

      // Final state: only react if we watched this run go by.
      if (!watched.current.has(next.id)) return;
      watched.current.delete(next.id);
      void refreshUsage();
      setLiveView(null);
      lastLeads.current = 0;
      setDataVersion((v) => v + 1);
      router.refresh();

      if (next.status === "succeeded") {
        setDoneRun(next);
        setCard((c) => (c === "hidden" ? c : "open"));
        hideTimer.current = setTimeout(() => setCard("hidden"), DONE_VISIBLE_MS);
      } else {
        setCard("open"); // keep failures visible until dismissed
      }
    },
    [router, refreshUsage]
  );

  const poll = useCallback(
    async function pollRun(url: string) {
      if (pollTimer.current) clearTimeout(pollTimer.current);
      pollRequest.current?.abort();
      const request = new AbortController();
      pollRequest.current = request;
      const latest = `/api/leads/runs/latest?businessId=${businessId}`;
      try {
        const res = await fetch(url, { cache: "no-store", signal: request.signal });
        if (!res.ok) {
          if (!request.signal.aborted) pollTimer.current = setTimeout(() => pollRun(latest), POLL_MS * 2);
          return;
        }
        const { run: next } = (await res.json()) as { run: RunStatus | null };
        if (request.signal.aborted) return;
        apply(next);
        pollTimer.current = isActive(next) && next
          ? setTimeout(() => pollRun(`/api/leads/runs/${next.id}`), POLL_MS)
          : setTimeout(() => pollRun(latest), 15_000);
      } catch {
        if (!request.signal.aborted) pollTimer.current = setTimeout(() => pollRun(url), POLL_MS * 2);
      }
    },
    [apply, businessId]
  );

  // Resume the active business's latest run and discover new scheduled runs.
  useEffect(() => {
    const initial = setTimeout(() => {
      setRun(null);
      setCard("hidden");
      setStartError(null);
      watched.current.clear();
      if (businessId) void poll(`/api/leads/runs/latest?businessId=${businessId}`);
    }, 0);
    return () => {
      clearTimeout(initial);
      pollRequest.current?.abort();
      if (pollTimer.current) clearTimeout(pollTimer.current);
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [businessId, poll]);

  const observeRun = useCallback(async (runId: string) => {
    watched.current.add(runId);
    setCard("open");
    await Promise.all([poll(`/api/leads/runs/${runId}`), refreshUsage()]);
  }, [poll, refreshUsage]);

  const startRun = useCallback(async (mode: RunMode = "quick") => {
    if (!businessId || starting) return;
    setStarting(true);
    setStartError(null);
    try {
      const res = await fetch("/api/leads/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ businessId, mode }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        runId?: string; error?: string; code?: string; usage?: Usage;
      };
      if (res.status === 429 && data.code === "QUOTA_EXCEEDED") {
        if (data.usage) setUsageSnapshot(data.usage);
        toast.add({ type: "warning", title: "Daily search limit reached", description: data.error });
        return;
      }
      if (!res.ok || !data.runId) throw new Error(data.error || "Could not start the agent.");
      await observeRun(data.runId);
    } catch (err) {
      setStartError((err as Error).message);
    } finally {
      setStarting(false);
    }
  }, [businessId, starting, observeRun]);

  const runId = run?.id;
  const resume = useCallback(async () => {
    if (!runId) return;
    await fetch(`/api/leads/runs/${runId}/resume`, { method: "POST" }).catch(() => {});
    setLiveView(null);
    poll(`/api/leads/runs/${runId}`);
  }, [runId, poll]);

  const stopAgent = useCallback(async () => {
    if (!runId) return;
    await fetch(`/api/leads/runs/${runId}/stop`, { method: "POST" }).catch(() => {});
    setLiveView(null);
    poll(`/api/leads/runs/${runId}`);
  }, [runId, poll]);

  const showComputer = !!run && isActive(run) && run.computerLive;

  return (
    <Ctx.Provider value={{ businessId, run, active: isActive(run), starting, startError, startRun, usage, refreshUsage, observeRun, resetCountdown, dataVersion }}>
      <Toaster>
        {children}
        {run && card !== "hidden" && (
          <LeadRunCard
            run={run}
            collapsed={card === "collapsed"}
            onToggle={() => setCard((c) => (c === "collapsed" ? "open" : "collapsed"))}
            onDismiss={() => setCard("hidden")}
            onRetry={() => startRun(run.mode)}
            retrying={starting || usage?.runsRemaining === 0}
            liveOpen={!!liveView}
            onOpenLive={() => setLiveView(run.needsHuman ? "help" : "watch")}
          />
        )}
        {run && showComputer && liveView && (
          <LiveComputerDialog
            run={run}
            mode={run.needsHuman ? "help" : liveView}
            onClose={() => setLiveView(null)}
            onResume={resume}
            onStop={stopAgent}
          />
        )}
      </Toaster>
      <RunDoneDialog
        run={doneRun}
        onClose={() => setDoneRun(null)}
        onView={() => {
          setDoneRun(null);
          router.push("/leads");
        }}
      />
    </Ctx.Provider>
  );
}

/* ---------- Floating status card ---------- */

const statusLabel = { queued: "Queued", running: "Running", succeeded: "Done", failed: "Failed" } as const;

function LeadRunCard({
  run,
  collapsed,
  onToggle,
  onDismiss,
  onRetry,
  retrying,
  liveOpen,
  onOpenLive,
}: {
  run: RunStatus;
  collapsed: boolean;
  onToggle: () => void;
  onDismiss: () => void;
  onRetry: () => void;
  retrying: boolean;
  liveOpen: boolean;
  onOpenLive: () => void;
}) {
  const active = isActive(run);
  const failed = run.status === "failed";
  const done = run.status === "succeeded";
  const needsYou = active && run.needsHuman;
  // Live preview only during phase 2 (the cloud computer), not during the web phase.
  const live = active && run.computerLive && !needsYou;

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "fixed right-4 bottom-4 z-40 w-[min(320px,calc(100vw-2rem))] animate-in rounded-xl border bg-popover text-popover-foreground shadow-xl shadow-black/30 duration-300 fade-in-0 slide-in-from-bottom-4",
        needsYou && "border-amber-400/60 ring-1 ring-amber-400/40"
      )}
    >
      <div className="flex items-center gap-2 px-3.5 py-2.5">
        <span className="relative flex size-2.5 items-center justify-center">
          {active && <span className={cn("absolute inset-0 animate-ping rounded-full", needsYou ? "bg-amber-400/60" : "bg-primary/60")} />}
          <span
            className={cn(
              "relative size-2 rounded-full",
              active && (needsYou ? "bg-amber-400" : "bg-primary"),
              done && "bg-emerald-400",
              failed && "bg-destructive"
            )}
          />
        </span>
        <span className="text-sm font-medium">{run.mode === "deep" ? "Deep search" : "Lead agent"}</span>
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-[11px] font-medium",
            run.status === "queued" && "bg-secondary text-muted-foreground",
            run.status === "running" && (needsYou ? "bg-amber-400/15 text-amber-300" : "bg-primary/15 text-primary"),
            done && "bg-emerald-400/15 text-emerald-300",
            failed && "bg-destructive/15 text-destructive"
          )}
        >
          {needsYou ? "Needs you" : statusLabel[run.status]}
        </span>
        {run.trigger === "schedule" && (
          <span className="text-[11px] text-muted-foreground">Scheduled</span>
        )}
        <span className="flex-1" />
        {collapsed && active && <span className="text-xs text-muted-foreground tabular-nums">{run.progress}%</span>}
        <button
          type="button"
          onClick={onToggle}
          className="rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
          aria-label={collapsed ? "Expand" : "Collapse"}
        >
          {collapsed ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
        </button>
        {!active && (
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
            aria-label="Dismiss"
          >
            <X className="size-4" />
          </button>
        )}
      </div>

      {!collapsed && (
        <div className="space-y-2.5 border-t px-2.5 pt-2.5 pb-3.5">
          {live && <LivePreviewThumb run={run} paused={liveOpen} onOpen={onOpenLive} />}
          <div className="space-y-2.5 px-1">
            {failed ? (
              <>
                <p className="text-sm text-destructive">{run.error || "The agent stopped unexpectedly."}</p>
                <Button size="sm" variant="outline" className="gap-1.5" onClick={onRetry} disabled={retrying}>
                  <RotateCcw className="size-3.5" /> Retry
                </Button>
              </>
            ) : needsYou ? (
              <>
                <p className="text-sm font-medium text-amber-300">Your agent needs you: {run.humanReason || "a sign-in or verification step"}</p>
                <p className="text-xs text-muted-foreground">It skips this site if nobody responds within 2 minutes.</p>
                <Button size="sm" className="gap-1.5 bg-amber-400 text-black hover:bg-amber-300" onClick={onOpenLive}>
                  <Hand className="size-3.5" /> Open computer
                </Button>
              </>
            ) : (
              <>
                <p className="line-clamp-2 text-sm font-medium">{run.currentStep || "Starting…"}</p>
                {run.thinking && (
                  <p key={run.thinking} className="line-clamp-2 animate-in text-xs text-muted-foreground italic duration-500 fade-in-0">
                    {run.thinking}
                  </p>
                )}
              </>
            )}
            <div className="h-1 overflow-hidden rounded-full bg-secondary">
              <div
                className={cn(
                  "h-full rounded-full transition-[width] duration-700",
                  failed ? "bg-destructive/60" : needsYou ? "bg-amber-400" : "bg-primary"
                )}
                style={{ width: `${Math.max(2, run.progress)}%` }}
              />
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">
              {run.leadsFound} lead{run.leadsFound === 1 ? "" : "s"} found · {run.hotLeads} hot
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/** Small, non-interactive live view of the cloud computer (phase 2 of a deep run). */
function LivePreviewThumb({ run, paused, onOpen }: { run: RunStatus; paused: boolean; onOpen: () => void }) {
  // While the large view is open, release this one (one live view at a time is plenty).
  const { url } = usePreviewUrl(true, !paused);
  const left = useCountdown(run.deadlineAt, true);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group relative block w-full overflow-hidden rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
      aria-label="Expand live view"
    >
      <ComputerScreen url={paused ? null : url} variant="thumb" />
      <span className="absolute top-1.5 left-1.5 flex items-center gap-1 rounded bg-red-500 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-white">
        <span className="size-1.5 animate-pulse rounded-full bg-white" /> LIVE
      </span>
      <span className="absolute top-1.5 right-1.5 grid size-6 place-items-center rounded bg-black/60 text-white opacity-0 transition-opacity group-hover:opacity-100">
        <Maximize2 className="size-3.5" />
      </span>
      <span className="absolute right-1.5 bottom-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[11px] text-white tabular-nums">
        Turn {Math.max(1, run.turns)}/{run.maxTurns}
        {left ? ` · ${left} left` : ""}
      </span>
    </button>
  );
}

/** Large live view: watch (view-only, with Take over / Stop agent) or help (interactive, Done → continue). */
function LiveComputerDialog({
  run,
  mode,
  onClose,
  onResume,
  onStop,
}: {
  run: RunStatus;
  mode: "watch" | "help";
  onClose: () => void;
  onResume: () => Promise<void>;
  onStop: () => Promise<void>;
}) {
  const [takenOver, setTakenOver] = useState(false);
  const [busy, setBusy] = useState<"resume" | "stop" | null>(null);
  const interactive = mode === "help" || takenOver;
  const { url, error, reload } = usePreviewUrl(!interactive);
  const left = useCountdown(run.deadlineAt, true);

  const act = async (kind: "resume" | "stop") => {
    setBusy(kind);
    try {
      await (kind === "resume" ? onResume() : onStop());
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="gap-3 sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {mode === "help" ? (
              <>
                <Hand className="size-4 text-amber-400" /> Your agent needs you
              </>
            ) : (
              <>
                <span className="flex items-center gap-1 rounded bg-red-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  <span className="size-1.5 animate-pulse rounded-full bg-white" /> LIVE
                </span>
                Cloud computer
              </>
            )}
          </DialogTitle>
          <DialogDescription>
            {mode === "help"
              ? `${run.humanReason || "Please handle the sign-in or verification step"} — then click "Done, continue". The agent never solves CAPTCHAs or types passwords itself.`
              : `Turn ${Math.max(1, run.turns)}/${run.maxTurns}${left ? ` · ${left} left` : ""} · ${run.thinking || run.currentStep || "Browsing…"}`}
          </DialogDescription>
        </DialogHeader>

        <div className={cn("overflow-hidden rounded-lg border", interactive && "ring-2 ring-amber-400/50")}>
          <ComputerScreen url={url} error={error} onReload={reload} />
        </div>

        <DialogFooter className="items-center sm:justify-between">
          <p className="text-xs text-muted-foreground">
            {interactive ? (
              <span className="inline-flex items-center gap-1">
                <MousePointer2 className="size-3.5" /> You’re in control of the mouse and keyboard.
              </span>
            ) : (
              "View only — the agent is browsing."
            )}
          </p>
          <div className="flex gap-2">
            {mode === "help" ? (
              <Button onClick={() => act("resume")} disabled={!!busy} className="gap-1.5">
                {busy === "resume" ? <Spinner /> : <Check className="size-4" />} Done, continue
              </Button>
            ) : (
              <>
                <Button variant="outline" onClick={() => setTakenOver((v) => !v)}>
                  {takenOver ? "Give back to agent" : "Take over"}
                </Button>
                <Button variant="destructive" onClick={() => act("stop")} disabled={!!busy} className="gap-1.5">
                  {busy === "stop" ? <Spinner /> : <Square className="size-3.5" />} Stop agent
                </Button>
              </>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- Done dialog ---------- */

function RunDoneDialog({ run, onClose, onView }: { run: RunStatus | null; onClose: () => void; onView: () => void }) {
  return (
    <Dialog open={!!run} onOpenChange={(open) => !open && onClose()}>
      {run && (
        <DialogContent className="sm:max-w-md">
          <DialogHeader className="items-center text-center">
            <span className="mb-1 grid size-11 place-items-center rounded-full bg-primary/15 text-primary">
              {run.leadsFound ? <PartyPopper className="size-5" /> : <Check className="size-5" />}
            </span>
            <DialogTitle className="text-lg">
              {run.leadsFound} lead{run.leadsFound === 1 ? "" : "s"} found
            </DialogTitle>
            <DialogDescription>
              {run.leadsFound
                ? `${run.hotLeads} hot lead${run.hotLeads === 1 ? "" : "s"} · ${run.emailsFound} email${run.emailsFound === 1 ? "" : "s"} found`
                : "No strong buying signals this time. Try again later — new posts appear every day."}
            </DialogDescription>
            {run.mode === "deep" && run.split && run.leadsFound > 0 && (
              <p className="text-xs text-muted-foreground tabular-nums">
                {run.split.web} from web · {run.split.computer} from your accounts
              </p>
            )}
          </DialogHeader>

          {run.notice && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-400/30 bg-amber-400/5 px-3 py-2 text-xs">
              <Info className="mt-0.5 size-3.5 shrink-0 text-amber-300" />
              <p className="flex-1">
                {run.notice}{" "}
                <Link
                  href={run.leadCap !== null && run.leadsFound >= run.leadCap ? "/billing" : "/connect"}
                  onClick={onClose}
                  className="font-medium text-foreground underline underline-offset-2"
                >
                  {run.leadCap !== null && run.leadsFound >= run.leadCap ? "View plans" : "Connect socials"}
                </Link>
              </p>
            </div>
          )}

          {run.topLeads.length > 0 && (
            <ul className="divide-y rounded-lg border">
              {run.topLeads.map((l) => (
                <li key={l.id} className="flex items-center gap-3 px-3 py-2.5">
                  <PlatformIcon platform={l.platform} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{l.personName || l.username || l.company || "Anonymous"}</p>
                    {l.reason && <p className="truncate text-xs text-muted-foreground">{l.reason}</p>}
                  </div>
                  <ScoreBadge score={l.score} />
                </li>
              ))}
            </ul>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
            {run.leadsFound > 0 && <Button onClick={onView}>View leads</Button>}
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  );
}
