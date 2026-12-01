"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  History,
  Mail,
  MessageSquareReply,
  Monitor,
  Send,
  Sparkles,
  XCircle,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { PlatformIcon, ScoreBadge, platformMeta } from "@/components/app/brand";
import { useLeadRun } from "@/components/app/lead-run-provider";
import { updateLeadStatusAction } from "@/app/actions/leads";
import {
  sendLeadOutreachAction,
  recordLeadReplyAction,
  getLeadOutreachAction,
  openPostInCloudComputerAction,
} from "@/app/actions/outreach";
import type { Lead, OutreachLog } from "@/db/schema";
import { cn } from "@/lib/utils";

const statusTone: Record<Lead["status"], string> = {
  new: "text-sky-300 bg-sky-400/10",
  contacted: "text-amber-300 bg-amber-400/10",
  replied: "text-primary bg-primary/10",
  ignored: "text-muted-foreground bg-secondary",
};
const statusLabel: Record<Lead["status"], string> = { new: "New", contacted: "Contacted", replied: "Replied", ignored: "Ignored" };

const displayName = (l: Lead) => l.personName || l.username || l.company || "Anonymous";

function getDeanonTrail(l: Lead): string | null {
  if (l.drafts?.deanonTrail) return l.drafts.deanonTrail;
  if (!l.username) return null;
  const isReddit = l.platform === "reddit" || l.username.startsWith("u/");
  const handle = isReddit ? (l.username.startsWith("u/") ? l.username : `u/${l.username}`) : (l.username.startsWith("@") ? l.username : `@${l.username}`);
  const name = l.personName?.trim();
  const role = l.role?.trim();
  const company = l.company?.trim() || l.companyDomain;
  let persona: string | null = null;
  if (name && role && company) persona = `${name} (${role} @ ${company})`;
  else if (name && role) persona = `${name} (${role})`;
  else if (name && company) persona = `${name} (@ ${company})`;
  else if (name) persona = name;
  else if (role && company) persona = `${role} @ ${company}`;

  if (!persona && !l.email) return null;
  const parts = [handle];
  if (persona) parts.push(persona);
  if (l.email) parts.push(l.email);
  return parts.length >= 2 ? parts.join(" → ") : null;
}

export function LeadsList({ leads, businessId }: { leads: Lead[]; businessId?: string }) {
  const router = useRouter();
  const { dataVersion } = useLeadRun();
  const [openId, setOpenId] = useState<string | null>(null);
  const open = leads.find((l) => l.id === openId) ?? null;

  // New leads arrive while a run is going — refresh the server-rendered list.
  useEffect(() => {
    if (dataVersion) router.refresh();
  }, [dataVersion, router]);

  function downloadExport(format: "csv" | "json") {
    if (!businessId) return;
    const url = `/api/leads/export?format=${format}&businessId=${encodeURIComponent(businessId)}`;
    const a = document.createElement("a");
    a.href = url;
    a.download = `radarops-leads.${format}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  return (
    <>
      {businessId && leads.length > 0 && (
        <div className="flex justify-end gap-2 pb-3">
          <div className="flex items-center gap-1 rounded-md border bg-background p-0.5">
            <button
              type="button"
              onClick={() => downloadExport("csv")}
              className="flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <Download className="size-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => downloadExport("json")}
              className="flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <Download className="size-3.5" />
              Export JSON
            </button>
          </div>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="px-4 py-3 font-medium">Lead</th>
              <th className="px-4 py-3 font-medium">Why picked</th>
              <th className="px-4 py-3 font-medium">Fit</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="hidden px-4 py-3 font-medium xl:table-cell">Email</th>
            </tr>
          </thead>
          <tbody>
            {leads.map((l) => (
              <tr
                key={l.id}
                onClick={() => setOpenId(l.id)}
                className="cursor-pointer border-b border-border/60 transition-colors last:border-0 hover:bg-secondary/40"
              >
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <PlatformIcon platform={l.platform} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="max-w-48 truncate font-medium">{displayName(l)}</p>
                        {getDeanonTrail(l) && (
                          <span
                            title={getDeanonTrail(l) ?? undefined}
                            className="inline-flex items-center gap-0.5 rounded bg-primary/10 px-1 py-0.5 text-[10px] font-medium text-primary shrink-0"
                          >
                            <Sparkles className="size-2.5" /> De-anonymized
                          </span>
                        )}
                      </div>
                      <p className="max-w-48 truncate text-xs text-muted-foreground">
                        {[l.role, l.company].filter(Boolean).join(" · ") || platformMeta[l.platform]?.label}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="max-w-80 px-4 py-3 text-muted-foreground">
                  <p className="line-clamp-2">{l.reason}</p>
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <ScoreBadge score={l.score} />
                </td>
                <td className="px-4 py-3">
                  <span className={cn("rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap", statusTone[l.status])}>
                    {statusLabel[l.status]}
                  </span>
                </td>
                <td className="hidden px-4 py-3 xl:table-cell">
                  {l.email ? (
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
                      <Mail className="size-3.5" />
                      {l.email}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={!!open} onOpenChange={(v) => !v && setOpenId(null)}>
        {open && <LeadDetail lead={open} />}
      </Dialog>
    </>
  );
}

function LeadDetail({ lead }: { lead: Lead }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState(lead.status);
  const [sendingOutreach, setSendingOutreach] = useState(false);
  const [recordingReply, setRecordingReply] = useState(false);
  const [outreachMessage, setOutreachMessage] = useState<{ success: boolean; text: string } | null>(null);

  const [logs, setLogs] = useState<OutreachLog[]>([]);
  const [loadedLeadId, setLoadedLeadId] = useState<string | null>(null);
  const [computerLoading, setComputerLoading] = useState(false);
  const [copilotPreviewUrl, setCopilotPreviewUrl] = useState<string | null>(null);

  const loadingLogs = loadedLeadId !== lead.id;

  useEffect(() => {
    let active = true;
    getLeadOutreachAction(lead.id)
      .then((res) => {
        if (active && res.logs) {
          setLogs(res.logs);
          setLoadedLeadId(lead.id);
        }
      })
      .catch(() => {
        if (active) setLoadedLeadId(lead.id);
      });
    return () => {
      active = false;
    };
  }, [lead.id]);

  const changeStatus = (next: Lead["status"]) => {
    setStatus(next);
    startTransition(async () => {
      const res = await updateLeadStatusAction(lead.id, next);
      if ("error" in res) setStatus(lead.status);
      router.refresh();
    });
  };

  const handleSendEmail = async () => {
    setSendingOutreach(true);
    setOutreachMessage(null);
    try {
      const res = await sendLeadOutreachAction(lead.id);
      if (res.success) {
        setStatus("contacted");
        setOutreachMessage({ success: true, text: "Email dispatched successfully!" });
        const refreshed = await getLeadOutreachAction(lead.id);
        if (refreshed.logs) setLogs(refreshed.logs);
        router.refresh();
      } else {
        setOutreachMessage({ success: false, text: res.error || "Failed to dispatch email" });
      }
    } catch (err) {
      setOutreachMessage({ success: false, text: (err as Error).message });
    } finally {
      setSendingOutreach(false);
    }
  };

  const handleRecordReply = async () => {
    setRecordingReply(true);
    setOutreachMessage(null);
    try {
      const res = await recordLeadReplyAction(
        lead.id,
        "Thanks for reaching out! Would love to compare notes and learn more."
      );
      if (res.success) {
        setStatus("replied");
        setOutreachMessage({
          success: true,
          text: "Inbound reply registered! Real-time alerts dispatched to your channels.",
        });
        const refreshed = await getLeadOutreachAction(lead.id);
        if (refreshed.logs) setLogs(refreshed.logs);
        router.refresh();
      } else {
        setOutreachMessage({ success: false, text: res.error || "Failed to record reply" });
      }
    } catch (err) {
      setOutreachMessage({ success: false, text: (err as Error).message });
    } finally {
      setRecordingReply(false);
    }
  };

  const handleOpenInCloudComputer = async () => {
    setComputerLoading(true);
    try {
      const res = await openPostInCloudComputerAction(lead.id);
      if (res.success && res.previewUrl) {
        setCopilotPreviewUrl(res.previewUrl);
        const draftToCopy = lead.drafts?.replyComment || lead.drafts?.directMessage;
        if (draftToCopy) {
          await navigator.clipboard?.writeText(draftToCopy);
        }
      } else {
        setOutreachMessage({ success: false, text: res.error || "Could not launch Cloud Computer Co-Pilot" });
      }
    } catch (err) {
      setOutreachMessage({ success: false, text: (err as Error).message });
    } finally {
      setComputerLoading(false);
    }
  };

  return (
    <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
      <DialogHeader>
        <div className="flex items-center gap-3">
          <PlatformIcon platform={lead.platform} size="lg" />
          <div className="min-w-0">
            <DialogTitle className="truncate">{displayName(lead)}</DialogTitle>
            <DialogDescription className="truncate">
              {[lead.role, lead.company, lead.location].filter(Boolean).join(" · ") || platformMeta[lead.platform]?.label}
              {lead.postedAt && ` · ${formatDistanceToNow(new Date(lead.postedAt), { addSuffix: true })}`}
            </DialogDescription>
          </div>
          <span className="ml-auto">
            <ScoreBadge score={lead.score} />
          </span>
        </div>
      </DialogHeader>

      <div className="space-y-4">
        <p className="text-sm">{lead.reason}</p>
        {lead.postExcerpt && (
          <blockquote className="border-l-2 pl-3 text-sm text-muted-foreground italic">{lead.postExcerpt}</blockquote>
        )}

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <a href={lead.postUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
            Open post <ExternalLink className="size-3" />
          </a>
          {lead.profileUrl && (
            <a href={lead.profileUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
              Profile <ExternalLink className="size-3" />
            </a>
          )}
          {["reddit", "x", "linkedin", "bluesky", "github"].includes(lead.platform) && (
            <button
              type="button"
              onClick={handleOpenInCloudComputer}
              disabled={computerLoading}
              className="inline-flex items-center gap-1 rounded bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary hover:bg-primary/20 transition-colors disabled:opacity-50"
            >
              <Monitor className="size-3" />
              {computerLoading ? "Launching Desktop..." : "Open in Cloud Computer"}
            </button>
          )}
          <span className="text-muted-foreground">
            Intent {lead.intentScore} · Fit {lead.fitScore}
          </span>
          <span className="ml-auto inline-flex items-center gap-2">
            <span className="text-muted-foreground">Status</span>
            <NativeSelect
              size="sm"
              value={status}
              disabled={pending}
              onChange={(e) => changeStatus(e.target.value as Lead["status"])}
            >
              {Object.entries(statusLabel).map(([value, label]) => (
                <NativeSelectOption key={value} value={value}>
                  {label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </span>
        </div>

        {getDeanonTrail(lead) && (
          <div className="flex items-start gap-2 rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-xs">
            <Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary" />
            <div>
              <span className="font-semibold text-primary">De-Anonymized Lead: </span>
              <span className="font-mono text-muted-foreground">{getDeanonTrail(lead)}</span>
            </div>
          </div>
        )}

        {lead.email && (
          <p className="inline-flex items-center gap-1.5 font-mono text-xs">
            <Mail className="size-3.5 text-muted-foreground" /> {lead.email}
            <span className="font-sans text-muted-foreground">
              ({lead.emailSource === "post" ? "from their post" : lead.emailSource === "hunter" ? "Hunter.io" : "company website"}
              {lead.emailConfidence != null && ` · ${lead.emailConfidence}% confidence`})
            </span>
          </p>
        )}

        {lead.drafts ? (
          <div className="space-y-3">
            {lead.drafts.safetyTip && (
              <div className="flex items-start gap-2 rounded-md border border-yellow-500/30 bg-yellow-500/10 px-3 py-2 text-xs text-yellow-700 dark:text-yellow-400">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                <span>
                  <strong>Community Safety Tip:</strong> {lead.drafts.safetyTip}
                </span>
              </div>
            )}
            <Draft label="Reply comment" text={lead.drafts.replyComment} />
            <Draft label="Direct message" text={lead.drafts.directMessage} />
            {lead.drafts.coldEmail && (
              <div className="space-y-2">
                <Draft label="Cold email" text={`Subject: ${lead.drafts.coldEmail.subject}\n\n${lead.drafts.coldEmail.body}`} />
                {lead.email && (
                  <div className="flex flex-col gap-1.5 rounded-lg border border-primary/20 bg-primary/5 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs">
                        <span className="font-medium text-foreground">Pipeline Action: </span>
                        <span className="text-muted-foreground">Direct Outreach to {lead.email}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {status === "contacted" && (
                          <button
                            type="button"
                            onClick={handleRecordReply}
                            disabled={recordingReply}
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-xs font-medium text-emerald-500 transition-colors hover:bg-emerald-500/20 disabled:opacity-50"
                          >
                            <MessageSquareReply className="size-3" />
                            {recordingReply ? "Alerting..." : "Simulate Inbound Reply"}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleSendEmail}
                          disabled={sendingOutreach || status === "contacted" || status === "replied"}
                          className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
                        >
                          <Send className="size-3" />
                          {sendingOutreach
                            ? "Sending..."
                            : status === "replied"
                              ? "Replied 🔥"
                              : status === "contacted"
                                ? "Sent / Contacted"
                                : "Approve & Send Email"}
                        </button>
                      </div>
                    </div>
                    {outreachMessage && (
                      <p className={cn("text-xs font-medium", outreachMessage.success ? "text-emerald-500" : "text-destructive")}>
                        {outreachMessage.text}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
            <p className="text-xs text-muted-foreground">RadarOps never posts for you — copy a draft, edit it, and post it yourself.</p>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">No drafts for this lead yet.</p>
        )}

        {/* Outreach Audit Trail & Activity Timeline */}
        <div className="space-y-2 rounded-lg border bg-secondary/15 p-3.5 text-xs">
          <div className="flex items-center justify-between border-b pb-2">
            <span className="flex items-center gap-1.5 font-semibold text-foreground">
              <History className="size-3.5 text-primary" />
              Outreach Audit Trail & Activity Log
            </span>
            <span className="text-[11px] text-muted-foreground">
              {loadingLogs ? "Loading activity..." : `${logs.length} ${logs.length === 1 ? "record" : "records"}`}
            </span>
          </div>

          {loadingLogs ? (
            <div className="py-2 text-center text-[11px] text-muted-foreground">Fetching outreach logs...</div>
          ) : logs.length === 0 ? (
            <p className="py-1 text-[11px] text-muted-foreground">
              No outreach has been dispatched to this prospect yet. Use the buttons above or an active pipeline to initiate contact.
            </p>
          ) : (
            <div className="space-y-2.5 pt-1">
              {logs.map((log) => (
                <div key={log.id} className="relative flex items-start gap-2.5 rounded-md border bg-background/60 p-2.5">
                  <div className="mt-0.5 grid size-5 place-items-center rounded-full bg-primary/10 text-primary shrink-0">
                    {log.status === "replied" ? (
                      <CheckCircle2 className="size-3 text-emerald-500" />
                    ) : log.status === "failed" ? (
                      <XCircle className="size-3 text-destructive" />
                    ) : (
                      <Clock className="size-3" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-medium text-foreground">
                        <span className="capitalize">{log.channel} Outreach</span>
                        <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground">
                          Step {log.step || 1}
                        </span>
                      </div>
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
                          log.status === "replied"
                            ? "bg-emerald-500/10 text-emerald-500"
                            : log.status === "sent"
                              ? "bg-amber-500/10 text-amber-500"
                              : log.status === "failed"
                                ? "bg-destructive/10 text-destructive"
                                : "bg-secondary text-muted-foreground"
                        )}
                      >
                        {log.status === "replied" ? "Replied 🔥" : log.status}
                      </span>
                    </div>

                    {log.subject && (
                      <p className="truncate text-muted-foreground">
                        <span className="font-semibold text-foreground/80">Subject:</span> {log.subject}
                      </p>
                    )}

                    {log.recipient && (
                      <p className="font-mono text-[11px] text-muted-foreground truncate">
                        To: {log.recipient}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[10px] text-muted-foreground">
                      {log.sentAt && (
                        <span>Sent {formatDistanceToNow(new Date(log.sentAt), { addSuffix: true })}</span>
                      )}
                      {log.repliedAt && (
                        <span className="font-medium text-emerald-500">
                          · Replied {formatDistanceToNow(new Date(log.repliedAt), { addSuffix: true })}
                        </span>
                      )}
                      {log.errorMessage && (
                        <span className="text-destructive font-medium">· Error: {log.errorMessage}</span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Cloud Computer Social Co-Pilot Stream Modal */}
      <Dialog open={!!copilotPreviewUrl} onOpenChange={(v) => !v && setCopilotPreviewUrl(null)}>
        <DialogContent className="flex h-[82vh] max-w-4xl flex-col p-4">
          <DialogHeader className="pb-2">
            <DialogTitle className="flex items-center gap-2 text-sm font-semibold">
              <Monitor className="size-4 text-primary" />
              Cloud Computer Social Co-Pilot — {displayName(lead)}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Live secure desktop session navigating directly to {lead.postUrl}. Your 90/10 outreach draft has been automatically copied to your clipboard — paste and submit with 1 click!
            </DialogDescription>
          </DialogHeader>
          <div className="relative flex-1 w-full overflow-hidden rounded-lg border bg-black">
            {copilotPreviewUrl && (
              <iframe
                src={copilotPreviewUrl}
                title="Cloud Computer Co-Pilot Stream"
                className="size-full border-0"
                allow="clipboard-read; clipboard-write; fullscreen"
              />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </DialogContent>
  );
}

function Draft({ label, text }: { label: string; text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-lg border bg-background/40">
      <div className="flex items-center justify-between border-b px-3 py-1.5">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(text).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            });
          }}
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-secondary hover:text-foreground"
        >
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <p className="px-3 py-2 text-sm whitespace-pre-wrap">{text}</p>
    </div>
  );
}
