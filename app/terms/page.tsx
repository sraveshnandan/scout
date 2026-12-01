import { SaasNavbar, SaasFooter } from "@/components/app/saas-shell";
import { getCurrentUser } from "@/lib/auth";

export default async function TermsPage() {
  const user = await getCurrentUser();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SaasNavbar signedIn={Boolean(user)} />
      <main className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24 space-y-6">
        <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">Legal</p>
        <h1 className="text-4xl font-bold tracking-tight">Terms of Service</h1>
        <p className="text-xs text-muted-foreground">Last updated: December 1, 2026</p>

        <div className="space-y-4 text-sm leading-relaxed text-muted-foreground">
          <p>
            By accessing or using Scout, you agree to comply with applicable anti-spam regulations (including CAN-SPAM and GDPR) and community guidelines when contacting prospects discovered through the platform.
          </p>
          <h2 className="pt-2 text-base font-semibold text-foreground">1. Acceptable Use</h2>
          <p>
            Scout is designed for contextual, help-first B2B intent discovery and outreach. Automated high-volume unsolicited blasting or attempts to bypass third-party platform security controls are strictly prohibited.
          </p>
          <h2 className="pt-2 text-base font-semibold text-foreground">2. Quotas &amp; Subscriptions</h2>
          <p>
            Free plans are limited to 2 searches per day (up to 5 leads per search). Pro plans include 10 searches per day and access to Cloud Computer deep search and multi-step drip pipelines.
          </p>
        </div>
      </main>
      <SaasFooter />
    </div>
  );
}
