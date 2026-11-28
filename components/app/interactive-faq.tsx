"use client";

import { useState, useTransition } from "react";
import {
  ChevronDown,
  ChevronUp,
  Loader2,
  Send,
  Sparkles,
  CheckCircle2,
  RotateCcw,
  Bot,
} from "lucide-react";
import { askFaqQuestionAction } from "@/app/actions/faq";
import { cn } from "@/lib/utils";

interface FaqItem {
  q: string;
  a: string;
}

const DEFAULT_FAQ_ITEMS: FaqItem[] = [
  {
    q: "Where does Scout discover leads?",
    a: "Scout monitors public forums and communities where buyers openly discuss their challenges: Reddit (subreddits matching your niche), Hacker News (Ask HN, Show HN), X / Twitter, GitHub issues, and the open web.",
  },
  {
    q: "Will Scout get my social or email accounts banned?",
    a: "Never. Scout operates under strict Public Data & Read-Only Safety Rules: it never auto-posts, auto-comments, or auto-DMs on social platforms. For email, it strictly crafts 90/10 community-first outreach (90% helpful advice, 0% sales spam), protecting your domain reputation.",
  },
  {
    q: "How does the Automated Pipeline work?",
    a: "You define qualification criteria (e.g., Intent Score ≥ 80). When Scout discovers a matching lead, it can automatically notify your team on Telegram/Slack and either queue drafts for your 1-click approval (Human-in-the-Loop) or dispatch personalized cold emails via your connected Resend/SendGrid inbox (Auto-Pilot).",
  },
  {
    q: "What happens when a prospect replies to my outreach?",
    a: "Scout's Inbound Reply Engine detects responses via webhook, updates the lead status to 'Replied' across your dashboard, and fires an instant high-priority alert to your Telegram or Slack channel so your sales team can jump in immediately.",
  },
  {
    q: "Can I customize the cold email templates?",
    a: "Yes! Every pipeline allows you to either use the AI-generated 90/10 bespoke draft or write your own template using dynamic variables like {{first_name}}, {{company}}, {{reason}}, {{platform}}, and {{my_company}}.",
  },
];

const SUGGESTED_QUESTIONS = [
  "How does Scout protect my social accounts from bans?",
  "How do real-time Telegram and Slack alerts work?",
  "Can I use my own custom cold email templates?",
  "How does B2B de-anonymization find verified emails?",
];

export function InteractiveFaq() {
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [showAiAsker, setShowAiAsker] = useState(false);
  const [query, setQuery] = useState("");
  const [aiResponse, setAiResponse] = useState<{
    answer: string;
    topic: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleAsk = (questionToAsk?: string) => {
    const q = (questionToAsk ?? query).trim();
    if (!q) return;

    setError(null);
    setAiResponse(null);

    startTransition(async () => {
      const res = await askFaqQuestionAction(q);
      if (res.success && res.answer) {
        setAiResponse({
          answer: res.answer,
          topic: res.topic || "Scout Knowledge",
        });
      } else {
        setError(res.error || "Failed to get an answer. Please try again.");
      }
    });
  };

  const handleChipClick = (suggested: string) => {
    setQuery(suggested);
    setShowAiAsker(true);
    handleAsk(suggested);
  };

  return (
    <div className="mx-auto max-w-4xl px-6">
      <div className="text-center">
        <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
          Knowledge Base & Live AI Assistant
        </span>
        <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
          Frequently Asked Questions
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-xs text-slate-600 dark:text-slate-400">
          Explore common questions below or ask our live Gemini-powered AI agent anything about Scout.
        </p>

        {/* Live Question Toggle Button */}
        <div className="mt-6 flex justify-center">
          <button
            type="button"
            onClick={() => setShowAiAsker(!showAiAsker)}
            className={cn(
              "group inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold transition-all duration-200 cursor-pointer shadow-sm active:scale-95",
              showAiAsker
                ? "bg-slate-200 text-slate-900 dark:bg-white/10 dark:text-white"
                : "bg-gradient-to-r from-emerald-600 to-teal-600 text-white hover:from-emerald-500 hover:to-teal-500 shadow-emerald-500/20"
            )}
          >
            {showAiAsker ? (
              <>
                <RotateCcw className="size-3.5" /> Close AI Assistant
              </>
            ) : (
              <>
                <Sparkles className="size-3.5 text-amber-300 animate-pulse" />
                Ask Scout AI a Custom Question
                <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                  Live
                </span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Interactive AI Question Box (Expands when open) */}
      {showAiAsker && (
        <div className="mt-8 overflow-hidden rounded-2xl border border-emerald-500/30 bg-gradient-to-b from-emerald-500/5 via-slate-50 to-white p-6 shadow-xl dark:from-emerald-500/10 dark:via-[#0C111D] dark:to-[#0C111D] transition-all">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">
            <Bot className="size-4 text-emerald-500" />
            <span>Interactive Scout AI Co-Pilot</span>
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Ask any specific question about lead qualification, outreach safety, webhooks, or pricing.
          </p>

          {/* Input Field Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAsk();
            }}
            className="mt-4 flex flex-col gap-2 sm:flex-row"
          >
            <div className="relative flex-1">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g. Can Scout notify my team on Telegram when intent is ≥ 85%?"
                maxLength={300}
                className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 shadow-xs focus:border-emerald-500 focus:outline-hidden dark:border-white/15 dark:bg-white/5 dark:text-white dark:placeholder:text-slate-500"
              />
            </div>
            <button
              type="submit"
              disabled={isPending || !query.trim()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-semibold text-black transition-all hover:bg-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shadow-xs active:scale-95"
            >
              {isPending ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" /> Analyzing...
                </>
              ) : (
                <>
                  <Send className="size-3.5" /> Ask AI
                </>
              )}
            </button>
          </form>

          {/* Quick Click Question Chips */}
          <div className="mt-3 flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Suggestions:</span>
            {SUGGESTED_QUESTIONS.map((sug) => (
              <button
                key={sug}
                type="button"
                onClick={() => handleChipClick(sug)}
                className="rounded-lg border border-slate-200 bg-white/80 px-2.5 py-1 text-[11px] text-slate-600 hover:border-emerald-500/40 hover:text-emerald-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:text-white transition-colors cursor-pointer"
              >
                {sug}
              </button>
            ))}
          </div>

          {/* AI Response Display Card */}
          {aiResponse && (
            <div className="mt-5 rounded-xl border border-emerald-500/30 bg-white p-5 shadow-xs dark:bg-white/[0.04]">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="size-3 text-emerald-500" />
                  Verified Scout AI Answer · {aiResponse.topic}
                </span>
                <span className="font-mono text-[10px] text-slate-400">Gemini 3.8 Flash</span>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                {aiResponse.answer}
              </p>
            </div>
          )}

          {/* Error Message */}
          {error && (
            <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-400">
              {error}
            </div>
          )}
        </div>
      )}

      {/* Standard Curated FAQ Accordion */}
      <div className="mt-10 space-y-3">
        {DEFAULT_FAQ_ITEMS.map((item, idx) => (
          <div
            key={idx}
            className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs dark:border-white/10 dark:bg-white/[0.02] transition-colors duration-200"
          >
            <button
              type="button"
              onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
              className="flex w-full items-center justify-between p-4 text-left text-sm font-semibold text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors cursor-pointer"
            >
              <span>{item.q}</span>
              {openFaq === idx ? (
                <ChevronUp className="size-4 text-emerald-500 shrink-0" />
              ) : (
                <ChevronDown className="size-4 text-slate-400 shrink-0" />
              )}
            </button>
            {openFaq === idx && (
              <div className="border-t border-slate-100 dark:border-white/5 p-4 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {item.a}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
