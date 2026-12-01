"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, Sparkles, Zap } from "lucide-react";
import { SaasNavbar, SaasFooter } from "@/components/app/saas-shell";
import { cn } from "@/lib/utils";

const COMPARISON_ROWS = [
  { feature: "Daily Searches", free: "2 / day", pro: "10 / day" },
  { feature: "Leads Per Search", free: "5 leads", pro: "Unlimited (up to 100/run)" },
  { feature: "Quick Web & Social Search", free: "Included", pro: "Included" },
  { feature: "Cloud Computer Deep Search", free: "—", pro: "40 turns/run + Co-Pilot" },
  { feature: "B2B De-Anonymization Trails", free: "Included", pro: "Priority Enrichment" },
  { feature: "Anti-Shadowban 90/10 Drafts", free: "Included", pro: "Included" },
  { feature: "Automated Pipelines & Drip", free: "1 pipeline", pro: "Unlimited + Step 2 Drip" },
  { feature: "Scheduled Recurring Scans", free: "—", pro: "Up to 5 active schedules" },
  { feature: "Slack, Discord & Telegram Alerts", free: "Included", pro: "Included" },
  { feature: "CSV / JSON & CRM Sync", free: "CSV / JSON", pro: "CSV / JSON + Smartlead + HubSpot" },
];

export function PricingView({ signedIn = false }: { signedIn?: boolean }) {
  const [annual, setAnnual] = useState(true);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SaasNavbar signedIn={signedIn} />

      <main className="mx-auto max-w-[1280px] px-4 py-16 sm:px-6 sm:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
            Pricing
          </p>
          <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">
            Simple, transparent pricing.
          </h1>
          <p className="mt-4 text-sm text-muted-foreground sm:text-base">
            Start finding high-intent buyers for free. Upgrade when you&apos;re ready for Cloud Computer deep search and automated drip pipelines.
          </p>

          {/* Monthly / Annual Billing Toggle */}
          <div className="mt-8 inline-flex items-center gap-1 rounded-lg border border-border bg-card p-1 text-xs">
            <button
              type="button"
              onClick={() => setAnnual(false)}
              className={cn(
                "rounded-md px-3.5 py-1.5 font-medium transition-colors",
                !annual ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground"
              )}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setAnnual(true)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 font-medium transition-colors",
                annual ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground"
              )}
            >
              Annual
              <span className="rounded bg-primary/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-primary">
                -20%
              </span>
            </button>
          </div>
        </div>

        {/* 2 Plan Cards */}
        <div className="mx-auto mt-12 grid max-w-4xl gap-6 md:grid-cols-2">
          {/* Free Tier */}
          <div className="flex flex-col justify-between rounded-2xl border border-border bg-card p-7">
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">Starter / Free</h2>
                <span className="rounded-full border border-border px-2.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                  No Card Needed
                </span>
              </div>
              <div className="mt-4 flex items-baseline gap-1">
                <span className="text-4xl font-bold">$0</span>
                <span className="text-xs text-muted-foreground">/ month</span>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Perfect for solo founders testing intent-driven outreach on Reddit & HN.
              </p>

              <ul className="mt-6 space-y-3 border-t border-border/70 pt-6 text-xs text-muted-foreground">
                {[
                  "2 intent searches per day",
                  "Up to 5 qualified leads per search",
                  "90/10 Help-First reply, DM & email drafts",
                  "B2B de-anonymization & public email lookup",
                  "Slack, Discord & Telegram webhook alerts",
                  "CSV & JSON lead exports",
                ].map((item) => (
                  <li key={item} className="flex items-center gap-2.5">
                    <Check className="size-3.5 shrink-0 text-primary" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <Link
              href={signedIn ? "/billing" : "/sign-up"}
              className="mt-8 inline-flex h-10 items-center justify-center rounded-md border border-border bg-background text-xs font-semibold text-foreground transition-colors hover:bg-secondary"
            >
              {signedIn ? "Current Plan" : "Start Free"}
            </Link>
          </div>

          {/* Pro Tier */}
          <div className="relative flex flex-col justify-between rounded-2xl border-2 border-primary bg-card p-7 shadow-xl shadow-primary/10">
            <div className="absolute -top-3 right-6 inline-flex items-center gap-1 rounded-full bg-primary px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary-foreground">
              <Sparkles className="size-3" /> Most Popular
            </div>

            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">Pro Growth</h2>
                <Zap className="size-4 text-primary" />
              </div>
              <div className="mt-4 flex items-baseline gap-1">
                <span className="text-4xl font-bold">{annual ? "$39" : "$49"}</span>
                <span className="text-xs text-muted-foreground">/ month</span>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Full autonomous pipeline with Cloud Computer deep search & Day-3 drip automation.
              </p>

              <ul className="mt-6 space-y-3 border-t border-border/70 pt-6 text-xs text-foreground">
                {[
                  "10 searches per day · Unlimited leads (100/run cap)",
                  "Cloud Computer Deep Search (X, LinkedIn, Instagram)",
                  "1-Click Cloud Computer Social Reply Co-Pilot",
                  "Autonomous Auto-Pilot & Step 2 Drip sequences",
                  "Up to 5 scheduled recurring radar monitors",
                  "1-click sync to Resend, SendGrid, Smartlead & HubSpot",
                ].map((item) => (
                  <li key={item} className="flex items-center gap-2.5">
                    <Check className="size-3.5 shrink-0 text-primary" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <Link
              href={signedIn ? "/billing" : "/sign-up"}
              className="mt-8 inline-flex h-10 items-center justify-center gap-1.5 rounded-md bg-primary text-xs font-bold uppercase tracking-wider text-primary-foreground shadow-sm shadow-primary/20 transition-opacity hover:opacity-90"
            >
              {signedIn ? "Upgrade in Billing" : "Start Pro Trial"}
              <ArrowUpRight className="size-3.5" />
            </Link>
          </div>
        </div>

        {/* Comparison Table */}
        <div className="mx-auto mt-20 max-w-4xl">
          <h3 className="text-xl font-bold tracking-tight">Plan Comparison</h3>
          <div className="mt-5 overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full min-w-[520px] text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/40">
                  <th className="px-4 py-3 font-semibold text-foreground">Capability</th>
                  <th className="px-4 py-3 font-semibold text-muted-foreground">Free</th>
                  <th className="px-4 py-3 font-semibold text-primary">Pro</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.feature}>
                    <td className="px-4 py-3 font-medium text-foreground">{row.feature}</td>
                    <td className="px-4 py-3 text-muted-foreground">{row.free}</td>
                    <td className="px-4 py-3 font-medium text-foreground">{row.pro}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      <SaasFooter />
    </div>
  );
}
