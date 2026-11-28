"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Radar, Sparkles } from "lucide-react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Spinner } from "@/components/ui/spinner";
import { PageHeader, PageShell, Section } from "@/components/app/page-placeholder";
import { PlatformIcon, ScoreBadge, platformMeta } from "@/components/app/brand";
import { GenerateLeadsMenu } from "@/components/app/generate-leads-menu";
import { useLeadRun, type RunMode } from "@/components/app/lead-run-provider";
import type { DashboardData } from "@/lib/leads";

const chartConfig = { leads: { label: "Leads", color: "var(--primary)" } } satisfies ChartConfig;

export function LeadDashboard({ business, initial }: { business: { id: string; name: string }; initial: DashboardData }) {
  const { active, starting, startError, startRun, dataVersion } = useLeadRun();
  const [data, setData] = useState(initial);

  // Refetch whenever the run reports new leads or finishes.
  useEffect(() => {
    if (!dataVersion) return;
    const ctrl = new AbortController();
    fetch(`/api/dashboard?businessId=${business.id}`, { cache: "no-store", signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: DashboardData | null) => d && setData(d))
      .catch(() => {});
    return () => ctrl.abort();
  }, [dataVersion, business.id]);

  const hasLeads = data.stats.leadsFound > 0;
  const busy = active || starting;

  return (
    <PageShell>
      <PageHeader title="Dashboard" description={`Overview of what your agent has found for ${business.name}.`}>
        {hasLeads && (
          <GenerateLeadsMenu onStart={startRun} disabled={busy}>
            {busy ? <Spinner /> : <Sparkles />}
            {starting ? "Starting agent…" : active ? "Agent running…" : "Generate more leads"}
          </GenerateLeadsMenu>
        )}
      </PageHeader>

      {startError && hasLeads && <p className="text-sm text-destructive">{startError}</p>}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile label="Leads found" value={hasLeads ? data.stats.leadsFound : null} />
        <StatTile label="Hot leads" value={hasLeads ? data.stats.hotLeads : null} />
        <StatTile label="Emails found" value={hasLeads ? data.stats.emailsFound : null} />
        <StatTile label="Contacted" value={hasLeads ? data.stats.contacted : null} />
      </div>

      {hasLeads ? (
        <>
          <div className="grid gap-4 lg:grid-cols-3">
            <Section title="Leads this week" className="lg:col-span-2">
              <div className="p-4">
                <ChartContainer config={chartConfig} className="aspect-auto h-56 w-full">
                  <BarChart data={data.perDay} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
                    <CartesianGrid vertical={false} strokeDasharray="3 3" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} />
                    <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={28} />
                    <ChartTooltip cursor={{ fillOpacity: 0.4 }} content={<ChartTooltipContent />} />
                    <Bar dataKey="leads" fill="var(--color-leads)" radius={[4, 4, 0, 0]} maxBarSize={36} />
                  </BarChart>
                </ChartContainer>
              </div>
            </Section>

            <Section title="Lead sources">
              <ul className="space-y-4 p-4">
                {data.perPlatform.map((p) => (
                  <li key={p.platform} className="flex items-center gap-3">
                    <PlatformIcon platform={p.platform} />
                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex justify-between gap-2 text-xs">
                        <span className="truncate">{platformMeta[p.platform]?.label ?? p.platform}</span>
                        <span className="text-muted-foreground tabular-nums">
                          {p.count} · {p.percent}%
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
                        <div className="h-full rounded-full bg-primary/80" style={{ width: `${Math.max(2, p.percent)}%` }} />
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </Section>
          </div>

          <section className="rounded-xl border bg-card">
            <div className="flex items-center justify-between border-b px-4 py-3">
              <h2 className="text-sm font-medium">Recent leads</h2>
              <Link href="/leads" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                View all <ArrowRight className="size-3.5" />
              </Link>
            </div>
            <ul className="divide-y divide-border/60">
              {data.recent.map((l) => (
                <li key={l.id}>
                  <Link href="/leads" className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-secondary/40">
                    <PlatformIcon platform={l.platform} />
                    <div className="w-44 min-w-0 shrink-0">
                      <p className="truncate text-sm font-medium">{l.personName || l.username || "Anonymous"}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {[l.role, l.company].filter(Boolean).join(" · ") || platformMeta[l.platform]?.label}
                      </p>
                    </div>
                    <p className="hidden min-w-0 flex-1 truncate text-sm text-muted-foreground sm:block">{l.reason}</p>
                    <span className="ml-auto shrink-0">
                      <ScoreBadge score={l.score} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : (
        <FirstRunCard businessName={business.name} hasRuns={data.hasRuns} busy={busy} starting={starting} error={startError} onStart={startRun} />
      )}
    </PageShell>
  );
}

function StatTile({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={value == null ? "mt-2 text-2xl font-semibold text-muted-foreground" : "mt-2 text-2xl font-semibold tabular-nums"}>
        {value == null ? "—" : value.toLocaleString()}
      </p>
    </div>
  );
}

function FirstRunCard({
  businessName,
  hasRuns,
  busy,
  starting,
  error,
  onStart,
}: {
  businessName: string;
  hasRuns: boolean;
  busy: boolean;
  starting: boolean;
  error: string | null;
  onStart: (mode: RunMode) => void;
}) {
  const hunting = busy && !starting;
  return (
    <div className="grid min-h-[22rem] place-items-center rounded-xl border bg-card p-8">
      <div className="flex max-w-md flex-col items-center text-center">
        {hunting ? (
          <>
            <span className="relative mb-4 grid size-12 place-items-center">
              <span className="absolute inset-0 animate-ping-slow rounded-full bg-primary/30" />
              <Radar className="relative size-6 animate-pulse text-primary" />
            </span>
            <h2 className="text-lg font-semibold">Your agent is hunting for leads…</h2>
            <p className="mt-1 text-sm text-muted-foreground">You can keep using the app. Progress shows in the corner.</p>
          </>
        ) : (
          <>
            <span className="mb-4 grid size-12 place-items-center rounded-full bg-primary/10 text-primary">
              <Radar className="size-6" />
            </span>
            <h2 className="text-lg font-semibold">{hasRuns ? "Run lead generation again" : "Run your first lead generation"}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Your agent will search Reddit, Hacker News, Bluesky and the web for people who need {businessName}.
            </p>
            <GenerateLeadsMenu onStart={onStart} disabled={busy} size="lg" className="mt-5">
              {starting ? <Spinner /> : <Sparkles />}
              {starting ? "Starting agent…" : "Generate leads"}
            </GenerateLeadsMenu>
            {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
            <p className="mt-3 text-xs text-muted-foreground">Powered by Gemini AI</p>
          </>
        )}
      </div>
    </div>
  );
}
