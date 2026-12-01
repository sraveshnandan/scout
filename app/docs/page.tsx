import Link from "next/link";
import { ArrowRight, BookOpen, GitBranch, Monitor, ShieldCheck, Webhook, Zap } from "lucide-react";
import { SaasNavbar, SaasFooter } from "@/components/app/saas-shell";
import { getCurrentUser } from "@/lib/auth";

export default async function DocsPage() {
  const user = await getCurrentUser();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SaasNavbar signedIn={Boolean(user)} />

      <main className="mx-auto max-w-[1280px] px-4 py-16 sm:px-6 sm:py-20">
        <div className="grid gap-12 lg:grid-cols-[240px_1fr]">
          {/* Docs Sidebar */}
          <aside className="space-y-2 lg:sticky lg:top-24 lg:self-start">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-primary">
              Documentation
            </p>
            <nav className="space-y-1 text-xs">
              <a href="#quickstart" className="block rounded-md px-3 py-2 font-medium text-foreground bg-secondary/70">
                Quickstart Guide
              </a>
              <a href="#modes" className="block rounded-md px-3 py-2 text-muted-foreground hover:bg-secondary/40 hover:text-foreground">
                Quick vs Deep Search
              </a>
              <a href="#90-10" className="block rounded-md px-3 py-2 text-muted-foreground hover:bg-secondary/40 hover:text-foreground">
                90/10 Anti-Shadowban Formula
              </a>
              <a href="#pipelines" className="block rounded-md px-3 py-2 text-muted-foreground hover:bg-secondary/40 hover:text-foreground">
                Pipelines & Step 2 Drip
              </a>
              <a href="#webhooks" className="block rounded-md px-3 py-2 text-muted-foreground hover:bg-secondary/40 hover:text-foreground">
                Inbound Reply Webhooks
              </a>
            </nav>
          </aside>

          {/* Docs Content */}
          <div className="max-w-3xl space-y-14">
            <div className="border-b border-border pb-8">
              <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-[11px] font-mono text-primary">
                <BookOpen className="size-3.5" /> RadarOps v2.0 Docs
              </div>
              <h1 className="mt-4 text-4xl font-bold tracking-tight">RadarOps Platform Documentation</h1>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                Learn how to configure your Ideal Customer Profile (ICP), launch Quick or Cloud Computer Deep Searches, automate 90/10 outreach pipelines, and track inbound replies.
              </p>
            </div>

            <section id="quickstart" className="space-y-4">
              <h2 className="flex items-center gap-2 text-2xl font-bold">
                <Zap className="size-5 text-primary" /> 1. Quickstart
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Sign up and enter your product&apos;s website URL. RadarOps&apos;s Business Profiler crawls up to 6 pages (home, pricing, features, about, blog) to extract your target buyer roles, pain points, conversational keywords, and competitors.
              </p>
              <div className="rounded-xl border border-border bg-card p-4 font-mono text-xs space-y-1.5">
                <p className="text-primary">1. Add Business URL → xecurecode.in</p>
                <p className="text-muted-foreground">2. Click &quot;Generate leads&quot; → Quick Search (public web) or Deep Search (Cloud Computer)</p>
                <p className="text-muted-foreground">3. Review qualified leads (Score ≥ 80) with De-anonymization trails & 90/10 drafts</p>
              </div>
            </section>

            <section id="modes" className="space-y-4">
              <h2 className="flex items-center gap-2 text-2xl font-bold">
                <Monitor className="size-5 text-primary" /> 2. Quick Search vs. Cloud Computer Deep Search
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-border bg-card p-5 space-y-2">
                  <h3 className="text-sm font-semibold">Quick Search</h3>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Queries public Reddit JSON, Hacker News Algolia API, Bluesky XRPC, GitHub issues, and web search in ~90 seconds. Zero login required.
                  </p>
                </div>
                <div className="rounded-xl border border-border bg-card p-5 space-y-2">
                  <h3 className="text-sm font-semibold">Deep Search (Cloud Computer)</h3>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Launches an isolated CloudHike Linux + Chrome desktop to explore logged-in X, LinkedIn, and Instagram threads under a strict read-only click allowlist, with Human-in-the-Loop CAPTCHA pause.
                  </p>
                </div>
              </div>
            </section>

            <section id="90-10" className="space-y-4">
              <h2 className="flex items-center gap-2 text-2xl font-bold">
                <ShieldCheck className="size-5 text-primary" /> 3. The 90/10 Anti-Shadowban Formula
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Before drafting any Reddit reply, RadarOps inspects <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-xs">/r/&#123;subreddit&#125;/about.json</code> to detect link bans, self-promotion bans, and minimum karma rules.
              </p>
              <ul className="list-disc space-y-2 pl-5 text-sm text-muted-foreground">
                <li><strong>90% Value:</strong> Concrete, actionable technical advice answering the poster&apos;s exact problem.</li>
                <li><strong>10% Disclosure:</strong> Soft, transparent mention—automatically omitted if the community bans self-promotion.</li>
                <li><strong>Zero Auto-Posting:</strong> RadarOps never posts on your behalf. Use 1-click Copy or Cloud Computer Co-Pilot.</li>
              </ul>
            </section>

            <section id="pipelines" className="space-y-4">
              <h2 className="flex items-center gap-2 text-2xl font-bold">
                <GitBranch className="size-5 text-primary" /> 4. Automated Pipelines & Step 2 Drip
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Configure pipelines on <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-xs">/pipelines</code> with a minimum score threshold (e.g., 80). Choose <strong>Human-in-the-Loop</strong> for 1-click review or <strong>Autonomous Auto-Pilot</strong> to dispatch verified company emails via Resend or SendGrid. Enable <strong>Step 2 Drip</strong> to send a polite follow-up after 1–14 days—automatically aborted if the lead replies.
              </p>
            </section>

            <section id="webhooks" className="space-y-4">
              <h2 className="flex items-center gap-2 text-2xl font-bold">
                <Webhook className="size-5 text-primary" /> 5. Inbound Reply Webhooks
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Point your Resend or SendGrid Inbound Parse webhook to:
              </p>
              <div className="rounded-xl border border-border bg-card p-4 font-mono text-xs text-primary">
                POST /api/webhooks/outreach/reply
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                RadarOps correlates the sender email or <code className="rounded bg-secondary px-1 py-0.5">remoteMessageId</code>, updates the lead status to <strong>Replied</strong>, logs the timestamp in the Outreach Audit Trail, cancels any pending drip, and dispatches urgent Telegram/Slack alerts.
              </p>
            </section>

            <div className="rounded-2xl border border-primary/30 bg-primary/5 p-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold">Ready to launch your first radar?</h3>
                <p className="text-xs text-muted-foreground">Start with 2 free searches per day—no credit card required.</p>
              </div>
              <Link
                href={user ? "/dashboard" : "/sign-up"}
                className="inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-xs font-bold uppercase tracking-wider text-primary-foreground"
              >
                {user ? "Open Dashboard" : "Get Started"} <ArrowRight className="size-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </main>

      <SaasFooter />
    </div>
  );
}
