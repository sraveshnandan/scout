"use client";

import { useState, useTransition, type FormEvent } from "react";
import { CheckCircle2, Plus, Send, Trash2, XCircle } from "lucide-react";
import { saveAlertAction, deleteAlertAction, testAlertAction } from "@/app/actions/alerts";
import { EmptyState, Section } from "@/components/app/page-placeholder";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import type { LeadAlert, WebhookType } from "@/db";
import { detectWebhookType } from "@/lib/alerts/shared";

type BusinessOption = { id: string; name: string };

function maskWebhook(url: string) {
  try {
    const u = new URL(url);
    const parts = u.pathname.split("/").filter(Boolean);
    if (parts.length > 2) {
      return `${u.origin}/${parts[0]}/.../${parts[parts.length - 1].slice(-6)}`;
    }
    return `${u.origin}${u.pathname.slice(0, 15)}...`;
  } catch {
    return url.slice(0, 25) + "...";
  }
}

export function AlertsManager({
  initialAlerts,
  businesses,
  activeBusinessId,
}: {
  initialAlerts: LeadAlert[];
  businesses: BusinessOption[];
  activeBusinessId: string | null;
}) {
  const [alerts, setAlerts] = useState<LeadAlert[]>(initialAlerts);
  const [editor, setEditor] = useState<{ alert?: LeadAlert } | null>(null);
  const [deleting, setDeleting] = useState<LeadAlert | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleSave(savedAlert: LeadAlert) {
    setAlerts((prev) => {
      const idx = prev.findIndex((a) => a.id === savedAlert.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = savedAlert;
        return copy;
      }
      return [...prev, savedAlert];
    });
  }

  function handleDelete(id: string) {
    setAlerts((prev) => prev.filter((a) => a.id !== id));
  }

  async function onToggleEnabled(alert: LeadAlert, enabled: boolean) {
    const res = await saveAlertAction({
      id: alert.id,
      webhookUrl: alert.webhookUrl,
      webhookType: alert.webhookType,
      minScore: alert.minScore,
      businessId: alert.businessId,
      notifyOnEmailFound: alert.notifyOnEmailFound,
      enabled,
    });
    if (res.success && res.alert) {
      handleSave(res.alert);
      toast.add({
        type: "success",
        title: enabled ? "Alert webhook enabled" : "Alert webhook paused",
      });
    } else {
      toast.add({
        type: "error",
        title: res.error || "Failed to update alert status",
      });
    }
  }

  async function onRunTest(url: string, type: WebhookType, alertId?: string) {
    if (alertId) setTestingId(alertId);
    try {
      const res = await testAlertAction(url, type);
      if (res.success) {
        toast.add({
          type: "success",
          title: "Test webhook delivered successfully!",
          description: `HTTP status: ${res.status ?? 200}`,
        });
      } else {
        toast.add({
          type: "error",
          title: "Test webhook failed",
          description: res.error,
        });
      }
    } catch {
      toast.add({
        type: "error",
        title: "Failed to deliver test alert",
      });
    } finally {
      if (alertId) setTestingId(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Section className="flex flex-col gap-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold">Active Speed-to-Lead Webhooks</h2>
            <p className="text-sm text-muted-foreground">
              When a buyer matches your intent criteria, RadarOps notifies your team in under 5 seconds.
            </p>
          </div>
          <Button onClick={() => setEditor({})}>
            <Plus className="mr-1.5 size-4" /> Add Webhook
          </Button>
        </div>

        {alerts.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
            <EmptyState
              message="No webhooks connected yet. Connect a Slack incoming webhook or Discord channel URL to get instant notifications when high-intent leads are found."
              className="min-h-20"
            />
            <Button variant="outline" size="sm" onClick={() => setEditor({})}>
              <Plus className="mr-1.5 size-4" /> Configure First Webhook
            </Button>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {alerts.map((alert) => {
              const biz = businesses.find((b) => b.id === alert.businessId);
              return (
                <div
                  key={alert.id}
                  className="flex flex-col justify-between rounded-lg border bg-card p-5 shadow-xs"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={alert.webhookType === "slack" ? "default" : alert.webhookType === "discord" ? "secondary" : "outline"}
                          className="capitalize"
                        >
                          {alert.webhookType}
                        </Badge>
                        <span className="text-xs font-medium text-muted-foreground">
                          {biz ? biz.name : "All Workspaces"}
                        </span>
                      </div>
                      <Switch
                        checked={alert.enabled}
                        onCheckedChange={(val) => onToggleEnabled(alert, val)}
                      />
                    </div>

                    <div className="mt-3">
                      <div className="font-mono text-xs text-foreground/80 break-all">
                        {maskWebhook(alert.webhookUrl)}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span className="inline-flex items-center rounded-md bg-primary/10 px-2 py-0.5 font-medium text-primary">
                          Score &ge; {alert.minScore}
                        </span>
                        {alert.notifyOnEmailFound && (
                          <span className="inline-flex items-center rounded-md bg-emerald-500/10 px-2 py-0.5 font-medium text-emerald-600 dark:text-emerald-400">
                            + Verified Emails
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t pt-4">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={testingId === alert.id || !alert.enabled}
                      onClick={() => onRunTest(alert.webhookUrl, alert.webhookType, alert.id)}
                    >
                      <Send className="mr-1.5 size-3.5" />
                      {testingId === alert.id ? "Sending..." : "Send Test"}
                    </Button>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setEditor({ alert })}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => setDeleting(alert)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Section>

      {/* Preview Card */}
      <Section className="p-6">
        <h3 className="text-sm font-semibold mb-2">Notification Format Preview</h3>
        <p className="text-xs text-muted-foreground mb-4">
          Example of what your sales and growth team receives in your Slack or Discord channel the moment an intent signal is qualified.
        </p>
        <div className="rounded-lg border bg-zinc-950 p-4 text-zinc-100 font-sans max-w-xl">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-2 mb-3">
            <span className="font-bold text-sm flex items-center gap-2">
              <span className="text-emerald-400">⚡ High Intent Lead Found</span> (94/100)
            </span>
            <span className="text-xs text-zinc-400 uppercase tracking-wider">Reddit / r/SaaS</span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs mb-3 text-zinc-300">
            <div><strong className="text-zinc-400">Author:</strong> Jordan Vance (@jvance_growth)</div>
            <div><strong className="text-zinc-400">Role:</strong> Head of Growth at SaaS Scale</div>
            <div><strong className="text-zinc-400">Email:</strong> <code className="text-emerald-300 font-mono">jordan@saasscale.com</code></div>
            <div><strong className="text-zinc-400">Intent Score:</strong> 94/100</div>
          </div>
          <div className="text-xs bg-zinc-900 border-l-2 border-emerald-500 p-2.5 rounded text-zinc-200 mb-3">
            &ldquo;Looking for an autonomous intent radar tool to catch prospects talking about analytics tools on Reddit and Twitter.&rdquo;
          </div>
          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] text-zinc-500">RadarOps Intent Radar &bull; Speed-to-lead &lt; 5s</span>
            <span className="inline-flex items-center text-xs font-medium text-blue-400 hover:underline">
              Open Thread & Reply &rarr;
            </span>
          </div>
        </div>
      </Section>

      {/* Add / Edit Dialog */}
      {editor && (
        <AlertEditorDialog
          alert={editor.alert}
          businesses={businesses}
          activeBusinessId={activeBusinessId}
          pending={pending}
          onClose={() => setEditor(null)}
          onSaved={(saved) => {
            handleSave(saved);
            setEditor(null);
            toast.add({
              type: "success",
              title: editor.alert ? "Webhook updated" : "Webhook configured",
            });
          }}
        />
      )}

      {/* Delete Confirmation Dialog */}
      {deleting && (
        <Dialog open onOpenChange={(open) => { if (!open && !pending) setDeleting(null); }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Delete Webhook Alert?</DialogTitle>
              <DialogDescription>
                You will no longer receive real-time notifications at {maskWebhook(deleting.webhookUrl)}.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" disabled={pending} onClick={() => setDeleting(null)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                disabled={pending}
                onClick={() => {
                  startTransition(async () => {
                    const res = await deleteAlertAction(deleting.id);
                    if (res.success) {
                      handleDelete(deleting.id);
                      setDeleting(null);
                      toast.add({
                        type: "success",
                        title: "Webhook deleted",
                      });
                    } else {
                      toast.add({
                        type: "error",
                        title: res.error || "Failed to delete webhook",
                      });
                    }
                  });
                }}
              >
                Delete Webhook
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function AlertEditorDialog({
  alert,
  businesses,
  activeBusinessId,
  pending,
  onClose,
  onSaved,
}: {
  alert?: LeadAlert;
  businesses: BusinessOption[];
  activeBusinessId: string | null;
  pending: boolean;
  onClose: () => void;
  onSaved: (alert: LeadAlert) => void;
}) {
  const [webhookUrl, setWebhookUrl] = useState(alert?.webhookUrl ?? "");
  const [webhookType, setWebhookType] = useState<WebhookType>(alert?.webhookType ?? "generic");
  const [businessId, setBusinessId] = useState<string | null>(alert ? alert.businessId : activeBusinessId);
  const [minScore, setMinScore] = useState<number>(alert?.minScore ?? 80);
  const [notifyOnEmailFound, setNotifyOnEmailFound] = useState(alert?.notifyOnEmailFound ?? true);
  const enabled = alert?.enabled ?? true;
  const [testStatus, setTestStatus] = useState<{ testing?: boolean; ok?: boolean; msg?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  function handleUrlChange(val: string) {
    setWebhookUrl(val);
    if (!alert) {
      const detected = detectWebhookType(val);
      setWebhookType(detected);
    }
  }

  async function handleTest() {
    if (!webhookUrl) {
      setError("Please enter a webhook URL first.");
      return;
    }
    setTestStatus({ testing: true });
    try {
      const res = await testAlertAction(webhookUrl, webhookType);
      if (res.success) {
        setTestStatus({ ok: true, msg: `Verified! Webhook responded with status ${res.status ?? 200}` });
      } else {
        setTestStatus({ ok: false, msg: res.error || "Failed to reach endpoint" });
      }
    } catch {
      setTestStatus({ ok: false, msg: "Network error during test." });
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await saveAlertAction({
      id: alert?.id,
      webhookUrl: webhookUrl.trim(),
      webhookType,
      businessId: businessId || null,
      minScore,
      notifyOnEmailFound,
      enabled,
    });
    if (res.success && res.alert) {
      onSaved(res.alert);
    } else {
      setError(res.error || "Failed to save webhook configuration");
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose(); }}>
      <DialogContent className="max-w-lg">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>{alert ? "Edit Alert Webhook" : "Connect New Alert Webhook"}</DialogTitle>
            <DialogDescription>
              Receive live speed-to-lead alerts whenever a high-intent prospect is discovered.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-4 py-4">
            {error && <p className="text-sm font-medium text-destructive">{error}</p>}

            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Webhook URL
              </label>
              <Input
                placeholder="https://hooks.slack.com/services/... or https://discord.com/api/webhooks/..."
                value={webhookUrl}
                onChange={(e) => handleUrlChange(e.target.value)}
                required
              />
              <p className="text-xs text-muted-foreground">
                Paste your Slack Incoming Webhook URL or Discord Channel Webhook.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Format
                </label>
                <select
                  value={webhookType}
                  onChange={(e) => setWebhookType(e.target.value as WebhookType)}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <option value="slack">Slack Block Kit</option>
                  <option value="discord">Discord Rich Embed</option>
                  <option value="generic">Generic JSON Webhook</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Workspace
                </label>
                <select
                  value={businessId ?? ""}
                  onChange={(e) => setBusinessId(e.target.value || null)}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <option value="">All Workspaces</option>
                  {businesses.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Min Score Threshold ({minScore}/100)
                </label>
                <span className="text-xs text-muted-foreground">
                  {minScore >= 80 ? "Hot Leads (Recommended)" : minScore >= 60 ? "Warm & Hot Leads" : "All Leads"}
                </span>
              </div>
              <input
                type="range"
                min="50"
                max="100"
                step="5"
                value={minScore}
                onChange={(e) => setMinScore(Number(e.target.value))}
                className="w-full accent-primary cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <div className="text-sm font-medium">Alert on Verified Email</div>
                <div className="text-xs text-muted-foreground">
                  Always trigger notification if an email is found, even if score &lt; {minScore}.
                </div>
              </div>
              <Switch
                checked={notifyOnEmailFound}
                onCheckedChange={setNotifyOnEmailFound}
              />
            </div>

            {/* Test Connection Button & Status */}
            <div className="rounded-lg bg-muted/50 p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-foreground">Verify Destination</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={testStatus?.testing || !webhookUrl}
                  onClick={handleTest}
                >
                  <Send className="mr-1.5 size-3.5" />
                  {testStatus?.testing ? "Testing..." : "Send Test Ping"}
                </Button>
              </div>
              {testStatus?.msg && (
                <div className="mt-2 flex items-center gap-1.5 text-xs">
                  {testStatus.ok ? (
                    <CheckCircle2 className="size-4 text-emerald-500" />
                  ) : (
                    <XCircle className="size-4 text-destructive" />
                  )}
                  <span className={testStatus.ok ? "text-emerald-600 dark:text-emerald-400" : "text-destructive"}>
                    {testStatus.msg}
                  </span>
                </div>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving..." : alert ? "Update Webhook" : "Save Webhook"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
