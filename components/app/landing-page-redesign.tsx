"use client";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  Mail,
  Pause,
  Play,
  Radar,
  Radio,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
  Zap,
} from "lucide-react";
import {
  TelegramLogo,
  SlackLogo,
  DiscordLogo,
  ResendLogo,
  SendGridLogo,
  SmartleadLogo,
  InstantlyLogo,
  HubSpotLogo,
} from "@/components/app/company-logos";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { InteractiveFaq } from "@/components/app/interactive-faq";
import { cn } from "@/lib/utils";

// Animated Number Ticker Component
function NumberTicker({ value, suffix = "", prefix = "" }: { value: number; suffix?: string; prefix?: string }) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    let start = 0;
    const duration = 1500;
    const stepTime = 20;
    const steps = duration / stepTime;
    const increment = value / steps;

    const timer = setInterval(() => {
      start += increment;
      if (start >= value) {
        setCount(value);
        clearInterval(timer);
      } else {
        setCount(Math.floor(start));
      }
    }, stepTime);

    return () => clearInterval(timer);
  }, [value]);

  return (
    <span>
      {prefix}
      {count.toLocaleString()}
      {suffix}
    </span>
  );
}

// Simulation Lead Scenarios
const SIMULATION_SCENARIOS = [
  {
    id: "saas",
    personaName: "B2B SaaS Founder",
    platform: "Reddit",
    community: "r/SaaS",
    author: "u/growth_dan",
    rawPost: "Any modern alternative to HubSpot for small teams? Need automated pipeline tracking and clean outreach without paying $800/mo.",
    intentScore: 94,
    intentTags: ["High Purchase Intent", "Budget Authority", "Immediate Need"],
    intentReason: "Active founder actively seeking an immediate CRM & outreach stack replacement with dedicated budget.",
    person: "Dan K.",
    role: "Founder & CEO",
    company: "ScaleMetric.io",
    verifiedEmail: "dan@scalemetric.io",
    techStack: ["Next.js", "Stripe", "PostgreSQL"],
    subject: "Lightweight HubSpot alternative + deliverability config",
    draft: "Hey Dan — experienced the same pricing crunch with HubSpot. For small teams, pairing a lightweight lead listener with an automated sequence via Resend saves ~80% of monthly cost while keeping deliverability near 99%. Happy to share our stack breakdown if helpful!",
    channel: "Telegram & Resend",
    alertTime: "Just now",
  },
  {
    id: "devtools",
    personaName: "VP of Engineering",
    platform: "Hacker News",
    community: "Ask HN",
    author: "elena_eng",
    rawPost: "We are struggling with database connection timeouts on serverless Postgres. What connection poolers are teams using in production in 2026?",
    intentScore: 89,
    intentTags: ["Infrastructure Pain", "Technical Decision Maker", "In-Market"],
    intentReason: "Urgent engineering pain point: VP of Engineering seeking robust database connection pooling in production.",
    person: "Elena Rostova",
    role: "VP of Engineering",
    company: "CloudMesh.tech",
    verifiedEmail: "elena@cloudmesh.tech",
    techStack: ["Kubernetes", "AWS RDS", "Node.js"],
    subject: "Serverless Postgres connection timeouts (PgBouncer config)",
    draft: "Hi Elena — had similar issues on serverless lambdas. We moved our connection pooling to PgBouncer sitting next to our gateway, which dropped idle latency from 180ms to <12ms. Glad to compare architectural notes if you want to see our config.",
    channel: "Slack #leads & Smartlead",
    alertTime: "1m ago",
  },
  {
    id: "agency",
    personaName: "Growth Agency CEO",
    platform: "X / Twitter",
    community: "@founder_pulse",
    author: "@marcus_scale",
    rawPost: "Cold email open rates dropped to 14% this month across 3 domains. Looking for intent-based outbound tools that detect warm buyers instead of blast lists.",
    intentScore: 96,
    intentTags: ["Critical Deliverability Pain", "Immediate Buyer", "Executive"],
    intentReason: "Direct commercial intent: Agency CEO explicitly demanding intent-driven social outbound tools to replace cold email blasting.",
    person: "Marcus Vance",
    role: "CEO & Founder",
    company: "ApexMedia.agency",
    verifiedEmail: "marcus@apexmedia.agency",
    techStack: ["HubSpot", "Instantly", "Shopify"],
    subject: "Replacing cold blast lists with intent radar",
    draft: "Marcus — cold lists are getting flagged hard by Google's latest spam updates. The only outbound converting right now is intent-stacking: monitoring social keywords (Reddit, X, HN) when people complain about competitors, then reaching out within 15 minutes with pure advice.",
    channel: "Telegram & Instantly",
    alertTime: "2m ago",
  },
];

// Workflow stages
const WORKFLOW_STAGES = [
  {
    step: 1,
    id: "radar",
    name: "01. Radar Listen",
    shortName: "Radar",
    badge: "Scanning",
    description: "24/7 web & social listening across Reddit, X, Hacker News & GitHub.",
    icon: Radar,
  },
  {
    step: 2,
    id: "qualify",
    name: "02. Gemini AI Qualify",
    shortName: "Qualify",
    badge: "Scoring",
    description: "Gemini 3.8 Flash calculates buying intent, pain points & budget signals.",
    icon: BrainCircuit,
  },
  {
    step: 3,
    id: "deanonymize",
    name: "03. De-Anonymize",
    shortName: "Enrich",
    badge: "Enriching",
    description: "Resolves anonymous handles to verified founders, roles & company emails.",
    icon: Users,
  },
  {
    step: 4,
    id: "ghostwrite",
    name: "04. 90/10 Ghostwrite",
    shortName: "Ghostwrite",
    badge: "Writing",
    description: "Generates high-converting, non-spammy help-first advice outreach.",
    icon: Sparkles,
  },
  {
    step: 5,
    id: "dispatch",
    name: "05. Dispatch & Alert",
    shortName: "Dispatch",
    badge: "Pushing",
    description: "1-click pipeline push to Resend/Smartlead + instant Telegram/Slack alert.",
    icon: Send,
  },
];

const COMPARISON_ROWS = [
  {
    feature: "Prospecting Method",
    traditional: "Static scraped database (Apollo, ZoomInfo)",
    scout: "Live 24/7 Social Intent Radar (Reddit, X, HN, GitHub)",
  },
  {
    feature: "Buyer Intent State",
    traditional: "Cold & unprompted (Didn't ask for help)",
    scout: "Active Pain Point (Publicly asked for recommendations)",
  },
  {
    feature: "Typical Reply Rate",
    traditional: "1% – 2% (98% ignore or spam flag)",
    scout: "35% – 48% (Warm, contextual advice)",
  },
  {
    feature: "Account Safety",
    traditional: "High risk of domain & mailbox burn",
    scout: "Zero-Risk: 90/10 Help-First & Read-Only Safety Guard",
  },
  {
    feature: "Speed-to-Lead",
    traditional: "Days or weeks of list enrichment",
    scout: "Real-time Telegram/Slack alerts in <3 minutes",
  },
  {
    feature: "Email Accuracy",
    traditional: "Pattern-guessed emails with 20% bounce rate",
    scout: "100% Verified public emails from bio & official domain",
  },
];

export function LandingPageRedesign({ signedIn }: { signedIn: boolean }) {
  // Simulation State
  const [currentScenarioIndex, setCurrentScenarioIndex] = useState(0);
  const [currentStageIndex, setCurrentStageIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [progress, setProgress] = useState(0);
  const [annualBilling, setAnnualBilling] = useState(false);

  const scenario = SIMULATION_SCENARIOS[currentScenarioIndex];
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Auto-advancing simulation loop
  useEffect(() => {
    if (!isPlaying) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    const interval = 80; // update progress bar smoothly
    const stepDuration = 3600; // 3.6s per stage
    const increment = (interval / stepDuration) * 100;

    timerRef.current = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          // Advance to next stage
          setCurrentStageIndex((stagePrev) => {
            if (stagePrev >= WORKFLOW_STAGES.length - 1) {
              // Advance to next lead scenario when loop finishes
              setCurrentScenarioIndex((scenPrev) => (scenPrev + 1) % SIMULATION_SCENARIOS.length);
              return 0;
            }
            return stagePrev + 1;
          });
          return 0;
        }
        return prev + increment;
      });
    }, interval);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isPlaying, currentStageIndex]);

  const handleStageClick = (index: number) => {
    setCurrentStageIndex(index);
    setProgress(0);
  };

  const handleNextScenario = () => {
    setCurrentScenarioIndex((prev) => (prev + 1) % SIMULATION_SCENARIOS.length);
    setCurrentStageIndex(0);
    setProgress(0);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#07090E] dark:text-slate-100 selection:bg-emerald-500/20 selection:text-emerald-500 font-sans antialiased overflow-x-hidden transition-colors duration-200">
      {/* Ambient Lighting Gradients */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 size-[650px] rounded-full bg-emerald-500/10 dark:bg-emerald-500/15 blur-[140px]" />
        <div className="absolute top-[35%] -left-40 size-[500px] rounded-full bg-cyan-500/10 dark:bg-cyan-500/10 blur-[130px]" />
        <div className="absolute top-[65%] -right-40 size-[550px] rounded-full bg-indigo-500/10 dark:bg-indigo-500/10 blur-[140px]" />
      </div>

      {/* Top Navigation */}
      <header className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/80 backdrop-blur-xl dark:border-white/10 dark:bg-[#07090E]/80 transition-colors duration-200">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="relative grid size-8 place-items-center rounded-lg bg-emerald-500 text-black shadow-md shadow-emerald-500/25">
              <Radar className="size-4.5" />
            </div>
            <span className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">Scout</span>
            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              v2.0 Intent AI
            </span>
          </Link>

          <nav className="hidden items-center gap-8 text-sm font-medium text-slate-600 dark:text-slate-300 md:flex">
            <a href="#simulation" className="transition-colors hover:text-emerald-600 dark:hover:text-white">Live Simulation</a>
            <a href="#how" className="transition-colors hover:text-emerald-600 dark:hover:text-white">How It Works</a>
            <a href="#comparison" className="transition-colors hover:text-emerald-600 dark:hover:text-white">Why Scout</a>
            <a href="#marketplace" className="transition-colors hover:text-emerald-600 dark:hover:text-white">Integrations</a>
            <a href="#pricing" className="transition-colors hover:text-emerald-600 dark:hover:text-white">Pricing</a>
            <a href="#faq" className="transition-colors hover:text-emerald-600 dark:hover:text-white">FAQ</a>
          </nav>

          <div className="flex items-center gap-3">
            {/* Theme Toggle Button */}
            <ThemeToggle />

            {signedIn ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-black transition-all hover:bg-emerald-400 hover:shadow-lg hover:shadow-emerald-500/20 active:scale-95"
              >
                Go to Dashboard <ArrowRight className="size-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  href="/sign-in"
                  className="rounded-lg px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white transition-colors"
                >
                  Sign in
                </Link>
                <Link
                  href="/sign-up"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-black transition-all hover:bg-emerald-400 hover:shadow-lg hover:shadow-emerald-500/20 active:scale-95"
                >
                  Start Finding Leads <ArrowRight className="size-3.5" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="relative z-10">
        {/* HERO SECTION WITH SIMULATION-LIKE WORKFLOW */}
        <section id="simulation" className="relative mx-auto max-w-7xl px-6 pt-16 pb-20 md:pt-24 md:pb-28">
          <div className="text-center">
            {/* Telemetry live status */}
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300 shadow-xs">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
              </span>
              <span>Scanning 4,200 Public Posts/Min · Live Intent Radar</span>
            </div>

            <h1 className="mx-auto mt-6 max-w-4xl text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-6xl md:text-7xl leading-[1.08]">
              Turn Public Frustration Into{" "}
              <span className="bg-gradient-to-r from-emerald-600 via-teal-500 to-cyan-600 dark:from-emerald-400 dark:via-teal-300 dark:to-cyan-400 bg-clip-text text-transparent">
                High-Paying Customers
              </span>
            </h1>

            <p className="mx-auto mt-6 max-w-2xl text-base text-slate-600 dark:text-slate-300 sm:text-lg leading-relaxed">
              Stop blasting dead cold email lists with 1% reply rates. Scout listens 24/7 on Reddit, X, and Hacker News, identifies active buyers asking for recommendations, and drafts 90/10 community-first outreach.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <Link
                href="/sign-up"
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-3.5 text-sm font-semibold text-black transition-all hover:bg-emerald-400 hover:shadow-xl hover:shadow-emerald-500/25 active:scale-95"
              >
                Start Finding Leads Free <ArrowRight className="size-4" />
              </Link>
              <a
                href="#how"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white/80 px-6 py-3.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
              >
                How It Works
              </a>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-6 text-xs text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="size-3.5 text-emerald-500" /> Free 2 searches/day
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="size-3.5 text-emerald-500" /> Zero credit card required
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="size-3.5 text-emerald-500" /> 100% public data only
              </span>
            </div>
          </div>

          {/* SIMULATION COCKPIT ENGINE (The Interactive Hook) */}
          <div className="mt-14 overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 shadow-2xl shadow-emerald-500/5 backdrop-blur-xl dark:border-white/15 dark:bg-[#0C111D]/90 dark:shadow-emerald-500/10 transition-colors duration-200">
            {/* Simulation Header Bar */}
            <div className="flex flex-wrap items-center justify-between border-b border-slate-200/90 px-4 py-3 text-xs dark:border-white/10 bg-slate-50/50 dark:bg-white/[0.02]">
              <div className="flex items-center gap-3">
                <div className="flex gap-1.5">
                  <div className="size-3 rounded-full bg-red-400/80" />
                  <div className="size-3 rounded-full bg-amber-400/80" />
                  <div className="size-3 rounded-full bg-emerald-400/80" />
                </div>
                <div className="flex items-center gap-2 font-mono text-slate-500 dark:text-slate-400">
                  <span>scout-sim://pipeline-engine</span>
                  <span className="text-slate-300 dark:text-white/20">|</span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    Scenario: {scenario.personaName}
                  </span>
                </div>
              </div>

              {/* Simulation Controls */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsPlaying(!isPlaying)}
                  title={isPlaying ? "Pause Simulation" : "Resume Simulation"}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10 transition-colors cursor-pointer"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="size-3 text-amber-500" /> Pause
                    </>
                  ) : (
                    <>
                      <Play className="size-3 text-emerald-500" /> Play
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleNextScenario}
                  title="Switch to next lead persona"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <RefreshCw className="size-3 text-emerald-500" /> Switch Scenario
                </button>
              </div>
            </div>

            {/* Stage Scrubber Tabs with Animated Progress Fill */}
            <div className="grid grid-cols-2 border-b border-slate-200/90 sm:grid-cols-5 dark:border-white/10 bg-slate-100/50 dark:bg-white/[0.01]">
              {WORKFLOW_STAGES.map((st, idx) => {
                const isActive = idx === currentStageIndex;
                const isPast = idx < currentStageIndex;
                const IconComponent = st.icon;

                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => handleStageClick(idx)}
                    className={cn(
                      "relative flex flex-col items-start p-3 text-left transition-all border-r last:border-r-0 border-slate-200/90 dark:border-white/10 cursor-pointer",
                      isActive
                        ? "bg-white dark:bg-white/[0.06] shadow-xs"
                        : "hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                    )}
                  >
                    {/* Live Progress Bar for active step */}
                    {isActive && isPlaying && (
                      <div
                        className="absolute bottom-0 left-0 h-0.5 bg-emerald-500 transition-all duration-75"
                        style={{ width: `${progress}%` }}
                      />
                    )}

                    <div className="flex w-full items-center justify-between">
                      <div className="flex items-center gap-2">
                        <IconComponent
                          className={cn(
                            "size-3.5",
                            isActive
                              ? "text-emerald-600 dark:text-emerald-400"
                              : isPast
                              ? "text-emerald-500/70"
                              : "text-slate-400"
                          )}
                        />
                        <span
                          className={cn(
                            "text-xs font-semibold tracking-tight",
                            isActive
                              ? "text-slate-900 dark:text-white"
                              : "text-slate-500 dark:text-slate-400"
                          )}
                        >
                          {st.shortName}
                        </span>
                      </div>
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5 text-[9px] font-bold uppercase",
                          isActive
                            ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                            : isPast
                            ? "bg-emerald-500/10 text-emerald-500"
                            : "bg-slate-200/60 dark:bg-white/10 text-slate-500 dark:text-slate-400"
                        )}
                      >
                        {isPast ? "Done" : st.badge}
                      </span>
                    </div>

                    <p className="mt-1 line-clamp-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {st.description}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Simulation Canvas Body */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 p-6">
              {/* Left Column: Visual Radar & Lead Feed (7 Cols) */}
              <div className="lg:col-span-7 space-y-4">
                {/* Stage 1 Display: Raw Post Intercepted */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-5 dark:border-white/10 dark:bg-white/[0.03] transition-all">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500/10 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                        <Radio className="size-3 animate-pulse text-emerald-500" />
                        Intercepted from {scenario.platform}
                      </span>
                      <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        {scenario.community}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-slate-400">
                      {scenario.author}
                    </span>
                  </div>

                  <blockquote className="mt-3 border-l-2 border-emerald-500 pl-3 text-sm font-medium text-slate-800 dark:text-slate-200 leading-relaxed italic">
                    &ldquo;{scenario.rawPost}&rdquo;
                  </blockquote>

                  {/* Intent & Gemini Qualification tags */}
                  <div className="mt-4 flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/80 dark:border-white/10">
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      AI Intent Vector:
                    </span>
                    {scenario.intentTags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400"
                      >
                        ✓ {tag}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Stage 3 Display: Signal-Stacking & B2B De-Anonymization */}
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-white/10 dark:bg-white/[0.03]">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Users className="size-4 text-emerald-500" />
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                        De-Anonymized Decision Maker
                      </span>
                    </div>
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                      100% Verified
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="rounded-lg bg-slate-50 dark:bg-white/5 p-3 space-y-1 border border-slate-200/60 dark:border-white/5">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Prospect & Title</p>
                      <p className="font-bold text-slate-900 dark:text-white">
                        {scenario.person}
                      </p>
                      <p className="text-slate-600 dark:text-slate-300">{scenario.role}</p>
                    </div>

                    <div className="rounded-lg bg-slate-50 dark:bg-white/5 p-3 space-y-1 border border-slate-200/60 dark:border-white/5">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Company & Domain Email</p>
                      <p className="font-semibold text-slate-900 dark:text-white">{scenario.company}</p>
                      <p className="font-mono text-emerald-600 dark:text-emerald-400 font-medium">
                        {scenario.verifiedEmail}
                      </p>
                    </div>
                  </div>

                  {/* Tech stack badges */}
                  <div className="mt-3 flex items-center gap-2 text-xs">
                    <span className="text-slate-500 dark:text-slate-400 text-[11px]">Detected Tech:</span>
                    <div className="flex flex-wrap gap-1.5">
                      {scenario.techStack.map((tech) => (
                        <span
                          key={tech}
                          className="rounded bg-slate-100 dark:bg-white/10 px-2 py-0.5 text-[10px] font-mono text-slate-700 dark:text-slate-300"
                        >
                          {tech}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Intent Meter & Ghostwritten Outreach (5 Cols) */}
              <div className="lg:col-span-5 space-y-4">
                {/* Intent Score Gauge */}
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-white/10 dark:bg-white/[0.03]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Gemini Buying Intent Score
                    </span>
                    <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
                      Threshold: ≥ 80
                    </span>
                  </div>

                  <div className="mt-3 flex items-baseline gap-3">
                    <span className="text-4xl font-extrabold text-emerald-600 dark:text-emerald-400">
                      {scenario.intentScore}
                    </span>
                    <span className="text-lg font-bold text-slate-400">/ 100</span>
                    <span className="ml-auto rounded-full bg-emerald-500/20 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                      🔥 High Intent
                    </span>
                  </div>

                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-500"
                      style={{ width: `${scenario.intentScore}%` }}
                    />
                  </div>

                  <p className="mt-3 text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                    {scenario.intentReason}
                  </p>
                </div>

                {/* 90/10 Help-First Ghostwrite Draft */}
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-white/10 dark:bg-white/[0.03]">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <Sparkles className="size-3.5 text-emerald-500" />
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                        90/10 Help-First Outreach
                      </span>
                    </div>
                    <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                      Subreddit Rule Compliant
                    </span>
                  </div>

                  <div className="mt-3 space-y-2 rounded-lg bg-slate-50 dark:bg-white/5 p-3 text-xs border border-slate-200/60 dark:border-white/5">
                    <p className="font-semibold text-slate-900 dark:text-white">
                      Subject: <span className="font-normal text-slate-700 dark:text-slate-300">{scenario.subject}</span>
                    </p>
                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                      {scenario.draft}
                    </p>
                  </div>

                  <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-200/80 dark:border-white/10">
                    <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                      <CheckCircle2 className="size-3" /> Auto-push to {scenario.channel}
                    </span>
                    <span className="font-mono text-slate-400">{scenario.alertTime}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Telemetry Ticker Ribbon */}
            <div className="flex flex-wrap items-center justify-between border-t border-slate-200/90 px-6 py-3.5 text-xs text-slate-500 dark:border-white/10 dark:text-slate-400 bg-slate-50/80 dark:bg-white/[0.02]">
              <div className="flex items-center gap-6">
                <span>
                  <strong className="text-slate-900 dark:text-white font-semibold">4.2k</strong> Posts Scanned / Min
                </span>
                <span className="hidden sm:inline text-slate-300 dark:text-white/20">•</span>
                <span className="hidden sm:inline">
                  <strong className="text-slate-900 dark:text-white font-semibold">94%</strong> Lead Accuracy
                </span>
                <span className="hidden sm:inline text-slate-300 dark:text-white/20">•</span>
                <span className="hidden sm:inline">
                  <strong className="text-slate-900 dark:text-white font-semibold">0%</strong> Account Ban Risk
                </span>
              </div>

              <div className="flex items-center gap-2 font-medium text-emerald-600 dark:text-emerald-400">
                <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
                Live Engine Active
              </div>
            </div>
          </div>
        </section>

        {/* METRICS TICKER SECTION */}
        <section className="border-y border-slate-200 bg-white/60 py-12 dark:border-white/10 dark:bg-white/[0.02] transition-colors duration-200">
          <div className="mx-auto grid max-w-7xl grid-cols-2 gap-8 px-6 md:grid-cols-4">
            <div className="text-center">
              <p className="text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 sm:text-4xl">
                <NumberTicker value={42} suffix="%" />
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 uppercase tracking-wider font-medium">Avg. Positive Reply Rate</p>
            </div>
            <div className="text-center">
              <p className="text-3xl font-extrabold text-slate-900 dark:text-white sm:text-4xl">
                <NumberTicker value={80} prefix="≥" suffix="/100" />
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 uppercase tracking-wider font-medium">Verified Intent Filter</p>
            </div>
            <div className="text-center">
              <p className="text-3xl font-extrabold text-teal-600 dark:text-teal-400 sm:text-4xl">
                <NumberTicker value={100} suffix="%" />
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 uppercase tracking-wider font-medium">Publicly Verified Emails</p>
            </div>
            <div className="text-center">
              <p className="text-3xl font-extrabold text-indigo-600 dark:text-indigo-400 sm:text-4xl">
                <NumberTicker value={0} suffix=" Bans" />
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 uppercase tracking-wider font-medium">90/10 Anti-Shadowban Guard</p>
            </div>
          </div>
        </section>

        {/* HOW IT WORKS (The 5 Progressive Phases) */}
        <section id="how" className="border-t border-slate-200 bg-slate-50/50 py-24 dark:border-white/10 dark:bg-white/[0.01] transition-colors duration-200">
          <div className="mx-auto max-w-7xl px-6">
            <div className="text-center">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Autonomous Architecture</span>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
                How Scout Works End-to-End
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-sm text-slate-600 dark:text-slate-400">
                A 5-phase intelligent pipeline engineered to transform public social intent into warm, booked meetings.
              </p>
            </div>

            <div className="mt-14 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs hover:border-emerald-500/50 hover:shadow-md dark:border-white/10 dark:bg-white/[0.03] transition-all">
                <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <Search className="size-5" />
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900 dark:text-white">1. Radar Social Listening</h3>
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Scout digests your business value proposition and formulates 8–12 buyer-intent queries, scanning Reddit, X, Hacker News, and GitHub 24/7.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs hover:border-emerald-500/50 hover:shadow-md dark:border-white/10 dark:bg-white/[0.03] transition-all">
                <div className="flex size-10 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-600 dark:text-cyan-400">
                  <BrainCircuit className="size-5" />
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900 dark:text-white">2. Intent Qualification</h3>
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Every post is scored 0–100 by Google Gemini. Filters out low-quality noise and strictly surfaces decision-makers asking for immediate help.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs hover:border-emerald-500/50 hover:shadow-md dark:border-white/10 dark:bg-white/[0.03] transition-all">
                <div className="flex size-10 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                  <Users className="size-5" />
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900 dark:text-white">3. B2B De-Anonymization</h3>
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Stacks public profile signals to uncover the real founder, job role, and verified company email address directly from official web sources.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs hover:border-emerald-500/50 hover:shadow-md dark:border-white/10 dark:bg-white/[0.03] transition-all">
                <div className="flex size-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  <ShieldCheck className="size-5" />
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900 dark:text-white">4. Anti-Shadowban Guard</h3>
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Checks community rules to prevent spam flags. Crafts 90% actionable advice and 10% soft recommendation to achieve 40%+ reply rates.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs hover:border-emerald-500/50 hover:shadow-md dark:border-white/10 dark:bg-white/[0.03] transition-all">
                <div className="flex size-10 items-center justify-center rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400">
                  <Zap className="size-5" />
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900 dark:text-white">5. Real-Time Alerting</h3>
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Speed-to-lead is everything. Qualified leads are pushed directly to your Telegram, Slack, or Discord within 3 minutes of posting.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs hover:border-emerald-500/50 hover:shadow-md dark:border-white/10 dark:bg-white/[0.03] transition-all">
                <div className="flex size-10 items-center justify-center rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
                  <Mail className="size-5" />
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900 dark:text-white">6. 1-Click Pipeline Dispatch</h3>
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Choose between 1-click human approval or automated dispatch via Resend/Smartlead. Inbound replies update lead status in real time.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* COMPARISON MATRIX (Traditional Scraping vs Scout Intent) */}
        <section id="comparison" className="mx-auto max-w-7xl px-6 py-24">
          <div className="text-center">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">The Modern Edge</span>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
              Why High-Growth Teams Are Ditching Apollo & ZoomInfo
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-slate-600 dark:text-slate-400">
              Static lead databases sell the same stale lists to 1,000 competitors. Scout uncovers fresh buyers at the exact moment they need help.
            </p>
          </div>

          <div className="mt-12 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg dark:border-white/10 dark:bg-[#0C111D] transition-colors duration-200">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-white/[0.02]">
                  <th className="p-4 sm:p-5 font-semibold text-slate-600 dark:text-slate-400">Feature / Capability</th>
                  <th className="p-4 sm:p-5 font-semibold text-slate-500 dark:text-slate-400">Traditional Scrapers (Apollo, ZoomInfo)</th>
                  <th className="p-4 sm:p-5 font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/5">Scout Intent Radar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                {COMPARISON_ROWS.map((row, idx) => (
                  <tr key={idx} className="transition-colors hover:bg-slate-50/50 dark:hover:bg-white/[0.02]">
                    <td className="p-4 sm:p-5 font-semibold text-slate-900 dark:text-white">{row.feature}</td>
                    <td className="p-4 sm:p-5 text-slate-500 dark:text-slate-400">{row.traditional}</td>
                    <td className="p-4 sm:p-5 font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-500/5">
                      {row.scout}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* INTEGRATIONS & MARKETPLACE RIBBON */}
        <section id="marketplace" className="border-t border-slate-200 bg-slate-50/60 py-20 dark:border-white/10 dark:bg-white/[0.02] transition-colors duration-200">
          <div className="mx-auto max-w-7xl px-6 text-center">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Connected Ecosystem</span>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
              Connects Directly With Your Existing Sales Stack
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-xs text-slate-600 dark:text-slate-400">
              One-click authentication into your favorite alert channels, cold email dispatchers, and CRM platforms.
            </p>

            <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-8">
              {[
                { name: "Telegram", logo: TelegramLogo, role: "Instant Alerts" },
                { name: "Slack", logo: SlackLogo, role: "Team Channels" },
                { name: "Discord", logo: DiscordLogo, role: "Community Webhook" },
                { name: "Resend", logo: ResendLogo, role: "Transactional / Cold" },
                { name: "SendGrid", logo: SendGridLogo, role: "High-Volume Email" },
                { name: "Smartlead", logo: SmartleadLogo, role: "Multi-Inbox Outbound" },
                { name: "Instantly", logo: InstantlyLogo, role: "Scale Sequencer" },
                { name: "HubSpot", logo: HubSpotLogo, role: "Enterprise CRM" },
              ].map((item) => {
                const LogoComponent = item.logo;
                return (
                  <div
                    key={item.name}
                    className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-white/10 dark:bg-white/5 transition-all hover:border-emerald-500/50"
                  >
                    <LogoComponent className="size-8" />
                    <span className="mt-2 text-xs font-semibold text-slate-800 dark:text-slate-200">{item.name}</span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">{item.role}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* PRICING SECTION */}
        <section id="pricing" className="mx-auto max-w-7xl px-6 py-24">
          <div className="text-center">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Predictable Investment</span>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
              Simple, Transparent Pricing
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-slate-600 dark:text-slate-400">
              Start finding leads completely free today. Upgrade when you need continuous 24/7 radar scans.
            </p>

            {/* Monthly / Annual Toggle */}
            <div className="mt-8 flex items-center justify-center gap-3">
              <span className={cn("text-xs font-medium", !annualBilling ? "text-slate-900 dark:text-white font-bold" : "text-slate-500")}>
                Monthly
              </span>
              <button
                type="button"
                onClick={() => setAnnualBilling(!annualBilling)}
                className="relative inline-flex h-6 w-11 items-center rounded-full bg-slate-300 dark:bg-white/20 transition-colors focus:outline-hidden cursor-pointer"
              >
                <span
                  className={cn(
                    "inline-block size-4 transform rounded-full bg-white transition-transform",
                    annualBilling ? "translate-x-6 bg-emerald-500" : "translate-x-1"
                  )}
                />
              </button>
              <span className={cn("text-xs font-medium", annualBilling ? "text-slate-900 dark:text-white font-bold" : "text-slate-500")}>
                Annual <span className="text-emerald-600 dark:text-emerald-400 font-bold">(Save 20%)</span>
              </span>
            </div>
          </div>

          <div className="mx-auto mt-12 grid max-w-4xl grid-cols-1 gap-8 md:grid-cols-2">
            {/* Free Tier */}
            <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-8 shadow-sm dark:border-white/10 dark:bg-[#0C111D] transition-colors duration-200">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Free Starter</h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">For indie founders & early testing</p>
              <div className="mt-6 flex items-baseline gap-1">
                <span className="text-4xl font-extrabold text-slate-900 dark:text-white">$0</span>
                <span className="text-xs text-slate-500">/ forever</span>
              </div>

              <ul className="mt-6 space-y-3 text-xs text-slate-600 dark:text-slate-300 flex-1">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-emerald-500 shrink-0" /> 2 manual intent searches per day
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-emerald-500 shrink-0" /> 5 qualified leads per search
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-emerald-500 shrink-0" /> Reddit, X, and Hacker News listening
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-emerald-500 shrink-0" /> 90/10 AI outreach ghostwriter
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-emerald-500 shrink-0" /> CSV & JSON export
                </li>
              </ul>

              <Link
                href="/sign-up"
                className="mt-8 block rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-center text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
              >
                Get Started Free
              </Link>
            </div>

            {/* Pro Tier */}
            <div className="relative flex flex-col rounded-2xl border-2 border-emerald-500 bg-white p-8 shadow-xl shadow-emerald-500/10 dark:bg-[#0C111D] transition-colors duration-200">
              <div className="absolute -top-3 right-6 rounded-full bg-emerald-500 px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-black">
                Most Popular
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Pro Radar</h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">For scaling agencies and B2B SaaS teams</p>
              <div className="mt-6 flex items-baseline gap-1">
                <span className="text-4xl font-extrabold text-slate-900 dark:text-white">
                  ${annualBilling ? "39" : "49"}
                </span>
                <span className="text-xs text-slate-500">/ month</span>
              </div>

              <ul className="mt-6 space-y-3 text-xs text-slate-600 dark:text-slate-300 flex-1">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-emerald-500 shrink-0" /> 10 manual searches / day + 24/7 background radar
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-emerald-500 shrink-0" /> Up to 100 leads per run (unlimited safety cap)
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-emerald-500 shrink-0" /> Real-time Telegram, Slack & Discord webhook alerts
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-emerald-500 shrink-0" /> Automated Pipeline with 1-Click Dispatch
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-emerald-500 shrink-0" /> Inbound Reply Webhooks & status tracking
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-emerald-500 shrink-0" /> Custom cold email template engine
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-emerald-500 shrink-0" /> 1-click sync to Smartlead, Instantly & HubSpot
                </li>
              </ul>

              <Link
                href="/sign-up"
                className="mt-8 block rounded-xl bg-emerald-500 px-4 py-2.5 text-center text-xs font-semibold text-black transition-all hover:bg-emerald-400 hover:shadow-lg hover:shadow-emerald-500/25"
              >
                Upgrade to Pro Radar
              </Link>
            </div>
          </div>
        </section>

        {/* INTERACTIVE FAQ SECTION WITH LIVE GEMINI AI ASSISTANT */}
        <section id="faq" className="border-t border-slate-200 bg-slate-50/50 py-24 dark:border-white/10 dark:bg-white/[0.01] transition-colors duration-200">
          <InteractiveFaq />
        </section>

        {/* FINAL CONVERSION CALL TO ACTION */}
        <section className="mx-auto max-w-7xl px-6 py-20 text-center">
          <div className="rounded-3xl border border-emerald-500/30 bg-gradient-to-b from-emerald-500/10 via-emerald-500/5 to-transparent p-10 sm:p-16">
            <h2 className="mx-auto max-w-2xl text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-5xl">
              Ready to Catch Buyers at the Exact Moment They Need You?
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-sm text-slate-600 dark:text-slate-300">
              Join founders and sales teams turning social chatter into high-converting outbound pipelines today.
            </p>
            <div className="mt-8 flex justify-center">
              <Link
                href="/sign-up"
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-8 py-4 text-sm font-semibold text-black transition-all hover:bg-emerald-400 hover:shadow-xl hover:shadow-emerald-500/25 active:scale-95"
              >
                Launch Scout Free Now <ArrowRight className="size-4" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="border-t border-slate-200 bg-white py-12 dark:border-white/10 dark:bg-[#07090E] transition-colors duration-200">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-6 sm:flex-row">
          <div className="flex items-center gap-2.5">
            <div className="grid size-7 place-items-center rounded-lg bg-emerald-500 text-black">
              <Radar className="size-4" />
            </div>
            <span className="font-bold text-slate-900 dark:text-white">Scout</span>
            <span className="text-xs text-slate-500">© 2026 Scout AI Inc. All rights reserved.</span>
          </div>

          <div className="flex items-center gap-6 text-xs text-slate-500">
            <Link href="/terms" className="hover:text-slate-900 dark:hover:text-white">Terms</Link>
            <Link href="/privacy" className="hover:text-slate-900 dark:hover:text-white">Privacy</Link>
            <Link href="/security" className="hover:text-slate-900 dark:hover:text-white">Security</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
