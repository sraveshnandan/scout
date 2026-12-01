import Link from "next/link";
import { SaasNavbar, SaasFooter } from "@/components/app/saas-shell";
import { getCurrentUser } from "@/lib/auth";

export default async function PrivacyPage() {
  const user = await getCurrentUser();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SaasNavbar signedIn={Boolean(user)} />
      <main className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24 space-y-8">
        <div className="border-b border-border pb-6">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
            Legal
          </p>
          <h1 className="mt-2 text-4xl font-bold tracking-tight">Privacy Policy</h1>
          <p className="mt-2 text-xs text-muted-foreground">
            Last updated: December 1, 2026
          </p>
        </div>

        <div className="space-y-6 text-sm leading-relaxed text-muted-foreground">
          <p>
            RadarOps AI Inc. (&quot;RadarOps&quot;, &quot;we&quot;, &quot;our&quot;) is committed to protecting your privacy and operating under strict{" "}
            <strong className="text-foreground">Public Data &amp; Read-Only Safety Principles</strong>. This Privacy Policy explains how we collect, process, store, and protect information when you use our platform.
          </p>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-foreground">1. Data Controller vs. Data Processor Roles</h2>
            <p>
              For your account registration, authentication, billing, and usage analytics, RadarOps acts as a <strong className="text-foreground">Data Controller</strong>. For the business profiles, discovered leads, outreach drafts, and custom templates you configure inside your workspace, you remain the Data Controller and RadarOps acts strictly as a <strong className="text-foreground">Data Processor</strong> on your behalf.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-foreground">2. Publicly Available B2B Data &amp; Data Minimization</h2>
            <p>
              RadarOps discovers high-intent prospects exclusively from publicly accessible discussions (such as public Reddit threads, Hacker News, Bluesky, GitHub issues, and public web pages) or user-authorized Cloud Computer sessions. We adhere to strict data minimization:
            </p>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>We never fabricate, guess, or permute email addresses.</li>
              <li>Emails are extracted solely from visible public posts/bios, official company <code className="rounded bg-secondary px-1 py-0.5 text-xs">/contact</code> or <code className="rounded bg-secondary px-1 py-0.5 text-xs">/team</code> pages, or verified third-party enrichment APIs (e.g., Hunter.io).</li>
              <li>We store only B2B-relevant professional signals (such as public handle, role, company domain, and intent context).</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-foreground">3. AI Engine &amp; Sub-Processors</h2>
            <p>
              To score buying intent, de-anonymize public profiles, and draft 90/10 help-first outreach, RadarOps processes workspace context through server-only sub-processors:
            </p>
            <ul className="list-disc space-y-1.5 pl-5">
              <li><strong className="text-foreground">Google Gemini AI:</strong> Used strictly for real-time qualification and drafting. We do not sell your workspace data or use your private templates to train public foundation models.</li>
              <li><strong className="text-foreground">Cloud Infrastructure &amp; Auth:</strong> PostgreSQL database hosting, CloudHike authentication, and isolated Cloud Computer containers.</li>
              <li><strong className="text-foreground">User-Connected Integrations:</strong> When you connect Slack, Discord, Telegram, Resend, SendGrid, Smartlead, Instantly, or HubSpot, data is transmitted only according to your active pipeline rules.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-foreground">4. Credential Security &amp; Zero Social Auto-Posting</h2>
            <p>
              All third-party API keys and webhook URLs are stored server-side and are never exposed to client browser bundles. RadarOps never auto-posts, auto-comments, or auto-DMs on any social media network on your behalf.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-foreground">5. Data Retention, Opt-Out &amp; Erasure Rights (GDPR / CCPA)</h2>
            <p>
              Both RadarOps customers and individuals whose public professional data appears in workspace results have the right to access, correct, opt out, or request permanent erasure of their data (GDPR Articles 14 &amp; 17; CCPA). You can delete businesses, leads, pipelines, and integration keys directly from your dashboard at any time, or contact our privacy team to request immediate removal.
            </p>
          </section>

          <section className="space-y-2 border-t border-border pt-6">
            <p className="text-xs">
              Questions about this policy? Review our{" "}
              <Link href="/terms" className="text-primary underline underline-offset-2">
                Terms of Service
              </Link>{" "}
              or reach out via your workspace support channel.
            </p>
          </section>
        </div>
      </main>
      <SaasFooter />
    </div>
  );
}
