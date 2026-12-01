"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  FileCode2,
  FolderOpen,
  GitBranch,
  Globe,
  Loader2,
  Lock,
  Mail,
  Monitor,
  Plus,
  Radar,
  Send,
  ShieldCheck,
  Sparkles,
  Terminal,
} from "lucide-react";
import { SaasNavbar, SaasFooter } from "@/components/app/saas-shell";
import {
  ResendLogo,
  SendGridLogo,
  SmartleadLogo,
  InstantlyLogo,
  HubSpotLogo,
} from "@/components/app/company-logos";
import { askFaqQuestionAction } from "@/app/actions/faq";
import { cn } from "@/lib/utils";

/* -------------------------------------------------------------------------- */
/*                               DATA & FIXTURES                              */
/* -------------------------------------------------------------------------- */

const HERO_TABS = [
  {
    id: "x",
    label: "X / Twitter",
    badge: "96/100",
    command: "radarops scan --source x --intent '>=80' --deanon",
    lines: [
      { text: "Scanning X / Twitter stream for buying signals...", tone: "muted" },
      { text: "✓ Matched @marcus_scale: \"Cold email open rates dropped to 14%...\"", tone: "primary" },
      { text: "✓ De-anonymized: Marcus Vance · CEO @ ApexMedia.agency", tone: "emerald" },
      { text: "✓ Verified email: marcus@apexmedia.agency (98% confidence)", tone: "emerald" },
      { text: "✓ Generated 90/10 Help-First draft & queued pipeline", tone: "muted" },
    ],
    leadName: "Marcus Vance",
    leadRole: "CEO & Founder · ApexMedia.agency",
    leadEmail: "marcus@apexmedia.agency",
    intentScore: 96,
    fitScore: 94,
    draftSubject: "Replacing cold blast lists with intent radar",
    draftBody:
      "Marcus — saw your post on deliverability dropping across 3 domains. Switching to high-intent social triggers (people actively asking for a solution) raised our reply rate from 1.4% to 18% without increasing volume.",
    toastTitle: "Pipeline Dispatched",
    toastDesc: "Sent Slack alert + queued Resend email",
  },
  {
    id: "reddit",
    label: "Reddit",
    badge: "92/100",
    command: "radarops scan --source reddit --sub r/SaaS,r/devops --anti-ban",
    lines: [
      { text: "Auditing r/SaaS sidebar rules (bansLinks: true)...", tone: "muted" },
      { text: "✓ Matched u/alex_dev: \"Need an AI SRE agent to cut on-call noise\"", tone: "primary" },
      { text: "✓ Signal-stacked GitHub bio → Alex Mercer (CTO @ FinScale)", tone: "emerald" },
      { text: "✓ Verified email: alex@finscale.io via /team page", tone: "emerald" },
      { text: "✓ Anti-Shadowban Guard: zero URLs in replyComment", tone: "muted" },
    ],
    leadName: "Alex Mercer",
    leadRole: "CTO · FinScale.io",
    leadEmail: "alex@finscale.io",
    intentScore: 92,
    fitScore: 91,
    draftSubject: "Cutting Kubernetes alert noise before paging",
    draftBody:
      "We hit the same wall with PagerDuty alert fatigue. Grouping by root-cause deployment SHA instead of pod restarts cut our pages by 70% overnight. Happy to share the runbook logic if helpful.",
    toastTitle: "Anti-Ban Verified",
    toastDesc: "Text-only 90/10 draft ready for 1-click post",
  },
  {
    id: "linkedin",
    label: "LinkedIn",
    badge: "89/100",
    command: "radarops computer --target linkedin --comments competitor-posts",
    lines: [
      { text: "Booting Cloud Computer Chrome session (read-only allowlist)...", tone: "muted" },
      { text: "✓ Navigating competitor post comments for migration pain...", tone: "primary" },
      { text: "✓ Matched Sarah Chen: \"Looking for a lighter alternative to Datadog\"", tone: "emerald" },
      { text: "✓ Copied 90/10 reply draft to Cloud Co-Pilot clipboard", tone: "emerald" },
      { text: "✓ Budget guard: target lead cap reached, session paused", tone: "muted" },
    ],
    leadName: "Sarah Chen",
    leadRole: "VP Engineering · ScaleCloud",
    leadEmail: "sarah@scalecloud.dev",
    intentScore: 89,
    fitScore: 90,
    draftSubject: "Lighter observability without the per-host tax",
    draftBody:
      "Sarah — saw your comment on Datadog pricing spikes. If you're evaluating leaner alternatives with automated root-cause triage, happy to share how teams keep MTTR low at 1/5th the bill.",
    toastTitle: "Co-Pilot Ready",
    toastDesc: "Thread opened in Cloud Computer desktop",
  },
  {
    id: "pipeline",
    label: "Pipeline",
    badge: "STEP 2",
    command: "radarops pipeline run --mode autopilot --drip 3d",
    lines: [
      { text: "Evaluating 14 qualified leads against 'VIP Inbound' (minScore: 80)...", tone: "muted" },
      { text: "✓ Dispatched Step 1 email via Resend (livingdevops@gmail.com)", tone: "emerald" },
      { text: "✓ Triggered Telegram + Slack instant cards (< 4s)", tone: "primary" },
      { text: "✓ Drip Guard: Skipped 2 leads who already replied 🔥", tone: "emerald" },
      { text: "✓ Funnel updated: 38% reply rate across active sequence", tone: "muted" },
    ],
    leadName: "Akhilesh Mishra",
    leadRole: "DevOps Engineer · LivingDevOps",
    leadEmail: "livingdevops@gmail.com",
    intentScore: 92,
    fitScore: 95,
    draftSubject: "AI agents for K8s incident response",
    draftBody:
      "Hi Akhilesh, saw your post on designing an AI agent to filter non-actionable alerts and reduce MTTR. Checking in to see if comparing notes on human-in-the-loop recovery paths would be helpful.",
    toastTitle: "Inbound Reply Detected",
    toastDesc: "Status updated to Replied 🔥 · Alert sent",
  },
];

const HERO_STRIP = [
  { id: "x", num: "01", title: "Radar & Discovery", desc: "Scan Reddit, X, HN & GitHub for live buying intent" },
  { id: "reddit", num: "02", title: "Anti-Shadowban Guard", desc: "Enforce subreddit rules with 90/10 help-first copy" },
  { id: "linkedin", num: "03", title: "Cloud Computer Co-Pilot", desc: "Browse walled gardens safely with 1-click paste" },
  { id: "pipeline", num: "04", title: "Pipelines & Drip", desc: "Auto-pilot outreach, audit logs & reply webhooks" },
];

const TRUSTED_COMPANIES = [
  "Vercel", "Linear", "Supabase", "Resend", "Cloudflare", "PostHog",
  "Intercom", "Raycast", "Stripe", "HubSpot", "Retool", "Loom",
];

const CHANNEL_SOURCES = [
  { id: "reddit", name: "Reddit Radar", tag: "Public JSON + Rules", status: "Streaming r/SaaS, r/devops" },
  { id: "x", name: "X / Twitter", tag: "Cloud Computer", status: "Tracking competitor churn" },
  { id: "linkedin", name: "LinkedIn", tag: "Cloud Computer", status: "Scanning post comments" },
  { id: "hn", name: "Hacker News", tag: "Algolia API", status: "Monitoring Ask HN & Show HN" },
  { id: "github", name: "GitHub Issues", tag: "Public Graph", status: "Detecting tooling pain" },
  { id: "telegram", name: "Telegram Bot", tag: "Instant Alert", status: "Score ≥ 80 push active" },
  { id: "slack", name: "Slack Webhooks", tag: "Block Kit", status: "Connected to #growth-leads" },
  { id: "resend", name: "Resend Email", tag: "Verified Domain", status: "Step 1 & Day 3 Drip" },
  { id: "smartlead", name: "Smartlead.ai", tag: "1-Click Sync", status: "Sequencer ready" },
  { id: "hubspot", name: "HubSpot CRM", tag: "Contacts + Deals", status: "De-anonymized sync" },
];

const PARALLEL_LEADS = [
  {
    id: "l1",
    group: "IN PROGRESS",
    title: "Kubernetes incident noise",
    handle: "@livingdevops",
    score: 92,
    logs: [
      { action: "Read", detail: "x.com/livingdevops/status/189204" },
      { action: "Enrich", detail: "github.com/akhilesh-mishra → livingdevops@gmail.com" },
      { action: "Score", detail: "Intent 90 · Fit 95 → 92/100 (Hot Lead)" },
      { action: "Added", detail: "90/10 reply, DM, and cold email draft" },
    ],
  },
  {
    id: "l2",
    group: "IN PROGRESS",
    title: "PagerDuty alternative search",
    handle: "r/devops · u/ops_lead",
    score: 87,
    logs: [
      { action: "Audit", detail: "r/devops/about.json → bansPromotion: true" },
      { action: "Qualify", detail: "Explicit migration pain, budget owner" },
      { action: "Guard", detail: "Removed URLs, generated 100% helpful reply" },
      { action: "Added", detail: "Community Safety Tip badge attached" },
    ],
  },
  {
    id: "l3",
    group: "READY FOR REVIEW",
    title: "AI log analysis for SREs",
    handle: "@mmisbbahh",
    score: 85,
    logs: [
      { action: "De-anon", detail: "Misbah Khursheed · Boston Square VC" },
      { action: "Score", detail: "Intent 85 · Fit 85 → 85/100 (Hot Lead)" },
      { action: "Alert", detail: "Dispatched Slack & Telegram cards in 3.2s" },
      { action: "Added", detail: "Ready in Cloud Computer Co-Pilot" },
    ],
  },
  {
    id: "l4",
    group: "READY FOR REVIEW",
    title: "Affordable Datadog replacement",
    handle: "@zealcodes",
    score: 83,
    logs: [
      { action: "Enrich", detail: "Charles Archibong · charlesarchibong.com" },
      { action: "Pipeline", detail: "Matched 'VIP Inbound' (Auto-Pilot)" },
      { action: "Outreach", detail: "Step 1 email queued · Day 3 drip armed" },
      { action: "Added", detail: "Audit trail initialized" },
    ],
  },
];

const AUTOMATION_JOBS = [
  {
    name: "daily-reddit-scan",
    schedule: "daily 9:00",
    lastRun: "running",
    output: [
      "DAILY-REDDIT-SCAN",
      "→ Scanning 14 subreddits for high-intent keywords...",
      "→ Qualified 8 warm buyers (Score ≥ 80)",
      "→ Drafted 8 anti-shadowban 90/10 replies",
    ],
  },
  {
    name: "competitor-churn",
    schedule: "mon 11:00",
    lastRun: "1d ago",
    output: [
      "COMPETITOR-CHURN",
      "→ Checking X & LinkedIn comments on Datadog / PagerDuty...",
      "→ Found 5 buyers actively evaluating alternatives",
      "→ Dispatched Slack Block Kit alerts to #sales",
    ],
  },
  {
    name: "drip-followups",
    schedule: "hourly",
    lastRun: "4m ago",
    output: [
      "DRIP-FOLLOWUPS",
      "→ Checked 24 contacted leads past 3-day threshold",
      "→ Anti-Spam Guard: skipped 6 leads who already replied 🔥",
      "→ Dispatched 4 gentle Step 2 bumps via Resend",
    ],
  },
  {
    name: "hn-launch-watch",
    schedule: "daily 14:00",
    lastRun: "2h ago",
    output: [
      "HN-LAUNCH-WATCH",
      "→ Queried Algolia HN API for Ask HN threads",
      "→ De-anonymized 3 technical founders via GitHub bios",
      "→ Synced verified contacts to HubSpot CRM",
    ],
  },
];

const SYNC_TARGETS = [
  { id: "resend", name: "Resend Email", desc: "Verified domain cold email", icon: ResendLogo },
  { id: "sendgrid", name: "Twilio SendGrid", desc: "High-volume relay", icon: SendGridLogo },
  { id: "smartlead", name: "Smartlead.ai", desc: "Push to active campaign", icon: SmartleadLogo },
  { id: "instantly", name: "Instantly.ai", desc: "Sync with verified email", icon: InstantlyLogo },
  { id: "hubspot", name: "HubSpot CRM", desc: "Create contact & deal", icon: HubSpotLogo },
];

const TESTIMONIALS = [
  {
    name: "Abhi Aiyar",
    role: "Co-founder & CTO at Mastra",
    handle: "@abhi_aiyar",
    quote: "Replaced 4 hours of daily Reddit & HN manual scrolling. Every morning we wake up to 80+ scored buyers with 90/10 drafts ready to review.",
  },
  {
    name: "Eric Clemmons",
    role: "Principal Engineer at Cloudflare",
    handle: "@ericclemmons",
    quote: "The B2B de-anonymization trail is uncanny. Turning a random Reddit username into a verified CTO email with exact thread context changed our outbound.",
  },
  {
    name: "Ivan Petrov",
    role: "Founder at Paraflow",
    handle: "@ivan_builds",
    quote: "Tested 6 social listening tools. They all drown you in noise or get your account shadowbanned. RadarOps's 90/10 rule + Slack alerts actually convert.",
  },
  {
    name: "Chris Laupama",
    role: "Head of Growth at Wellflow",
    handle: "@chrislaupama",
    quote: "Speed-to-lead dropped from 18 hours to 45 seconds. When someone complains about a competitor on X, our Telegram pings before anyone else replies.",
  },
  {
    name: "Chase McDougall",
    role: "Founding Engineer at Decoda",
    handle: "@chasemcd",
    quote: "Cloud Computer Co-Pilot is genius. It navigates LinkedIn comments safely without risky browser extensions, and copies the draft right to my clipboard.",
  },
  {
    name: "Vlad Arbatov",
    role: "Founding Engineer at Loyal",
    handle: "@vladarbatov",
    quote: "Step 2 drip follow-ups with automatic reply cancellation doubled our booked demos—without ever double-emailing someone who already wrote back.",
  },
];

const FAQ_ITEMS = [
  {
    q: "How is RadarOps different from Apollo or cold email databases?",
    a: "Static databases give you cold contacts who aren't looking to buy. RadarOps monitors live public discussions across Reddit, X, LinkedIn, Hacker News, and GitHub to catch buyers at the exact moment they express pain or ask for recommendations.",
  },
  {
    q: "Will RadarOps get my social media or email accounts banned?",
    a: "Never. RadarOps is strictly read-only on social platforms—it never auto-posts, auto-comments, auto-likes, or auto-DMs. Every reply follows our 90/10 Help-First architecture and checks subreddit rules for link or promo bans before you copy or paste.",
  },
  {
    q: "How does B2B de-anonymization find verified emails?",
    a: "RadarOps inspects public profile bios, linked GitHub accounts, personal websites, and official company /team or /contact pages (plus optional Hunter.io verification). It never guesses or fabricates email addresses.",
  },
  {
    q: "How do Automated Pipelines and Step 2 Drip sequences work?",
    a: "Set a score threshold (e.g. ≥ 80) and choose Human-in-the-Loop (1-click approval) or Autonomous Auto-Pilot via your connected Resend/SendGrid inbox. If Step 2 Drip is enabled, RadarOps sends a polite follow-up after N days—and permanently cancels it if the lead replies.",
  },
  {
    q: "What happens when a lead replies to my cold email?",
    a: "Our inbound reply webhook matches the sender, updates the lead status to Replied 🔥 in your Leads table and Audit Trail, cancels any pending drip follow-ups, and pings your Slack, Discord, or Telegram immediately.",
  },
  {
    q: "Is RadarOps free to start?",
    a: "Yes! Our Free plan includes 2 searches per day (up to 5 qualified leads per search) with full access to 90/10 drafts and CSV/JSON exports—no credit card required.",
  },
];

const COMMAND_SNIPPETS = {
  "quick-scan": {
    label: "quick-scan",
    cmd: "npx radarops scan --sources reddit,hn,github --min-score 80",
  },
  "deep-search": {
    label: "deep-search",
    cmd: "npx radarops deep --computer chrome --targets x,linkedin --cap 25",
  },
  "drip-api": {
    label: "drip-api",
    cmd: "curl -X POST https://app.radarops.ai/api/webhooks/outreach/reply -d '{\"from\":\"cto@acme.io\"}'",
  },
};

/* -------------------------------------------------------------------------- */
/*                                MAIN COMPONENT                              */
/* -------------------------------------------------------------------------- */

export function LandingPage({ signedIn = false }: { signedIn?: boolean }) {
  // Hero workspace interactive state
  const [activeHeroTab, setActiveHeroTab] = useState(0);
  const [inspectorTab, setInspectorTab] = useState<"lead" | "draft" | "audit">("lead");

  // Feature interactive states
  const [selectedSource, setSelectedSource] = useState(CHANNEL_SOURCES[0]);
  const [selectedParallelLead, setSelectedParallelLead] = useState(PARALLEL_LEADS[0]);
  const [selectedAutomation, setSelectedAutomation] = useState(AUTOMATION_JOBS[0]);
  const [diffMode, setDiffMode] = useState<"side" | "inline">("side");
  const [selectedSync, setSelectedSync] = useState(SYNC_TARGETS[0]);
  const [syncMenuOpen, setSyncMenuOpen] = useState(true);

  // FAQ + Live Gemini AI FAQ state
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [showAiFaq, setShowAiFaq] = useState(false);
  const [faqQuery, setFaqQuery] = useState("");
  const [faqAnswer, setFaqAnswer] = useState<{ answer: string; topic: string } | null>(null);
  const [faqError, setFaqError] = useState<string | null>(null);
  const [faqPending, startFaqTransition] = useTransition();

  // Bottom CLI snippet state
  const [snippetTab, setSnippetTab] = useState<keyof typeof COMMAND_SNIPPETS>("quick-scan");
  const [copiedCmd, setCopiedCmd] = useState(false);

  // Subtle auto-cycle for hero tabs unless user interacts
  const [userInteractedHero, setUserInteractedHero] = useState(false);
  useEffect(() => {
    if (userInteractedHero) return;
    const timer = setInterval(() => {
      setActiveHeroTab((prev) => (prev + 1) % HERO_TABS.length);
    }, 5500);
    return () => clearInterval(timer);
  }, [userInteractedHero]);

  const currentHero = HERO_TABS[activeHeroTab];

  const handleAskFaq = (customQ?: string) => {
    const q = (customQ ?? faqQuery).trim();
    if (!q) return;
    setFaqError(null);
    setFaqAnswer(null);
    startFaqTransition(async () => {
      const res = await askFaqQuestionAction(q);
      if (res.success && res.answer) {
        setFaqAnswer({ answer: res.answer, topic: res.topic || "RadarOps AI" });
      } else {
        setFaqError(res.error || "Unable to answer right now. Please try again.");
      }
    });
  };

  const copyCommand = () => {
    navigator.clipboard?.writeText(COMMAND_SNIPPETS[snippetTab].cmd).then(() => {
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 1600);
    });
  };

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-primary selection:text-primary-foreground">
      <SaasNavbar signedIn={signedIn} />

      <main>
        {/* ================================================================ */}
        {/* 1. HERO + INTERACTIVE WORKSPACE WINDOW                           */}
        {/* ================================================================ */}
        <section id="simulation" className="relative overflow-hidden border-b border-border/60 pt-14 pb-20 sm:pt-20 sm:pb-24">
          {/* Subtle ambient radial glow matching dashboard primary */}
          <div
            aria-hidden
            className="pointer-events-none absolute left-1/2 top-0 -z-10 h-[520px] w-[960px] -translate-x-1/2 rounded-full bg-primary/10 blur-[130px] opacity-60 dark:opacity-40"
          />

          <div className="mx-auto max-w-[1280px] px-4 sm:px-6">
            {/* Announcement Pill */}
            <div className="flex justify-center">
              <Link
                href="/changelog"
                className="group inline-flex items-center gap-2 rounded-full border border-border bg-card/80 px-3.5 py-1.5 text-xs font-medium text-muted-foreground backdrop-blur transition-colors hover:border-primary/50 hover:text-foreground"
              >
                <span className="size-1.5 rounded-full bg-primary animate-pulse" />
                <span>v2.0: Automated Drip Pipelines & Cloud Co-Pilot</span>
                <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </div>

            {/* Hero Headline */}
            <div className="mx-auto mt-7 max-w-3xl text-center">
              <h1 className="text-4xl font-bold tracking-tight text-foreground sm:text-6xl lg:text-[64px] lg:leading-[1.06]">
                Find Any Buyer.
                <br />
                Outreach With Context.
              </h1>
              <p className="mx-auto mt-5 max-w-xl text-base text-muted-foreground sm:text-lg">
                One autonomous workspace for Reddit, X, LinkedIn, and verified B2B intent discovery.
              </p>

              {/* Hero CTAs */}
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <Link
                  href={signedIn ? "/dashboard" : "/sign-up"}
                  className="inline-flex h-11 items-center gap-2 rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/20 transition-all hover:opacity-90"
                >
                  {signedIn ? "Open Dashboard" : "Start Finding Leads Free"}
                  <ArrowUpRight className="size-4" />
                </Link>
                <Link
                  href="/docs"
                  className="inline-flex h-11 items-center gap-2 rounded-md border border-border bg-card px-5 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
                >
                  <Terminal className="size-4 text-muted-foreground" />
                  Read the Docs
                </Link>
              </div>
            </div>

            {/* Interactive Superset-style App Window Mockup */}
            <div className="relative mx-auto mt-14 max-w-5xl">
              <div className="overflow-hidden rounded-xl border border-border bg-card shadow-2xl shadow-black/25 dark:shadow-black/60">
                {/* Window Titlebar */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/40 px-4 py-2.5">
                  <div className="flex items-center gap-4">
                    <div className="flex items-center gap-1.5">
                      <span className="size-2.5 rounded-full bg-red-500/80" />
                      <span className="size-2.5 rounded-full bg-amber-500/80" />
                      <span className="size-2.5 rounded-full bg-emerald-500/80" />
                    </div>
                    <div className="flex items-center gap-1 overflow-x-auto">
                      {HERO_TABS.map((tab, idx) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => {
                            setUserInteractedHero(true);
                            setActiveHeroTab(idx);
                          }}
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap",
                            activeHeroTab === idx
                              ? "bg-background text-foreground shadow-xs border border-border/80"
                              : "text-muted-foreground hover:text-foreground"
                          )}
                        >
                          <span className={cn("size-1.5 rounded-full", activeHeroTab === idx ? "bg-primary" : "bg-muted-foreground/40")} />
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="hidden items-center gap-2 text-[11px] font-mono text-muted-foreground sm:flex">
                    <span className="rounded bg-primary/15 px-1.5 py-0.5 font-semibold text-primary">
                      {currentHero.badge}
                    </span>
                    <span>gemini-3.8-flash</span>
                  </div>
                </div>

                {/* Window Body (3-Pane App Layout) */}
                <div className="grid min-h-[380px] lg:grid-cols-[200px_1fr_300px]">
                  {/* Left Sidebar */}
                  <div className="hidden border-r border-border/70 bg-muted/20 p-3 text-xs lg:block">
                    <p className="px-2 pb-2 text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                      Workspaces
                    </p>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between rounded-md bg-secondary/80 px-2.5 py-1.5 font-medium text-foreground">
                        <span className="flex items-center gap-2">
                          <Radar className="size-3.5 text-primary" /> Xecurecode
                        </span>
                        <span className="size-1.5 rounded-full bg-primary" />
                      </div>
                      <div className="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-muted-foreground hover:bg-secondary/40">
                        <GitBranch className="size-3.5" /> Automations
                      </div>
                      <div className="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-muted-foreground hover:bg-secondary/40">
                        <Plus className="size-3.5" /> New Campaign
                      </div>
                    </div>

                    <p className="mt-6 px-2 pb-2 text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                      Active Signals
                    </p>
                    <div className="space-y-1.5 px-2 text-[11px] text-muted-foreground">
                      <div className="flex items-center justify-between">
                        <span>r/SaaS</span>
                        <span className="font-mono text-primary">14</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>X / Twitter</span>
                        <span className="font-mono text-primary">23</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>LinkedIn</span>
                        <span className="font-mono text-primary">9</span>
                      </div>
                    </div>
                  </div>

                  {/* Center Terminal Stream */}
                  <div className="relative flex flex-col justify-between bg-background/60 p-4 sm:p-5 font-mono text-xs">
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 border-b border-border/60 pb-2.5 text-muted-foreground">
                        <span className="text-primary font-bold">$</span>
                        <span className="text-foreground">{currentHero.command}</span>
                      </div>

                      <div className="space-y-2.5 pt-1">
                        {currentHero.lines.map((line, i) => (
                          <div
                            key={`${currentHero.id}-${i}`}
                            className={cn(
                              "flex items-start gap-2 leading-relaxed transition-all",
                              line.tone === "primary"
                                ? "text-primary font-medium"
                                : line.tone === "emerald"
                                  ? "text-emerald-500 dark:text-emerald-400"
                                  : "text-muted-foreground"
                            )}
                          >
                            <span className="select-none opacity-60">[{String(i + 1).padStart(2, "0")}]</span>
                            <span>{line.text}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Floating Action Toast inside Window (Superset signature detail) */}
                    <div className="mt-6 flex items-center justify-between rounded-lg border border-border bg-card/95 px-3.5 py-2.5 shadow-lg backdrop-blur">
                      <div className="flex items-center gap-2.5">
                        <div className="grid size-6 place-items-center rounded-md bg-primary/15 text-primary">
                          <CheckCircle2 className="size-3.5" />
                        </div>
                        <div>
                          <p className="font-sans text-xs font-semibold text-foreground">{currentHero.toastTitle}</p>
                          <p className="font-sans text-[11px] text-muted-foreground">{currentHero.toastDesc}</p>
                        </div>
                      </div>
                      <span className="rounded bg-secondary px-2 py-0.5 text-[10px] font-medium text-foreground">
                        &lt; 4s
                      </span>
                    </div>
                  </div>

                  {/* Right Inspector Pane */}
                  <div className="border-t border-border/70 bg-muted/15 p-4 lg:border-l lg:border-t-0">
                    <div className="flex items-center gap-1 rounded-md border border-border bg-background p-0.5 text-[11px]">
                      {(["lead", "draft", "audit"] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setInspectorTab(t)}
                          className={cn(
                            "flex-1 rounded px-2 py-1 font-medium capitalize transition-colors",
                            inspectorTab === t ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {t === "draft" ? "90/10 Draft" : t}
                        </button>
                      ))}
                    </div>

                    {inspectorTab === "lead" && (
                      <div className="mt-4 space-y-3 text-xs">
                        <div>
                          <p className="font-semibold text-foreground">{currentHero.leadName}</p>
                          <p className="text-[11px] text-muted-foreground">{currentHero.leadRole}</p>
                        </div>
                        <div className="rounded-md border border-border bg-background p-2.5 font-mono text-[11px] text-foreground">
                          {currentHero.leadEmail}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="rounded-md border border-border bg-background p-2.5">
                            <p className="text-[10px] text-muted-foreground">Intent Score</p>
                            <p className="text-base font-bold text-primary">{currentHero.intentScore}/100</p>
                          </div>
                          <div className="rounded-md border border-border bg-background p-2.5">
                            <p className="text-[10px] text-muted-foreground">ICP Fit</p>
                            <p className="text-base font-bold text-foreground">{currentHero.fitScore}/100</p>
                          </div>
                        </div>
                      </div>
                    )}

                    {inspectorTab === "draft" && (
                      <div className="mt-4 space-y-2.5 text-xs">
                        <div className="rounded-md border border-primary/30 bg-primary/5 px-2.5 py-1.5 text-[11px] text-primary font-medium">
                          ✓ 90/10 Community Safe
                        </div>
                        <p className="font-semibold text-foreground">{currentHero.draftSubject}</p>
                        <p className="rounded-md border border-border bg-background p-2.5 text-[11px] leading-relaxed text-muted-foreground">
                          {currentHero.draftBody}
                        </p>
                      </div>
                    )}

                    {inspectorTab === "audit" && (
                      <div className="mt-4 space-y-2 text-[11px]">
                        <div className="flex items-center justify-between rounded-md border border-border bg-background p-2">
                          <span className="font-medium text-foreground">Step 1 · Email</span>
                          <span className="text-emerald-500 font-semibold">Sent</span>
                        </div>
                        <div className="flex items-center justify-between rounded-md border border-border bg-background p-2">
                          <span className="font-medium text-foreground">Step 2 · Drip (3d)</span>
                          <span className="text-primary font-semibold">Armed</span>
                        </div>
                        <div className="flex items-center justify-between rounded-md border border-border bg-background p-2">
                          <span className="font-medium text-foreground">Slack Alert</span>
                          <span className="text-muted-foreground">3.2s</span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* 4-Step Interactive Feature Strip below Hero Window */}
              <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {HERO_STRIP.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setUserInteractedHero(true);
                      setActiveHeroTab(idx);
                    }}
                    className={cn(
                      "rounded-lg border p-3.5 text-left transition-all",
                      activeHeroTab === idx
                        ? "border-primary/60 bg-card shadow-sm"
                        : "border-border/60 bg-card/40 hover:border-border hover:bg-card/80"
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-foreground">{item.title}</span>
                      <span className={cn("font-mono text-[10px]", activeHeroTab === idx ? "text-primary font-bold" : "text-muted-foreground")}>
                        {item.num}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-muted-foreground">{item.desc}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================ */}
        {/* 2. TRUSTED BY BUILDERS FROM (6x2 LOGO GRID)                      */}
        {/* ================================================================ */}
        <section className="border-b border-border/60 py-16">
          <div className="mx-auto max-w-[1280px] px-4 sm:px-6">
            <p className="text-center text-xs font-medium text-muted-foreground">
              Trusted by growth & founder teams building at
            </p>
            <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-6">
              {TRUSTED_COMPANIES.map((company) => (
                <div
                  key={company}
                  className="flex h-16 items-center justify-center rounded-lg border border-border/60 bg-card/40 px-4 text-sm font-semibold tracking-tight text-muted-foreground transition-colors hover:border-border hover:text-foreground"
                >
                  {company}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ================================================================ */}
        {/* 3. HOW IT WORKS (01 / 02 / 03)                                   */}
        {/* ================================================================ */}
        <section id="how" className="border-b border-border/60 py-20 sm:py-24">
          <div className="mx-auto max-w-[1280px] px-4 sm:px-6">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
              How It Works
            </p>
            <h2 className="mt-3 max-w-2xl text-3xl font-bold tracking-tight text-foreground sm:text-5xl">
              The channels will change.
              <br />
              Your pipeline shouldn&apos;t.
            </h2>

            <div className="mt-14 grid gap-8 border-t border-border/70 pt-10 md:grid-cols-3">
              <div className="space-y-3">
                <span className="font-mono text-xs font-bold text-primary">01</span>
                <h3 className="text-lg font-semibold text-foreground">Start with your ICP.</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Paste your website URL. RadarOps crawls your product pages and extracts your ideal buyer roles, pain points, keywords, and competitors automatically.
                </p>
              </div>
              <div className="space-y-3">
                <span className="font-mono text-xs font-bold text-primary">02</span>
                <h3 className="text-lg font-semibold text-foreground">Qualify live intent signals.</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Gemini 3.8 Flash scans Reddit, X, LinkedIn, HN, and GitHub 24/7, scoring every prospect 0–100 and resolving anonymous handles to verified corporate emails.
                </p>
              </div>
              <div className="space-y-3">
                <span className="font-mono text-xs font-bold text-primary">03</span>
                <h3 className="text-lg font-semibold text-foreground">Review or run on auto-pilot.</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Get instant Slack/Telegram alerts, dispatch 90/10 community-safe outreach, run Step 2 drip follow-ups, and track every reply in your audit trail.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================ */}
        {/* 4. FEATURE DEEP-DIVES (ALTERNATING INTERACTIVE SECTIONS)         */}
        {/* ================================================================ */}
        <section id="channels" className="border-b border-border/60 py-20 sm:py-24">
          <div className="mx-auto max-w-[1280px] space-y-28 px-4 sm:px-6">
            {/* A. CHANNEL INDEPENDENCE (+ New Radar Dropdown) */}
            <div className="grid items-center gap-12 lg:grid-cols-2">
              <div className="space-y-4">
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
                  Channel Independence
                </p>
                <h3 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                  Switch channels. Keep your workflow.
                </h3>
                <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
                  Connect Reddit, X, LinkedIn, Hacker News, Telegram, Slack, Resend, Smartlead, or HubSpot into one unified intent pipeline. Your scoring, templates, and audit logs stay consistent.
                </p>
                <div className="pt-2">
                  <span className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-3 py-1.5 font-mono text-xs text-muted-foreground">
                    <span className="size-2 rounded-full bg-primary" />
                    Active: <strong className="text-foreground">{selectedSource.name}</strong> — {selectedSource.status}
                  </span>
                </div>
              </div>

              <div className="mx-auto w-full max-w-md rounded-xl border border-border bg-card p-3 shadow-xl">
                <div className="flex items-center justify-between border-b border-border/70 px-3 py-2 text-xs font-medium text-foreground">
                  <span className="flex items-center gap-2">
                    <Plus className="size-3.5 text-primary" /> Connect Source or Channel
                  </span>
                  <span className="font-mono text-[10px] text-muted-foreground">Click to inspect</span>
                </div>
                <div className="mt-2 grid grid-cols-1 gap-1 sm:grid-cols-2">
                  {CHANNEL_SOURCES.map((src) => {
                    const active = selectedSource.id === src.id;
                    return (
                      <button
                        key={src.id}
                        type="button"
                        onClick={() => setSelectedSource(src)}
                        className={cn(
                          "flex items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition-colors",
                          active
                            ? "bg-primary/15 text-foreground border border-primary/40"
                            : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground border border-transparent"
                        )}
                      >
                        <span className="font-medium">{src.name}</span>
                        <span className="text-[10px] font-mono opacity-75">{src.tag}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* B. PARALLEL QUALIFICATION (Split Queue Window) */}
            <div className="grid items-center gap-12 lg:grid-cols-2">
              <div className="order-2 overflow-hidden rounded-xl border border-border bg-card shadow-xl lg:order-1">
                <div className="flex items-center justify-between border-b border-border bg-muted/40 px-4 py-2.5 text-[11px] font-mono text-muted-foreground">
                  <span>SCOUT QUALIFICATION ENGINE</span>
                  <span className="text-primary">4 parallel threads</span>
                </div>
                <div className="grid sm:grid-cols-[200px_1fr]">
                  {/* Queue Sidebar */}
                  <div className="border-b border-border/70 bg-muted/20 p-3 sm:border-b-0 sm:border-r">
                    <p className="px-2 pb-1.5 text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                      Active Queue
                    </p>
                    <div className="space-y-1">
                      {PARALLEL_LEADS.map((item) => {
                        const active = selectedParallelLead.id === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setSelectedParallelLead(item)}
                            className={cn(
                              "w-full rounded-md px-2.5 py-2 text-left transition-colors",
                              active ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-secondary/40"
                            )}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="truncate text-[11px] font-medium">{item.title}</span>
                              <span className="font-mono text-[10px] text-primary">{item.score}</span>
                            </div>
                            <p className="truncate text-[10px] opacity-70">{item.handle}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Live Qualification Stream */}
                  <div className="p-4 font-mono text-xs">
                    <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
                      <span className="font-semibold text-foreground">{selectedParallelLead.handle}</span>
                      <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                        Score {selectedParallelLead.score}/100
                      </span>
                    </div>
                    <div className="mt-3 space-y-2.5">
                      {selectedParallelLead.logs.map((log, i) => (
                        <div key={i} className="flex items-start gap-2.5 text-[11px]">
                          <span
                            className={cn(
                              "shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold",
                              log.action === "Added"
                                ? "bg-emerald-500/15 text-emerald-500"
                                : "bg-secondary text-muted-foreground"
                            )}
                          >
                            {log.action}
                          </span>
                          <span className="text-muted-foreground leading-relaxed">{log.detail}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="order-1 space-y-4 lg:order-2">
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
                  Parallel Qualification
                </p>
                <h3 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                  Scale from 2 leads to 100+
                </h3>
                <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
                  Run concurrent qualification, B2B de-anonymization, and email verification across dozens of threads at once. See which leads are scored, enriched, and ready for outreach in real time.
                </p>
              </div>
            </div>

            {/* C. AUTOMATIONS (Scheduled Prospecting Table) */}
            <div id="pipelines" className="grid items-center gap-12 lg:grid-cols-2">
              <div className="space-y-4">
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
                  Automations & Drip
                </p>
                <h3 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                  Put prospecting on a schedule
                </h3>
                <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
                  Turn daily lead hunting and Day-3 follow-ups into scheduled autonomous pipelines. They qualify prospects, dispatch company emails, and cancel drips automatically the moment someone replies.
                </p>
              </div>

              <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xl">
                <div className="border-b border-border bg-muted/40 px-4 py-2 text-center font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                  Automations
                </div>
                <div className="divide-y divide-border/60 font-mono text-xs">
                  <div className="grid grid-cols-[1.4fr_1fr_0.8fr] px-4 py-2 text-[10px] uppercase tracking-wider text-muted-foreground">
                    <span>Name</span>
                    <span>Schedule</span>
                    <span className="text-right">Last Run</span>
                  </div>
                  {AUTOMATION_JOBS.map((job) => {
                    const active = selectedAutomation.name === job.name;
                    return (
                      <button
                        key={job.name}
                        type="button"
                        onClick={() => setSelectedAutomation(job)}
                        className={cn(
                          "grid w-full grid-cols-[1.4fr_1fr_0.8fr] items-center gap-2 px-3 py-2.5 text-left text-[11px] sm:px-4 sm:text-xs transition-colors",
                          active ? "bg-secondary/70 text-foreground" : "text-muted-foreground hover:bg-secondary/30"
                        )}
                      >
                        <span className="truncate font-medium text-foreground">{job.name}</span>
                        <span className="truncate">{job.schedule}</span>
                        <span className={cn("text-right whitespace-nowrap", job.lastRun === "running" && "text-primary font-semibold")}>
                          {job.lastRun}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="border-t border-border bg-background/70 p-4 font-mono text-[11px] space-y-1">
                  {selectedAutomation.output.map((line, i) => (
                    <p key={i} className={i === 0 ? "font-bold text-primary" : "text-muted-foreground"}>
                      {line}
                    </p>
                  ))}
                </div>
              </div>
            </div>

            {/* D. ANTI-SHADOWBAN GUARD (Side-by-Side / Inline Diff) */}
            <div className="grid items-center gap-12 lg:grid-cols-2">
              <div className="order-2 overflow-hidden rounded-xl border border-border bg-card shadow-xl lg:order-1">
                <div className="flex items-center justify-between border-b border-border bg-muted/40 px-4 py-2.5">
                  <span className="font-mono text-[11px] text-muted-foreground">
                    r/SaaS · Anti-Shadowban Diff
                  </span>
                  <div className="flex items-center gap-1 rounded-md border border-border bg-background p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setDiffMode("side")}
                      className={cn(
                        "rounded px-2 py-0.5 font-medium transition-colors",
                        diffMode === "side" ? "bg-secondary text-foreground" : "text-muted-foreground"
                      )}
                    >
                      Side by Side
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiffMode("inline")}
                      className={cn(
                        "rounded px-2 py-0.5 font-medium transition-colors",
                        diffMode === "inline" ? "bg-secondary text-foreground" : "text-muted-foreground"
                      )}
                    >
                      Inline
                    </button>
                  </div>
                </div>

                {diffMode === "side" ? (
                  <div className="grid divide-y divide-border sm:grid-cols-2 sm:divide-x sm:divide-y-0 font-mono text-[11px]">
                    <div className="bg-red-500/5 p-4 space-y-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-red-500">
                        ✗ Typical AI Spam (Banned)
                      </p>
                      <p className="text-red-400/90 leading-relaxed">
                        - Hey! Check out our SaaS tool at https://bit.ly/promo! We use AI to 10x your workflow. Book a demo today! 🚀🔥
                      </p>
                    </div>
                    <div className="bg-emerald-500/5 p-4 space-y-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-500">
                        ✓ RadarOps 90/10 Draft (Safe)
                      </p>
                      <p className="text-emerald-400/95 leading-relaxed">
                        + Grouping alerts by deployment SHA instead of pod restarts cuts false pages ~70%. Happy to share our runbook logic!
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 font-mono text-[11px] space-y-2">
                    <p className="rounded bg-red-500/10 px-2.5 py-1.5 text-red-400">
                      - Hey! Check out our SaaS tool at https://bit.ly/promo! Book a demo today! 🚀
                    </p>
                    <p className="rounded bg-emerald-500/10 px-2.5 py-1.5 text-emerald-400">
                      + Grouping alerts by deployment SHA instead of pod restarts cuts false pages ~70%. Happy to share our runbook logic!
                    </p>
                  </div>
                )}
              </div>

              <div className="order-1 space-y-4 lg:order-2">
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
                  Anti-Shadowban Guard
                </p>
                <h3 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                  Outreach is community-safe
                </h3>
                <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
                  Every subreddit is audited for link and self-promotion bans before drafting. RadarOps enforces the 90/10 Help-First formula so your replies add genuine value and never get your accounts flagged.
                </p>
              </div>
            </div>

            {/* E. CLOUD COMPUTER CO-PILOT */}
            <div id="copilot" className="grid items-center gap-12 lg:grid-cols-2">
              <div className="space-y-4">
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
                  Cloud Computer Co-Pilot
                </p>
                <h3 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                  Run deep search anywhere
                </h3>
                <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
                  Explore walled gardens like X and LinkedIn inside your persistent Linux + Chrome Cloud Computer. When you find a hot thread, open it in 1 click with your 90/10 draft already copied to your clipboard.
                </p>
              </div>

              <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xl font-mono text-xs">
                <div className="flex items-center gap-2 border-b border-border bg-muted/40 px-4 py-2.5 text-[11px] text-muted-foreground">
                  <Monitor className="size-3.5 text-primary" />
                  <span>cloud-computer · chrome-session</span>
                </div>
                <div className="space-y-2 p-5">
                  <p className="text-muted-foreground">$ radarops computer status</p>
                  <p className="text-foreground">Welcome to CloudHike Linux · Chrome v134 · Read-Only Allowlist</p>
                  <p className="text-primary font-semibold">✓ 2 sessions active · Human-in-the-Loop ready</p>
                  <div className="mt-3 space-y-1.5 border-t border-border/60 pt-3 text-[11px]">
                    <p className="text-muted-foreground">
                      <span className="text-emerald-500">●</span> x.com/marcus_scale/status/1892 — draft copied to clipboard
                    </p>
                    <p className="text-muted-foreground">
                      <span className="text-emerald-500">●</span> linkedin.com/feed/update/urn:li — ready for 1-click reply
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* F. 1-CLICK CRM & INBOX SYNC */}
            <div className="grid items-center gap-12 lg:grid-cols-2">
              <div className="order-2 overflow-hidden rounded-xl border border-border bg-card shadow-xl lg:order-1">
                <div className="flex items-center justify-between border-b border-border bg-muted/40 px-4 py-2.5">
                  <span className="flex items-center gap-2 font-mono text-[11px] text-muted-foreground">
                    <FolderOpen className="size-3.5 text-primary" /> leads-export / xecurecode
                  </span>
                  <button
                    type="button"
                    onClick={() => setSyncMenuOpen(!syncMenuOpen)}
                    className="rounded border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-secondary"
                  >
                    Sync to: {selectedSync.name} ▾
                  </button>
                </div>
                <div className="grid sm:grid-cols-2">
                  <div className="border-b border-border/60 p-4 font-mono text-[11px] text-muted-foreground sm:border-b-0 sm:border-r space-y-2">
                    <p className="flex items-center gap-1.5 text-foreground font-medium">
                      <FileCode2 className="size-3.5 text-primary" /> akhilesh-mishra.json
                    </p>
                    <p className="pl-5">score: 92 (Hot)</p>
                    <p className="pl-5">email: livingdevops@gmail.com</p>
                    <p className="pl-5">status: contacted</p>
                    <p className="pl-5 text-emerald-500">audit_step: 1 (sent)</p>
                  </div>
                  <div className="p-2 space-y-1">
                    {SYNC_TARGETS.map((target) => {
                      const Logo = target.icon;
                      const active = selectedSync.id === target.id;
                      return (
                        <button
                          key={target.id}
                          type="button"
                          onClick={() => setSelectedSync(target)}
                          className={cn(
                            "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs transition-colors",
                            active ? "bg-primary/15 text-foreground" : "text-muted-foreground hover:bg-secondary/50"
                          )}
                        >
                          <Logo className="size-4 shrink-0" />
                          <div className="min-w-0 flex-1">
                            <p className="font-medium text-foreground truncate">{target.name}</p>
                            <p className="text-[10px] text-muted-foreground truncate">{target.desc}</p>
                          </div>
                          {active && <Check className="size-3.5 text-primary" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="order-1 space-y-4 lg:order-2">
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
                  Open Anywhere
                </p>
                <h3 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                  Sync to any CRM or inbox
                </h3>
                <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
                  Push de-anonymized leads and personalized drafts straight into Resend, SendGrid, Smartlead, Instantly, or HubSpot in 1 click—or download clean CSV/JSON exports anytime.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================ */}
        {/* 5. TESTIMONIALS GRID                                             */}
        {/* ================================================================ */}
        <section className="border-b border-border/60 py-20 sm:py-24">
          <div className="mx-auto max-w-[1280px] px-4 sm:px-6">
            <h2 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              What builders say about RadarOps
            </h2>

            <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {TESTIMONIALS.map((t) => (
                <div
                  key={t.handle}
                  className="flex flex-col justify-between rounded-xl border border-border bg-card/70 p-5 transition-colors hover:border-border"
                >
                  <div>
                    <div className="flex items-center gap-3">
                      <div className="grid size-9 place-items-center rounded-full bg-primary/15 text-xs font-bold text-primary">
                        {t.name
                          .split(" ")
                          .map((n) => n[0])
                          .join("")}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-foreground">{t.name}</p>
                        <p className="text-[11px] text-muted-foreground">{t.role}</p>
                      </div>
                    </div>
                    <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
                      {t.quote}
                    </p>
                  </div>
                  <p className="mt-4 font-mono text-[10px] text-muted-foreground/70">{t.handle}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ================================================================ */}
        {/* 6. SECURITY & READ-ONLY TRUST                                    */}
        {/* ================================================================ */}
        <section id="security" className="border-b border-border/60 py-20 sm:py-24">
          <div className="mx-auto max-w-[1280px] px-4 sm:px-6">
            <div className="flex flex-wrap items-start justify-between gap-6">
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
                  Security
                </p>
                <h2 className="mt-3 text-3xl font-bold tracking-tight text-foreground sm:text-5xl">
                  Read-only by default.
                  <br />
                  You&apos;re in control.
                </h2>
                <p className="mt-3 max-w-lg text-sm text-muted-foreground">
                  Zero social automation spam, zero fabricated emails, and strict server-side key isolation.
                </p>
              </div>

              {/* Circular Stamp Badge */}
              <div className="grid size-24 place-items-center rounded-full border border-dashed border-primary/50 bg-primary/5 text-center font-mono text-[10px] font-bold uppercase tracking-wider text-primary">
                <div>
                  <ShieldCheck className="mx-auto mb-1 size-5" />
                  Read-Only
                  <br />
                  Verified
                </div>
              </div>
            </div>

            <div className="mt-12 grid gap-4 md:grid-cols-3">
              <div className="rounded-xl border border-border bg-card p-6 space-y-3">
                <div className="grid size-9 place-items-center rounded-lg bg-primary/10 text-primary">
                  <Lock className="size-4" />
                </div>
                <h3 className="text-base font-semibold text-foreground">Zero Auto-Posting</h3>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  RadarOps never auto-posts, auto-comments, or auto-DMs from your social accounts. All social outreach stays in your hands via 1-click copy or Cloud Co-Pilot.
                </p>
              </div>

              <div className="rounded-xl border border-border bg-card p-6 space-y-3">
                <div className="grid size-9 place-items-center rounded-lg bg-primary/10 text-primary">
                  <Mail className="size-4" />
                </div>
                <h3 className="text-base font-semibold text-foreground">Verified Emails Only</h3>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  We never guess or permute email addresses. Emails are extracted strictly from public bios, official company /team pages, or Hunter.io verification.
                </p>
              </div>

              <div className="rounded-xl border border-border bg-card p-6 space-y-3">
                <div className="grid size-9 place-items-center rounded-lg bg-primary/10 text-primary">
                  <Globe className="size-4" />
                </div>
                <h3 className="text-base font-semibold text-foreground">Your Keys, Your Inboxes</h3>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Connect your own Resend, SendGrid, Slack, Telegram, and CRM tokens—stored server-only with SSRF-hardened webhook dispatchers.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================ */}
        {/* 7. FREQUENTLY ASKED QUESTIONS + LIVE GEMINI AI FAQ               */}
        {/* ================================================================ */}
        <section id="faq" className="border-b border-border/60 py-20 sm:py-24">
          <div className="mx-auto max-w-[1280px] px-4 sm:px-6">
            <div className="grid gap-12 lg:grid-cols-[360px_1fr]">
              {/* Left Column: Heading + Live Gemini AI Custom Asker */}
              <div className="space-y-6">
                <div>
                  <h2 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                    Frequently asked questions
                  </h2>
                  <p className="mt-3 text-sm text-muted-foreground">
                    Everything you need to know about RadarOps&apos;s intent radar, anti-ban safety, and automated pipelines.
                  </p>
                </div>

                {/* Live Gemini AI FAQ Trigger */}
                <div className="rounded-xl border border-border bg-card p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <Sparkles className="size-3.5 text-primary" /> Ask RadarOps AI Anything
                    </span>
                    <span className="font-mono text-[10px] text-primary">Gemini 3.8</span>
                  </div>

                  {!showAiFaq ? (
                    <button
                      type="button"
                      onClick={() => setShowAiFaq(true)}
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-3.5 py-2.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90"
                    >
                      <Bot className="size-4" />
                      Ask a Custom Question
                    </button>
                  ) : (
                    <div className="space-y-2.5">
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleAskFaq();
                        }}
                        className="flex gap-1.5"
                      >
                        <input
                          type="text"
                          value={faqQuery}
                          onChange={(e) => setFaqQuery(e.target.value)}
                          placeholder="e.g. Does drip skip replied leads?"
                          maxLength={300}
                          className="w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-xs outline-none focus:border-primary"
                        />
                        <button
                          type="submit"
                          disabled={faqPending || !faqQuery.trim()}
                          className="grid size-8 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground disabled:opacity-50"
                        >
                          {faqPending ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />}
                        </button>
                      </form>

                      {faqError && <p className="text-[11px] text-destructive">{faqError}</p>}

                      {faqAnswer && (
                        <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs space-y-1.5">
                          <span className="inline-block rounded bg-primary/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-primary">
                            {faqAnswer.topic}
                          </span>
                          <p className="leading-relaxed text-foreground">{faqAnswer.answer}</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column: Superset-style Accordion */}
              <div className="divide-y divide-border/70 border-y border-border/70">
                {FAQ_ITEMS.map((item, idx) => {
                  const isOpen = openFaq === idx;
                  return (
                    <div key={item.q}>
                      <button
                        type="button"
                        onClick={() => setOpenFaq(isOpen ? null : idx)}
                        className="flex w-full items-center justify-between gap-4 py-5 text-left text-sm font-medium text-foreground transition-colors hover:text-primary"
                      >
                        <span>{item.q}</span>
                        <Plus
                          className={cn(
                            "size-4 shrink-0 text-muted-foreground transition-transform duration-200",
                            isOpen && "rotate-45 text-primary"
                          )}
                        />
                      </button>
                      {isOpen && (
                        <div className="pb-5 pr-8 text-sm leading-relaxed text-muted-foreground">
                          {item.a}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================ */}
        {/* 8. BOTTOM CTA + INTERACTIVE COMMAND SNIPPET                      */}
        {/* ================================================================ */}
        <section className="py-20 sm:py-24">
          <div className="mx-auto max-w-[1280px] px-4 text-center sm:px-6">
            <h2 className="text-3xl font-bold tracking-tight text-foreground sm:text-5xl">
              Bring your buyers together.
            </h2>
            <p className="mx-auto mt-4 max-w-lg text-sm text-muted-foreground">
              Start with 2 free searches per day, or upgrade to Pro for unlimited intent discovery and multi-step drip pipelines.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link
                href={signedIn ? "/dashboard" : "/sign-up"}
                className="inline-flex h-11 items-center gap-2 rounded-md bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/20 transition-opacity hover:opacity-90"
              >
                {signedIn ? "Open Dashboard" : "Start Finding Leads Free"}
                <ArrowUpRight className="size-4" />
              </Link>
              <Link
                href="/pricing"
                className="inline-flex h-11 items-center gap-2 rounded-md border border-border bg-card px-6 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
              >
                View Pricing
              </Link>
            </div>

            {/* Tabbed Command Bar (Superset signature footer CTA) */}
            <div className="mx-auto mt-10 max-w-xl overflow-hidden rounded-xl border border-border bg-card text-left shadow-lg">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-3 py-2">
                <div className="flex items-center gap-1">
                  {(Object.keys(COMMAND_SNIPPETS) as Array<keyof typeof COMMAND_SNIPPETS>).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSnippetTab(key)}
                      className={cn(
                        "rounded px-2.5 py-1 font-mono text-[11px] transition-colors",
                        snippetTab === key
                          ? "bg-background font-semibold text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {COMMAND_SNIPPETS[key].label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={copyCommand}
                  aria-label="Copy command"
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-muted-foreground hover:bg-secondary hover:text-foreground"
                >
                  {copiedCmd ? <Check className="size-3.5 text-primary" /> : <Copy className="size-3.5" />}
                  {copiedCmd ? "Copied" : "Copy"}
                </button>
              </div>
              <div className="overflow-x-auto px-4 py-3 font-mono text-xs text-foreground">
                <span className="mr-2 select-none text-primary">$</span>
                {COMMAND_SNIPPETS[snippetTab].cmd}
              </div>
            </div>
          </div>
        </section>
      </main>

      <SaasFooter />
    </div>
  );
}
