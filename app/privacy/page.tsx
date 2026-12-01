import { SaasNavbar, SaasFooter } from "@/components/app/saas-shell";
import { getCurrentUser } from "@/lib/auth";

export default async function PrivacyPage() {
  const user = await getCurrentUser();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SaasNavbar signedIn={Boolean(user)} />
      <main className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24 space-y-6">
        <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">Legal</p>
        <h1 className="text-4xl font-bold tracking-tight">Privacy Policy</h1>
        <p className="text-xs text-muted-foreground">Last updated: December 1, 2026</p>

        <div className="space-y-4 text-sm leading-relaxed text-muted-foreground">
          <p>
            Scout (&quot;we&quot;, &quot;our&quot;) operates under strict <strong>Public Data &amp; Read-Only Safety Principles</strong>. We only process publicly available posts, community discussions, and official company contact pages to help businesses discover buyers expressing active intent.
          </p>
          <h2 className="pt-2 text-base font-semibold text-foreground">1. Account &amp; Integration Credentials</h2>
          <p>
            Your authentication session and third-party API keys (Slack, Telegram, Discord, Resend, SendGrid, Smartlead, Instantly, HubSpot) are stored securely on our servers and are never exposed to client-side browser bundles.
          </p>
          <h2 className="pt-2 text-base font-semibold text-foreground">2. No Social Auto-Posting</h2>
          <p>
            Scout never posts, comments, likes, or sends direct messages on any social platform on your behalf. All social outreach drafts require explicit human review and action.
          </p>
          <h2 className="pt-2 text-base font-semibold text-foreground">3. Data Deletion</h2>
          <p>
            You can delete your businesses, leads, pipelines, and integration credentials at any time directly from your Scout workspace.
          </p>
        </div>
      </main>
      <SaasFooter />
    </div>
  );
}
