"use client";

import Link from "next/link";
import { ChevronDown, Globe, MonitorSmartphone, Sparkles } from "lucide-react";
import { useLeadRun, type RunMode } from "@/components/app/lead-run-provider";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export function LeadsPageGenerate() {
  const { active, starting, startError, startRun } = useLeadRun();
  const busy = active || starting;
  return (
    <div className="space-y-2">
      <GenerateLeadsMenu onStart={startRun} disabled={busy}>
        {busy ? <Spinner /> : <Sparkles />}
        {starting ? "Starting agent…" : active ? "Agent running…" : "Generate leads"}
      </GenerateLeadsMenu>
      {startError && <p role="alert" className="text-sm text-destructive">{startError}</p>}
    </div>
  );
}

/** "Generate leads" button with a Quick / Deep choice. */
export function GenerateLeadsMenu({
  onStart,
  disabled,
  size,
  className,
  children,
}: {
  onStart: (mode: RunMode) => void;
  disabled: boolean;
  size?: "lg";
  className?: string;
  children: React.ReactNode;
}) {
  const { usage, resetCountdown } = useLeadRun();
  if (usage?.runsRemaining === 0) {
    const reset = resetCountdown ? `Resets in ${resetCountdown}` : "Resets at midnight UTC";
    return (
      <div className={cn("flex flex-col items-start gap-1.5", className)}>
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger render={<span tabIndex={0} aria-label={reset} />}>
              <Button size={size} disabled className="pointer-events-none gap-2">{children}</Button>
            </TooltipTrigger>
            <TooltipContent>{reset}</TooltipContent>
          </Tooltip>
        </TooltipProvider>
        <p className="text-xs text-muted-foreground">
          {reset}
          {usage.plan === "free" && <> · <Link href="/billing" className="text-primary underline underline-offset-2">Upgrade</Link></>}
        </p>
      </div>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button size={size} disabled={disabled} className={cn("gap-2", className)} />}>
        {children}
        <ChevronDown className="size-4 opacity-70" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-1.5">
        <DropdownMenuItem onClick={() => onStart("quick")} className="items-start gap-3 p-2.5">
          <Globe className="mt-0.5 size-4 text-muted-foreground" />
          <span className="min-w-0">
            <span className="block font-medium">Quick search</span>
            <span className="block text-xs text-muted-foreground">Public web (Reddit, Hacker News, Bluesky, web)</span>
          </span>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onStart("deep")} className="items-start gap-3 p-2.5">
          <MonitorSmartphone className="mt-0.5 size-4 text-primary" />
          <span className="min-w-0">
            <span className="block font-medium">Deep search</span>
            <span className="block text-xs text-muted-foreground">Web + cloud computer · uses your connected accounts (~5 min)</span>
          </span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
