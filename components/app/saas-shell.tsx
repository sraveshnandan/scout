"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowUpRight,
  Bell,
  ChevronDown,
  GitBranch,
  Layers,
  Menu,
  Monitor,
  Radar,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { cn } from "@/lib/utils";

const PRODUCT_LINKS = [
  {
    href: "/#simulation",
    label: "Live Intent Radar",
    desc: "24/7 monitoring across Reddit, X, HN & GitHub",
    icon: Radar,
  },
  {
    href: "/#pipelines",
    label: "Automated Pipelines",
    desc: "Auto-pilot & human-in-the-loop drip sequences",
    icon: GitBranch,
  },
  {
    href: "/#copilot",
    label: "Cloud Computer Co-Pilot",
    desc: "1-click desktop browser assist for walled gardens",
    icon: Monitor,
  },
  {
    href: "/#channels",
    label: "Integration Marketplace",
    desc: "Slack, Discord, Telegram, Resend, Smartlead & HubSpot",
    icon: Layers,
  },
];

const RESOURCE_LINKS = [
  { href: "/docs", label: "Documentation", desc: "Setup guides, webhooks & 90/10 playbook", icon: Sparkles },
  { href: "/changelog", label: "Changelog", desc: "Latest v2.0 releases & engine upgrades", icon: Bell },
  { href: "/#security", label: "Security & Safety", desc: "Read-only guarantees & anti-shadowban shield", icon: ShieldCheck },
];

export function SaasNavbar({ signedIn = false }: { signedIn?: boolean }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<"product" | "resources" | null>(null);

  return (
    <header className="sticky top-0 z-50 border-b border-border/70 bg-background/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between px-4 sm:px-6">
        {/* Brand */}
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground shadow-sm shadow-primary/25 transition-transform group-hover:scale-105">
            <Radar className="size-4" />
          </div>
          <span className="text-sm font-bold tracking-[0.14em] uppercase text-foreground">
            RadarOps
          </span>
        </Link>

        {/* Center Desktop Nav */}
        <nav className="hidden items-center gap-1 md:flex">
          {/* Product Dropdown */}
          <div
            className="relative"
            onMouseEnter={() => setOpenMenu("product")}
            onMouseLeave={() => setOpenMenu(null)}
          >
            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === "product" ? null : "product")}
              className="inline-flex items-center gap-1 rounded-md px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              Product <ChevronDown className={cn("size-3.5 transition-transform", openMenu === "product" && "rotate-180")} />
            </button>
            {openMenu === "product" && (
              <div className="absolute left-0 top-full pt-1.5">
                <div className="w-72 rounded-xl border border-border bg-popover p-2 shadow-2xl">
                  {PRODUCT_LINKS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setOpenMenu(null)}
                        className="flex items-start gap-3 rounded-lg p-2.5 transition-colors hover:bg-secondary/70"
                      >
                        <div className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
                          <Icon className="size-3.5" />
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-foreground">{item.label}</p>
                          <p className="text-[11px] text-muted-foreground leading-snug">{item.desc}</p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Resources Dropdown */}
          <div
            className="relative"
            onMouseEnter={() => setOpenMenu("resources")}
            onMouseLeave={() => setOpenMenu(null)}
          >
            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === "resources" ? null : "resources")}
              className="inline-flex items-center gap-1 rounded-md px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              Resources <ChevronDown className={cn("size-3.5 transition-transform", openMenu === "resources" && "rotate-180")} />
            </button>
            {openMenu === "resources" && (
              <div className="absolute left-0 top-full pt-1.5">
                <div className="w-72 rounded-xl border border-border bg-popover p-2 shadow-2xl">
                  {RESOURCE_LINKS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setOpenMenu(null)}
                        className="flex items-start gap-3 rounded-lg p-2.5 transition-colors hover:bg-secondary/70"
                      >
                        <div className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
                          <Icon className="size-3.5" />
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-foreground">{item.label}</p>
                          <p className="text-[11px] text-muted-foreground leading-snug">{item.desc}</p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <Link
            href="/pricing"
            className={cn(
              "rounded-md px-3 py-2 text-xs font-medium transition-colors hover:text-foreground",
              pathname === "/pricing" ? "text-foreground" : "text-muted-foreground"
            )}
          >
            Pricing
          </Link>
          <Link
            href="/docs"
            className={cn(
              "rounded-md px-3 py-2 text-xs font-medium transition-colors hover:text-foreground",
              pathname === "/docs" ? "text-foreground" : "text-muted-foreground"
            )}
          >
            Docs
          </Link>
          <Link
            href="/changelog"
            className={cn(
              "rounded-md px-3 py-2 text-xs font-medium transition-colors hover:text-foreground",
              pathname === "/changelog" ? "text-foreground" : "text-muted-foreground"
            )}
          >
            Changelog
          </Link>
        </nav>

        {/* Right Actions */}
        <div className="hidden items-center gap-3 md:flex">
          <ThemeToggle />

          <Link
            href={signedIn ? "/dashboard" : "/sign-in"}
            className="rounded-md px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            {signedIn ? "Dashboard" : "Sign in"}
          </Link>

          <Link
            href={signedIn ? "/dashboard" : "/sign-up"}
            className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3.5 py-2 text-[11px] font-bold tracking-wider uppercase text-primary-foreground shadow-sm shadow-primary/20 transition-all hover:opacity-90"
          >
            {signedIn ? "Open App" : "Start Free"}
            <ArrowUpRight className="size-3.5" />
          </Link>
        </div>

        {/* Mobile Toggle */}
        <div className="flex items-center gap-2 md:hidden">
          <ThemeToggle />
          <button
            type="button"
            aria-label="Toggle Menu"
            onClick={() => setMobileOpen(!mobileOpen)}
            className="rounded-md border border-border p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            {mobileOpen ? <X className="size-4" /> : <Menu className="size-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-border bg-background px-4 py-4 md:hidden">
          <div className="space-y-1">
            {[
              { href: "/#simulation", label: "Live Intent Radar" },
              { href: "/pricing", label: "Pricing" },
              { href: "/docs", label: "Documentation" },
              { href: "/changelog", label: "Changelog" },
              { href: "/#faq", label: "FAQ" },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="block rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                {item.label}
              </Link>
            ))}
          </div>
          <div className="mt-4 flex flex-col gap-2 border-t border-border pt-4">
            <Link
              href={signedIn ? "/dashboard" : "/sign-in"}
              onClick={() => setMobileOpen(false)}
              className="rounded-md border border-border px-3 py-2 text-center text-xs font-medium text-foreground"
            >
              {signedIn ? "Dashboard" : "Sign in"}
            </Link>
            <Link
              href={signedIn ? "/dashboard" : "/sign-up"}
              onClick={() => setMobileOpen(false)}
              className="rounded-md bg-primary px-3 py-2 text-center text-xs font-bold uppercase tracking-wider text-primary-foreground"
            >
              {signedIn ? "Open App" : "Start Free"}
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}

export function SaasFooter() {
  return (
    <footer className="border-t border-border bg-background/95">
      <div className="mx-auto max-w-[1280px] px-4 py-14 sm:px-6">
        <div className="grid gap-10 lg:grid-cols-6">
          {/* Left Brand Column */}
          <div className="space-y-5 lg:col-span-2">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="grid size-7 place-items-center rounded-md bg-primary text-primary-foreground">
                <Radar className="size-4" />
              </div>
              <span className="text-sm font-bold tracking-[0.14em] uppercase text-foreground">
                RadarOps
              </span>
            </Link>

            <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
              Autonomous AI lead generation & intent discovery engine. Built for B2B founders, agencies, and high-velocity outbound teams.
            </p>

            {/* Circular Read-Only Trust Stamp */}
            <div className="inline-flex items-center gap-2.5 rounded-full border border-border bg-card px-3 py-1.5 text-[11px] font-mono text-muted-foreground">
              <span className="size-2 rounded-full bg-primary animate-pulse" />
              READ-ONLY · ZERO SPAM
            </div>

            <div className="pt-1">
              <ThemeToggle />
            </div>

            <p className="text-[11px] text-muted-foreground">
              © {new Date().getFullYear()} RadarOps AI Inc. All rights reserved.
            </p>
          </div>

          {/* 4 Navigation Columns */}
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-4 lg:col-span-4">
            <div className="space-y-3">
              <h4 className="text-xs font-semibold text-foreground">Product</h4>
              <ul className="space-y-2 text-xs text-muted-foreground">
                <li><Link href="/#simulation" className="hover:text-foreground">Intent Radar</Link></li>
                <li><Link href="/#how" className="hover:text-foreground">How It Works</Link></li>
                <li><Link href="/#pipelines" className="hover:text-foreground">Automated Pipelines</Link></li>
                <li><Link href="/#copilot" className="hover:text-foreground">Cloud Computer</Link></li>
                <li><Link href="/#security" className="hover:text-foreground">Anti-Shadowban</Link></li>
              </ul>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-semibold text-foreground">Company</h4>
              <ul className="space-y-2 text-xs text-muted-foreground">
                <li><Link href="/sign-up" className="hover:text-foreground">Get Started</Link></li>
                <li><Link href="/sign-in" className="hover:text-foreground">Sign In</Link></li>
                <li><Link href="/pricing" className="hover:text-foreground">Pricing</Link></li>
                <li><Link href="/changelog" className="hover:text-foreground">Changelog</Link></li>
              </ul>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-semibold text-foreground">Resources</h4>
              <ul className="space-y-2 text-xs text-muted-foreground">
                <li><Link href="/docs" className="hover:text-foreground">Documentation</Link></li>
                <li><Link href="/docs#webhooks" className="hover:text-foreground">Webhook Guide</Link></li>
                <li><Link href="/docs#90-10" className="hover:text-foreground">90/10 Playbook</Link></li>
                <li><Link href="/#faq" className="hover:text-foreground">Live AI FAQ</Link></li>
              </ul>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-semibold text-foreground">Legal</h4>
              <ul className="space-y-2 text-xs text-muted-foreground">
                <li><Link href="/privacy" className="hover:text-foreground">Privacy Policy</Link></li>
                <li><Link href="/terms" className="hover:text-foreground">Terms of Service</Link></li>
                <li><Link href="/#security" className="hover:text-foreground">Public Data Policy</Link></li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
