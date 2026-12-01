"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Plug,
  Trash2,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { saveIntegrationAction, deleteIntegrationAction, testIntegrationAction } from "@/app/actions/integrations";
import type { Integration } from "@/db/schema";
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

export type PluginDef = {
  provider: string;
  name: string;
  category: "alerts" | "inbox" | "crm" | "social";
  description: string;
  logo: React.ComponentType<{ className?: string }>;
  badge?: string;
  fields: Array<{
    key: string;
    label: string;
    placeholder: string;
    type?: string;
    helpText?: string;
  }>;
  connectionSteps: string[];
};

export const MARKETPLACE_PLUGINS: PluginDef[] = [
  {
    provider: "telegram",
    name: "Telegram Bot",
    category: "alerts",
    description: "Receive instant notifications for leads with score ≥ 80 directly in your Telegram chat or group.",
    logo: TelegramLogo,
    badge: "Instant Alerts",
    fields: [
      { key: "botToken", label: "Telegram Bot Token", placeholder: "123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ", helpText: "Get from @BotFather on Telegram" },
      { key: "chatId", label: "Chat ID", placeholder: "-100123456789 or 987654321", helpText: "Send /start to @userinfobot to get your Telegram ID." },
    ],
    connectionSteps: [
      "Open Telegram and message @BotFather.",
      "Send /newbot, give it a name and username ending in 'bot'.",
      "Copy the HTTP API token provided by BotFather into the 'Bot Token' field.",
      "Message @userinfobot and send /start to get your personal or group Chat ID.",
      "Click 'Test Connection' to verify delivery of a test alert.",
    ],
  },
  {
    provider: "slack",
    name: "Slack Incoming Webhooks",
    category: "alerts",
    description: "Broadcast hot leads into your team's #sales or #growth channel with interactive action buttons.",
    logo: SlackLogo,
    badge: "Team Sync",
    fields: [
      { key: "webhookUrl", label: "Slack Webhook URL", placeholder: "https://hooks.slack.com/services/T00/B00/XXXX", helpText: "Create in Slack App settings -> Incoming Webhooks" },
    ],
    connectionSteps: [
      "Go to api.slack.com/apps and create or select your Slack App.",
      "Click 'Incoming Webhooks' in the sidebar and toggle it ON.",
      "Click 'Add New Webhook to Workspace' and choose your target channel (e.g. #leads or #sales).",
      "Copy the generated Webhook URL and paste it here.",
      "Click 'Test Connection' to receive a rich test card in your Slack channel.",
    ],
  },
  {
    provider: "discord",
    name: "Discord Webhook",
    category: "alerts",
    description: "Post rich color-coded lead alerts into Discord server channels with intent scores.",
    logo: DiscordLogo,
    badge: "Community",
    fields: [
      { key: "webhookUrl", label: "Discord Webhook URL", placeholder: "https://discord.com/api/webhooks/123/XYZ", helpText: "Channel Settings -> Integrations -> Webhooks" },
    ],
    connectionSteps: [
      "Open your Discord Server and click the gear icon on your target channel.",
      "Select 'Integrations' -> 'Webhooks' -> 'New Webhook'.",
      "Name it 'RadarOps Alerts' and copy the Webhook URL.",
      "Paste the URL into the field below.",
      "Click 'Test Connection' to see the test embed appear in Discord.",
    ],
  },
  {
    provider: "resend",
    name: "Company Email (Resend)",
    category: "inbox",
    description: "Send personalized 90/10 cold emails from your verified business domain with deliverability tracking.",
    logo: ResendLogo,
    badge: "High Deliverability",
    fields: [
      { key: "apiKey", label: "Resend API Key", placeholder: "re_123456789...", type: "password", helpText: "Create in Resend Dashboard -> API Keys" },
      { key: "fromName", label: "Sender Name", placeholder: "Alex from FinScale" },
      { key: "fromEmail", label: "Sender Email (Verified Domain)", placeholder: "alex@finscale.io", helpText: "Must match a verified sending domain in Resend" },
    ],
    connectionSteps: [
      "Sign in to your Resend account at resend.com.",
      "Go to Domains and verify your company domain (add DKIM and SPF DNS records).",
      "Navigate to API Keys and create a key with 'Full Access' or 'Sending Access'.",
      "Paste your API key and sender email below, then save.",
    ],
  },
  {
    provider: "sendgrid",
    name: "Twilio SendGrid",
    category: "inbox",
    description: "High-volume transactional and cold outreach sending through Twilio SendGrid mail relay.",
    logo: SendGridLogo,
    badge: "Enterprise Email",
    fields: [
      { key: "apiKey", label: "SendGrid API Key", placeholder: "SG.123456...", type: "password", helpText: "Create in SendGrid Settings -> API Keys" },
      { key: "fromName", label: "Sender Name", placeholder: "Growth Team" },
      { key: "fromEmail", label: "Verified Sender Email", placeholder: "team@yourdomain.com" },
    ],
    connectionSteps: [
      "Sign in to app.sendgrid.com.",
      "Navigate to Settings -> API Keys -> Create API Key with 'Mail Send' permissions.",
      "Ensure your Sender Identity or Domain Authentication is verified in SendGrid.",
      "Paste the API key and verified from email below.",
    ],
  },
  {
    provider: "smartlead",
    name: "Smartlead.ai",
    category: "crm",
    description: "Automatically push qualified leads into your Smartlead cold email sequences with personalized snippets.",
    logo: SmartleadLogo,
    badge: "Sequencer",
    fields: [
      { key: "apiKey", label: "Smartlead API Key", placeholder: "sl_api_key_...", type: "password", helpText: "Find in Smartlead Profile Settings -> API Keys" },
      { key: "campaignId", label: "Default Campaign ID", placeholder: "12345", helpText: "ID from your campaign URL" },
    ],
    connectionSteps: [
      "Log in to your Smartlead.ai dashboard.",
      "Go to Settings -> Profile Settings -> API Key and copy your key.",
      "Create or open an outreach campaign and copy the Campaign ID from the URL.",
      "Save the credentials to enable 1-click sync from discovered leads.",
    ],
  },
  {
    provider: "instantly",
    name: "Instantly.ai",
    category: "crm",
    description: "Sync discovered prospects directly to Instantly campaigns with verified email addresses.",
    logo: InstantlyLogo,
    badge: "CRM",
    fields: [
      { key: "apiKey", label: "Instantly API Key", placeholder: "instantly_api_key...", type: "password", helpText: "Find in Instantly Settings -> Integrations -> API Key" },
      { key: "campaignId", label: "Default Campaign ID", placeholder: "67890", helpText: "ID from your campaign URL" },
    ],
    connectionSteps: [
      "Sign in to app.instantly.ai.",
      "Go to Settings -> Integrations -> API Keys and click 'Generate Key'.",
      "Copy your Campaign ID from your target Instantly cold email campaign.",
      "Paste both values below to enable automated pipeline syncing.",
    ],
  },
  {
    provider: "hubspot",
    name: "HubSpot CRM",
    category: "crm",
    description: "Push newly de-anonymized B2B buyer leads directly into HubSpot contacts and deals.",
    logo: HubSpotLogo,
    badge: "Enterprise CRM",
    fields: [
      { key: "apiKey", label: "HubSpot Private App Token", placeholder: "pat-na1-...", type: "password", helpText: "Settings -> Integrations -> Private Apps" },
    ],
    connectionSteps: [
      "In your HubSpot portal, navigate to Settings -> Integrations -> Private Apps.",
      "Click 'Create a private app' and name it 'RadarOps Integration'.",
      "Under Scopes, grant 'crm.objects.contacts.write' and 'crm.objects.deals.write'.",
      "Click 'Create app', copy the Private App Access Token, and paste it below.",
    ],
  },
];

export function MarketplaceView({
  initialIntegrations,
}: {
  initialIntegrations: Integration[];
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<string>("all");
  const [activePlugin, setActivePlugin] = useState<PluginDef | null>(null);
  const [expandedGuide, setExpandedGuide] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const connectedMap = new Map<string, Integration>(
    initialIntegrations.map((i) => [i.provider, i])
  );

  const filteredPlugins = MARKETPLACE_PLUGINS.filter((p) => {
    if (filter === "all") return true;
    return p.category === filter;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Integrations Marketplace</h2>
          <p className="text-xs text-muted-foreground">
            Connect notification channels, company email inboxes, and outreach sequencing platforms.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1 rounded-lg border bg-secondary/30 p-1 text-xs">
          {[
            { id: "all", label: "All Plugins" },
            { id: "alerts", label: "Alerts" },
            { id: "inbox", label: "Company Inboxes" },
            { id: "crm", label: "CRMs & Outreach" },
          ].map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setFilter(cat.id)}
              className={`rounded-md px-3 py-1 font-medium transition-colors ${
                filter === cat.id ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filteredPlugins.map((plugin) => {
          const connected = connectedMap.get(plugin.provider);
          const LogoComponent = plugin.logo;
          const isGuideOpen = expandedGuide === plugin.provider;

          return (
            <div
              key={plugin.provider}
              className="flex flex-col justify-between rounded-xl border bg-card p-5 transition-all hover:border-primary/40 hover:shadow-sm"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex size-11 items-center justify-center rounded-xl border bg-background shadow-xs">
                    <LogoComponent className="size-6" />
                  </div>
                  {connected ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-500">
                      <CheckCircle2 className="size-3" /> Connected
                    </span>
                  ) : (
                    plugin.badge && (
                      <span className="rounded-full border px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                        {plugin.badge}
                      </span>
                    )
                  )}
                </div>

                <div>
                  <h3 className="font-semibold text-foreground">{plugin.name}</h3>
                  <p className="mt-1 text-xs text-muted-foreground leading-relaxed">{plugin.description}</p>
                </div>

                {/* Collapsible How-To Guide */}
                <div className="rounded-lg border bg-secondary/20 p-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setExpandedGuide(isGuideOpen ? null : plugin.provider)}
                    className="flex w-full items-center justify-between font-medium text-muted-foreground hover:text-foreground"
                  >
                    <span className="flex items-center gap-1">
                      <HelpCircle className="size-3.5 text-primary" />
                      How to connect
                    </span>
                    {isGuideOpen ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
                  </button>

                  {isGuideOpen && (
                    <ol className="mt-2 space-y-1.5 border-t border-border/50 pt-2 pl-4 list-decimal text-[11px] text-muted-foreground">
                      {plugin.connectionSteps.map((step, idx) => (
                        <li key={idx} className="leading-snug">{step}</li>
                      ))}
                    </ol>
                  )}
                </div>
              </div>

              <div className="mt-5 border-t pt-3">
                <button
                  type="button"
                  onClick={() => setActivePlugin(plugin)}
                  className={`w-full rounded-md py-2 text-xs font-medium transition-colors ${
                    connected
                      ? "border border-border bg-background hover:bg-secondary text-foreground"
                      : "bg-primary text-primary-foreground hover:bg-primary/90"
                  }`}
                >
                  {connected ? "Manage Connection" : "Connect Plugin"}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="rounded-xl border border-dashed p-6 text-center">
        <Plug className="mx-auto size-8 text-muted-foreground/60" />
        <h4 className="mt-2 text-sm font-medium">Looking for custom webhook or API integrations?</h4>
        <p className="mt-1 text-xs text-muted-foreground">
          You can also route real-time leads into Zapier, Make, or custom webhooks via the Alerts page.
        </p>
      </div>

      {activePlugin && (
        <PluginModal
          plugin={activePlugin}
          existing={connectedMap.get(activePlugin.provider)}
          onClose={() => setActivePlugin(null)}
          onSaved={() => {
            setActivePlugin(null);
            startTransition(() => router.refresh());
          }}
        />
      )}
    </div>
  );
}

function PluginModal({
  plugin,
  existing,
  onClose,
  onSaved,
}: {
  plugin: PluginDef;
  existing?: Integration;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [formData, setFormData] = useState<Record<string, string>>(() => {
    const config = (existing?.config as Record<string, string>) || {};
    const init: Record<string, string> = {};
    for (const f of plugin.fields) {
      init[f.key] = config[f.key] || "";
    }
    return init;
  });

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [showInstructions, setShowInstructions] = useState(true);

  const LogoComponent = plugin.logo;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await saveIntegrationAction({
        id: existing?.id,
        provider: plugin.provider,
        category: plugin.category,
        enabled: true,
        config: formData,
      });

      if (!res.success) {
        toast.add({ type: "error", title: res.error || "Failed to save integration" });
        setSaving(false);
        return;
      }

      toast.add({ type: "success", title: `${plugin.name} connected successfully!` });
      onSaved();
    } catch (err) {
      toast.add({ type: "error", title: (err as Error).message });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    try {
      const res = await testIntegrationAction(plugin.provider, formData);
      if (res.success) {
        toast.add({ type: "success", title: res.message || "Test verified!" });
      } else {
        toast.add({ type: "error", title: res.error || "Test failed" });
      }
    } catch (err) {
      toast.add({ type: "error", title: (err as Error).message });
    } finally {
      setTesting(false);
    }
  };

  const handleDelete = async () => {
    if (!existing) return;
    setSaving(true);
    try {
      const res = await deleteIntegrationAction(existing.id);
      if (res.success) {
        toast.add({ type: "success", title: `${plugin.name} disconnected` });
        onSaved();
      } else {
        toast.add({ type: "error", title: res.error || "Failed to disconnect" });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-lg border bg-background shadow-xs">
              <LogoComponent className="size-6" />
            </div>
            <div>
              <DialogTitle className="text-base">
                {existing ? `Manage ${plugin.name}` : `Connect ${plugin.name}`}
              </DialogTitle>
              <DialogDescription className="text-xs">{plugin.description}</DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Collapsible Setup Instructions */}
        <div className="rounded-lg border bg-secondary/30 p-3 text-xs">
          <button
            type="button"
            onClick={() => setShowInstructions(!showInstructions)}
            className="flex w-full items-center justify-between font-medium text-foreground"
          >
            <span className="flex items-center gap-1.5">
              <HelpCircle className="size-4 text-primary" />
              Connection Instructions
            </span>
            {showInstructions ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
          </button>
          {showInstructions && (
            <ol className="mt-2 space-y-1.5 border-t border-border/50 pt-2 pl-4 list-decimal text-[11px] text-muted-foreground">
              {plugin.connectionSteps.map((step, idx) => (
                <li key={idx} className="leading-snug">{step}</li>
              ))}
            </ol>
          )}
        </div>

        <form onSubmit={handleSave} className="space-y-4 pt-1">
          {plugin.fields.map((f) => (
            <div key={f.key} className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">{f.label}</label>
              <input
                type={f.type || "text"}
                required
                value={formData[f.key] || ""}
                onChange={(e) => setFormData({ ...formData, [f.key]: e.target.value })}
                placeholder={f.placeholder}
                className="w-full rounded-md border bg-background px-3 py-2 text-xs outline-none focus:ring-1 focus:ring-primary"
              />
              {f.helpText && <p className="text-[11px] text-muted-foreground">{f.helpText}</p>}
            </div>
          ))}

          <div className="flex items-center justify-between border-t pt-4">
            {existing ? (
              <button
                type="button"
                onClick={handleDelete}
                disabled={saving}
                className="flex items-center gap-1 text-xs text-destructive hover:underline"
              >
                <Trash2 className="size-3.5" /> Disconnect
              </button>
            ) : <div />}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleTest}
                disabled={testing || saving}
                className="rounded-md border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-secondary"
              >
                {testing ? "Testing…" : "Test Connection"}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"
              >
                {saving ? "Saving…" : "Save Plugin"}
              </button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
