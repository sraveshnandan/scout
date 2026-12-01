"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  Check,
  Clock,
  FileText,
  Mail,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  Shield,
  Sparkles,
  Trash2,
  TrendingUp,
  Workflow,
  Zap,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import {
  savePipelineAction,
  deletePipelineAction,
  getPipelineMetricsAction,
  triggerPipelineDripAction,
  type PipelineMetrics,
} from "@/app/actions/pipelines";
import type { Pipeline } from "@/db/schema";

export function PipelineManager({
  businessId,
  initialPipelines,
}: {
  businessId: string;
  initialPipelines: Pipeline[];
}) {
  const router = useRouter();
  const [openModal, setOpenModal] = useState(false);
  const [editingPipeline, setEditingPipeline] = useState<Pipeline | null>(null);
  const [, startTransition] = useTransition();

  const [metrics, setMetrics] = useState<Record<string, PipelineMetrics>>({});
  const [summary, setSummary] = useState({ totalSent: 0, totalReplied: 0, avgReplyRate: 0 });
  const [runningDrip, setRunningDrip] = useState(false);

  useEffect(() => {
    let active = true;
    getPipelineMetricsAction(businessId).then((res) => {
      if (active) {
        if (res.metrics) setMetrics(res.metrics);
        if (res.summary) setSummary(res.summary);
      }
    });
    return () => {
      active = false;
    };
  }, [businessId]);

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this pipeline?")) return;
    try {
      const res = await deletePipelineAction(id);
      if (res.success) {
        toast.add({ type: "success", title: "Pipeline deleted" });
        startTransition(() => router.refresh());
      } else {
        toast.add({ type: "error", title: res.error || "Failed to delete" });
      }
    } catch (err) {
      toast.add({ type: "error", title: (err as Error).message });
    }
  };

  const handleToggle = async (pipeline: Pipeline) => {
    try {
      const res = await savePipelineAction({
        id: pipeline.id,
        businessId,
        name: pipeline.name,
        enabled: !pipeline.enabled,
        minScore: pipeline.minScore,
        mode: pipeline.mode as "human_in_loop" | "autopilot",
        channels: pipeline.channels,
        emailSubjectTemplate: pipeline.emailSubjectTemplate,
        emailBodyTemplate: pipeline.emailBodyTemplate,
        followUpEnabled: pipeline.followUpEnabled,
        followUpDelayDays: pipeline.followUpDelayDays,
        followUpSubjectTemplate: pipeline.followUpSubjectTemplate,
        followUpBodyTemplate: pipeline.followUpBodyTemplate,
      });

      if (res.success) {
        toast.add({
          type: "success",
          title: `Pipeline ${!pipeline.enabled ? "activated" : "paused"}`,
        });
        startTransition(() => router.refresh());
      }
    } catch (err) {
      toast.add({ type: "error", title: (err as Error).message });
    }
  };

  const handleRunDrip = async () => {
    setRunningDrip(true);
    try {
      const res = await triggerPipelineDripAction(businessId);
      if (res.success && res.result) {
        toast.add({
          type: "success",
          title: `Drip check complete! Dispatched ${res.result.sent} follow-up email(s) (${res.result.skipped} skipped/replied).`,
        });
        const ref = await getPipelineMetricsAction(businessId);
        if (ref.metrics) setMetrics(ref.metrics);
        if (ref.summary) setSummary(ref.summary);
      } else {
        toast.add({ type: "error", title: res.error || "Failed to run drip check" });
      }
    } catch (err) {
      toast.add({ type: "error", title: (err as Error).message });
    } finally {
      setRunningDrip(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Automated Outreach Pipelines</h2>
          <p className="text-xs text-muted-foreground">
            Configure end-to-end triggers to alert your team, draft outreach, or automatically contact qualified buyers.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRunDrip}
            disabled={runningDrip}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border bg-background px-3 py-2 text-xs font-medium text-foreground hover:bg-secondary transition-colors disabled:opacity-50"
            title="Checks for prospects awaiting a Day 3 follow-up"
          >
            <RefreshCw className={`size-3.5 ${runningDrip ? "animate-spin text-primary" : "text-muted-foreground"}`} />
            {runningDrip ? "Running Drip..." : "Run Drip Check"}
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingPipeline(null);
              setOpenModal(true);
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-medium text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="size-4" /> Create Pipeline
          </button>
        </div>
      </div>

      {/* Pipeline Funnel Performance Analytics Summary Bar */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex items-center gap-3 rounded-xl border bg-card p-4">
          <div className="grid size-9 place-items-center rounded-lg bg-primary/10 text-primary shrink-0">
            <Send className="size-4" />
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Total Outreached</p>
            <p className="text-lg font-bold tracking-tight text-foreground">{summary.totalSent} prospects</p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border bg-card p-4">
          <div className="grid size-9 place-items-center rounded-lg bg-emerald-500/10 text-emerald-500 shrink-0">
            <TrendingUp className="size-4" />
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Inbound Replies</p>
            <p className="text-lg font-bold tracking-tight text-emerald-500">{summary.totalReplied} responses</p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border bg-card p-4">
          <div className="grid size-9 place-items-center rounded-lg bg-amber-500/10 text-amber-500 shrink-0">
            <BarChart3 className="size-4" />
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Average Response Rate</p>
            <p className="text-lg font-bold tracking-tight text-amber-500">{summary.avgReplyRate}%</p>
          </div>
        </div>
      </div>

      {initialPipelines.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center">
          <Workflow className="mx-auto size-10 text-muted-foreground/60" />
          <h3 className="mt-3 text-sm font-semibold">No automated pipelines yet</h3>
          <p className="mx-auto mt-1 max-w-sm text-xs text-muted-foreground">
            Create an automated rule to instantly notify your team on Slack/Telegram or fire company emails when high-intent leads are found.
          </p>
          <button
            type="button"
            onClick={() => setOpenModal(true)}
            className="mt-4 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"
          >
            Create Your First Pipeline
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {initialPipelines.map((p) => (
            <div
              key={p.id}
              className="flex flex-col justify-between gap-4 rounded-xl border bg-card p-4 transition-all hover:border-border/80 sm:flex-row sm:items-center"
            >
              <div className="flex items-start gap-3">
                <div
                  className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg ${
                    p.enabled ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                  }`}
                >
                  <Workflow className="size-4" />
                </div>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-semibold text-foreground">{p.name}</h4>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                        p.enabled ? "bg-emerald-500/10 text-emerald-500" : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {p.enabled ? "Active" : "Paused"}
                    </span>
                    <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">
                      Min Score: {p.minScore}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                        p.mode === "autopilot"
                          ? "bg-amber-500/10 text-amber-500"
                          : "bg-blue-500/10 text-blue-500"
                      }`}
                    >
                      {p.mode === "autopilot" ? <Zap className="size-2.5" /> : <Shield className="size-2.5" />}
                      {p.mode === "autopilot" ? "Autonomous Auto-Pilot" : "Human-in-the-Loop"}
                    </span>
                    {p.channels.includes("email") && (
                      <span className="inline-flex items-center gap-1 rounded bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground">
                        {p.emailBodyTemplate ? (
                          <>
                            <FileText className="size-2.5 text-primary" /> Custom Template
                          </>
                        ) : (
                          <>
                            <Sparkles className="size-2.5 text-primary" /> AI 90/10 Draft
                          </>
                        )}
                      </span>
                    )}
                    {p.followUpEnabled && (
                      <span className="inline-flex items-center gap-1 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                        <Clock className="size-2.5" /> Step 2: {p.followUpDelayDays}d Drip
                      </span>
                    )}
                  </div>

                  {/* Funnel Metrics for Pipeline */}
                  <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                      <Send className="size-3 text-primary" />
                      {metrics[p.id]?.sentCount ?? 0} sent
                    </span>
                    <span className="text-muted-foreground/40">·</span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-500">
                      <TrendingUp className="size-3" />
                      {metrics[p.id]?.repliedCount ?? 0} replied
                    </span>
                    <span className="text-muted-foreground/40">·</span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-foreground">
                      <BarChart3 className="size-3 text-amber-500" />
                      {metrics[p.id]?.replyRate ?? 0}% rate
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground pt-0.5">
                    <span>Active channels:</span>
                    {p.channels.map((ch) => (
                      <span key={ch} className="rounded border bg-background px-2 py-0.5 text-[11px] font-medium text-foreground">
                        {ch === "telegram"
                          ? "Telegram"
                          : ch === "slack"
                            ? "Slack"
                            : ch === "discord"
                              ? "Discord"
                              : ch === "email"
                                ? "Company Email"
                                : ch}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 self-end sm:self-center">
                <button
                  type="button"
                  onClick={() => handleToggle(p)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    p.enabled
                      ? "border border-border bg-background hover:bg-secondary text-muted-foreground"
                      : "bg-primary text-primary-foreground hover:bg-primary/90"
                  }`}
                >
                  {p.enabled ? "Pause" : "Activate"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingPipeline(p);
                    setOpenModal(true);
                  }}
                  className="rounded-md border px-2.5 py-1 text-xs font-medium text-foreground hover:bg-secondary"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(p.id)}
                  className="rounded-md p-1.5 text-muted-foreground hover:text-destructive"
                  title="Delete pipeline"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {openModal && (
        <PipelineDialog
          businessId={businessId}
          pipeline={editingPipeline}
          onClose={() => {
            setOpenModal(false);
            setEditingPipeline(null);
          }}
          onSaved={() => {
            setOpenModal(false);
            setEditingPipeline(null);
            startTransition(() => router.refresh());
          }}
        />
      )}
    </div>
  );
}

function PipelineDialog({
  businessId,
  pipeline,
  onClose,
  onSaved,
}: {
  businessId: string;
  pipeline: Pipeline | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(pipeline?.name || "Hot Lead Outreach");
  const [minScore, setMinScore] = useState(pipeline?.minScore ?? 80);
  const [mode, setMode] = useState<"human_in_loop" | "autopilot">(
    (pipeline?.mode as "human_in_loop" | "autopilot") || "human_in_loop"
  );
  const [channels, setChannels] = useState<string[]>(
    pipeline?.channels || ["slack", "email"]
  );

  const [useCustomTemplate, setUseCustomTemplate] = useState<boolean>(
    Boolean(pipeline?.emailBodyTemplate && pipeline.emailBodyTemplate.trim().length > 0)
  );
  const [emailSubjectTemplate, setEmailSubjectTemplate] = useState(
    pipeline?.emailSubjectTemplate || "Quick question for {{first_name}} re: {{reason}}"
  );
  const [emailBodyTemplate, setEmailBodyTemplate] = useState(
    pipeline?.emailBodyTemplate ||
      "Hi {{first_name}},\n\nSaw your post regarding {{reason}} on {{platform}}.\n\nAt {{my_company}}, we have been solving similar challenges for teams. If you are open to comparing notes, would love to share a few frameworks that worked well for us.\n\nBest,\n{{my_company}}"
  );

  const [followUpEnabled, setFollowUpEnabled] = useState<boolean>(pipeline?.followUpEnabled ?? false);
  const [followUpDelayDays, setFollowUpDelayDays] = useState<number>(pipeline?.followUpDelayDays ?? 3);
  const [followUpSubjectTemplate, setFollowUpSubjectTemplate] = useState<string>(
    pipeline?.followUpSubjectTemplate || "Re: {{reason}}"
  );
  const [followUpBodyTemplate, setFollowUpBodyTemplate] = useState<string>(
    pipeline?.followUpBodyTemplate ||
      "Hi {{first_name}},\n\nChecking in on this to see if comparing notes around {{reason}} would be helpful for your team right now.\n\nNo worries either way!\n\nBest,\n{{my_company}}"
  );

  const [saving, setSaving] = useState(false);

  const toggleChannel = (ch: string) => {
    setChannels((prev) =>
      prev.includes(ch) ? prev.filter((c) => c !== ch) : [...prev, ch]
    );
  };

  const insertVariable = (varName: string) => {
    setEmailBodyTemplate((prev) => `${prev} {{${varName}}}`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await savePipelineAction({
        id: pipeline?.id,
        businessId,
        name,
        enabled: pipeline?.enabled ?? true,
        minScore,
        mode,
        channels,
        emailSubjectTemplate: useCustomTemplate ? emailSubjectTemplate : null,
        emailBodyTemplate: useCustomTemplate ? emailBodyTemplate : null,
        followUpEnabled,
        followUpDelayDays,
        followUpSubjectTemplate: followUpEnabled ? followUpSubjectTemplate : null,
        followUpBodyTemplate: followUpEnabled ? followUpBodyTemplate : null,
      });

      if (!res.success) {
        toast.add({ type: "error", title: res.error || "Failed to save pipeline" });
        setSaving(false);
        return;
      }

      toast.add({
        type: "success",
        title: pipeline ? "Pipeline updated" : "Pipeline created successfully!",
      });
      onSaved();
    } catch (err) {
      toast.add({ type: "error", title: (err as Error).message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Workflow className="size-5 text-primary" />
            {pipeline ? "Edit Outreach Pipeline" : "Create Automated Pipeline"}
          </DialogTitle>
          <DialogDescription className="text-xs">
            Trigger automated alerts, draft creation, and outreach actions whenever qualified leads are found.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">Pipeline Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. VIP Inbound Alert & Sequence"
              className="w-full rounded-md border bg-background px-3 py-2 text-xs outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">
              Qualification Trigger Score (Current: ≥ {minScore})
            </label>
            <input
              type="range"
              min="60"
              max="95"
              step="5"
              value={minScore}
              onChange={(e) => setMinScore(Number(e.target.value))}
              className="w-full accent-primary"
            />
            <div className="flex justify-between text-[11px] text-muted-foreground">
              <span>60 (Warm)</span>
              <span>80 (Recommended Hot Lead)</span>
              <span>95 (Ultra High Fit)</span>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-foreground">Execution Mode</label>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setMode("human_in_loop")}
                className={`flex flex-col gap-1 rounded-lg border p-3 text-left transition-colors ${
                  mode === "human_in_loop"
                    ? "border-primary bg-primary/5 text-primary"
                    : "border-border text-muted-foreground hover:bg-secondary/40"
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold text-xs">
                  <Shield className="size-3.5" /> Human-in-the-Loop
                </div>
                <span className="text-[11px] text-muted-foreground">
                  Agent drafts reply & queues for your 1-click review. Safest.
                </span>
              </button>

              <button
                type="button"
                onClick={() => setMode("autopilot")}
                className={`flex flex-col gap-1 rounded-lg border p-3 text-left transition-colors ${
                  mode === "autopilot"
                    ? "border-amber-500 bg-amber-500/5 text-amber-500"
                    : "border-border text-muted-foreground hover:bg-secondary/40"
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold text-xs">
                  <Zap className="size-3.5" /> Autonomous Auto-Pilot
                </div>
                <span className="text-[11px] text-muted-foreground">
                  Fires direct email & alert instantly with human-like jitter.
                </span>
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-foreground">Trigger Actions & Notification Channels</label>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {[
                { id: "telegram", label: "Telegram Alert", icon: Send },
                { id: "slack", label: "Slack Channel", icon: MessageSquare },
                { id: "discord", label: "Discord Ping", icon: Bell },
                { id: "email", label: "Company Cold Email", icon: Mail },
              ].map((item) => {
                const active = channels.includes(item.id);
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleChannel(item.id)}
                    className={`flex items-center gap-2 rounded-md border p-2 text-xs font-medium transition-colors ${
                      active ? "border-primary bg-primary/5 text-foreground" : "border-border text-muted-foreground hover:bg-secondary"
                    }`}
                  >
                    <Icon className="size-3.5 text-primary" />
                    <span>{item.label}</span>
                    {active && <Check className="ml-auto size-3 text-primary" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Email Outreach Template Configuration */}
          {channels.includes("email") && (
            <div className="space-y-3 rounded-lg border border-primary/20 bg-primary/5 p-3.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-foreground">Cold Email Copy Strategy</span>
                <div className="flex items-center gap-1 rounded-md border bg-background p-0.5">
                  <button
                    type="button"
                    onClick={() => setUseCustomTemplate(false)}
                    className={`rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                      !useCustomTemplate ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    AI 90/10 Draft
                  </button>
                  <button
                    type="button"
                    onClick={() => setUseCustomTemplate(true)}
                    className={`rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                      useCustomTemplate ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Custom Template
                  </button>
                </div>
              </div>

              {!useCustomTemplate ? (
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  RadarOps will automatically use the AI-generated 90/10 Help-First cold email draft generated specifically for each lead, tailored to their exact post context and subreddit safety rules.
                </p>
              ) : (
                <div className="space-y-3 pt-1">
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-foreground">Subject Line</label>
                    <input
                      type="text"
                      value={emailSubjectTemplate}
                      onChange={(e) => setEmailSubjectTemplate(e.target.value)}
                      placeholder="e.g. Quick question for {{first_name}}"
                      className="w-full rounded-md border bg-background px-3 py-1.5 text-xs outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-medium text-foreground">Email Body</label>
                      <span className="text-[10px] text-muted-foreground">Click pill to insert variable</span>
                    </div>
                    <div className="flex flex-wrap gap-1 pb-1">
                      {["first_name", "name", "company", "role", "platform", "reason", "my_company"].map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => insertVariable(v)}
                          className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground hover:bg-primary/20 hover:text-primary transition-colors"
                        >
                          +{`{{${v}}}`}
                        </button>
                      ))}
                    </div>
                    <textarea
                      rows={5}
                      value={emailBodyTemplate}
                      onChange={(e) => setEmailBodyTemplate(e.target.value)}
                      placeholder="Write your email body template with {{variables}}..."
                      className="w-full rounded-md border bg-background p-2.5 text-xs font-sans outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Step 2: Automated Follow-Up (Drip Engine) */}
          {channels.includes("email") && (
            <div className="space-y-3 rounded-lg border border-border bg-card p-3.5 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="size-4 text-primary" />
                  <div>
                    <span className="font-semibold text-foreground">Step 2: Automated Follow-Up (Drip)</span>
                    <p className="text-[11px] text-muted-foreground">Dispatches a follow-up bump if no reply is received.</p>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={followUpEnabled}
                    onChange={(e) => setFollowUpEnabled(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-8 h-4 bg-secondary peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3 after:w-3.5 after:transition-all peer-checked:bg-primary" />
                </label>
              </div>

              {followUpEnabled && (
                <div className="space-y-3 border-t pt-3">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <label className="font-medium text-foreground">Delay Before Follow-Up</label>
                      <span className="font-semibold text-primary">{followUpDelayDays} days</span>
                    </div>
                    <input
                      type="range"
                      min="1"
                      max="14"
                      step="1"
                      value={followUpDelayDays}
                      onChange={(e) => setFollowUpDelayDays(Number(e.target.value))}
                      className="w-full accent-primary"
                    />
                    <div className="flex justify-between text-[10px] text-muted-foreground">
                      <span>1 day</span>
                      <span>3 days (Recommended)</span>
                      <span>14 days</span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-foreground">Follow-Up Subject Line</label>
                    <input
                      type="text"
                      value={followUpSubjectTemplate}
                      onChange={(e) => setFollowUpSubjectTemplate(e.target.value)}
                      placeholder="e.g. Re: {{reason}}"
                      className="w-full rounded-md border bg-background px-3 py-1.5 text-xs outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-medium text-foreground">Follow-Up Body</label>
                      <div className="flex flex-wrap gap-1">
                        {["first_name", "company", "reason", "my_company"].map((v) => (
                          <button
                            key={v}
                            type="button"
                            onClick={() => setFollowUpBodyTemplate((prev) => `${prev} {{${v}}}`)}
                            className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground hover:bg-primary/20 hover:text-primary transition-colors"
                          >
                            +{`{{${v}}}`}
                          </button>
                        ))}
                      </div>
                    </div>
                    <textarea
                      rows={4}
                      value={followUpBodyTemplate}
                      onChange={(e) => setFollowUpBodyTemplate(e.target.value)}
                      placeholder="Write gentle follow-up template..."
                      className="w-full rounded-md border bg-background p-2.5 text-xs font-sans outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>

                  <p className="rounded bg-primary/5 p-2 text-[10px] text-muted-foreground">
                    🛡️ <strong>Anti-Spam Safety:</strong> If the prospect replies to Step 1, this follow-up is automatically and permanently canceled.
                  </p>
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-md border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"
            >
              {saving ? "Saving…" : pipeline ? "Update Pipeline" : "Create Pipeline"}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
