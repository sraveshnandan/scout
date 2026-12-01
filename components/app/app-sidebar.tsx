"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  GitBranch,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Plug,
  Radar,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useLeadRun } from "@/components/app/lead-run-provider";
import { Logo } from "@/components/app/brand";
import { signOutAction } from "@/app/actions/auth";
import { BusinessSwitcher, type SwitcherBusiness } from "@/components/app/business-switcher";

const nav = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/leads", label: "Leads", icon: Users },
  { href: "/pipelines", label: "Pipelines", icon: GitBranch },
  { href: "/marketplace", label: "Marketplace", icon: Layers },
  { href: "/alerts", label: "Alerts", icon: Bell },
  { href: "/schedules", label: "Schedules", icon: CalendarClock },
  { href: "/billing", label: "Plans", icon: CreditCard },
  { href: "/connect", label: "Connect socials", icon: Plug },
];

export function AppSidebar({
  user,
  businesses,
  activeBusinessId,
}: {
  user: { name: string | null; email: string };
  businesses: SwitcherBusiness[];
  activeBusinessId: string | null;
}) {
  const pathname = usePathname();
  const { usage, resetCountdown } = useLeadRun();

  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window !== "undefined") {
      try {
        return localStorage.getItem("scout_sidebar_collapsed") === "true";
      } catch {
        return false;
      }
    }
    return false;
  });
  const [mobileOpen, setMobileOpen] = useState(false);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("scout_sidebar_collapsed", String(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const activeBusiness = businesses.find((b) => b.id === activeBusinessId);

  return (
    <>
      {/* Mobile Top Header (Screens < 768px) */}
      <header className="sticky top-0 z-40 flex items-center justify-between border-b bg-background/95 px-4 py-3 backdrop-blur md:hidden">
        <Link href="/dashboard" className="flex items-center gap-2">
          <div className="relative grid size-7 place-items-center rounded-lg bg-primary text-primary-foreground">
            <Radar className="size-4" />
          </div>
          <span className="text-base font-semibold tracking-tight">RadarOps</span>
          {activeBusiness && (
            <span className="ml-1 max-w-[120px] truncate rounded bg-secondary px-1.5 py-0.5 text-xs text-muted-foreground">
              {activeBusiness.name}
            </span>
          )}
        </Link>
        <button
          type="button"
          aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
          onClick={() => setMobileOpen(!mobileOpen)}
          className="rounded-md border p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
        >
          {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </header>

      {/* Mobile Slide-down / Dropdown Menu */}
      {mobileOpen && (
        <div className="fixed inset-x-0 top-[53px] z-40 max-h-[calc(100vh-53px)] overflow-y-auto border-b bg-background p-4 shadow-xl md:hidden">
          <div className="mb-4">
            <BusinessSwitcher businesses={businesses} activeId={activeBusinessId} />
          </div>
          <nav className="flex flex-col gap-1">
            {nav.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                onClick={() => setMobileOpen(false)}
                aria-current={pathname === href ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-sidebar-accent hover:text-foreground",
                  pathname === href && "bg-sidebar-accent font-medium text-foreground"
                )}
              >
                <Icon className="size-4" />
                {label}
              </Link>
            ))}
          </nav>

          <div className="mt-4 border-t pt-4">
            {usage && (
              <Link
                href="/billing"
                onClick={() => setMobileOpen(false)}
                className="mb-3 block rounded-md border px-2.5 py-2 text-xs hover:bg-sidebar-accent"
              >
                <span className="font-medium">
                  {usage.plan === "pro" ? "Pro" : "Free"} · {usage.runsRemaining} of {usage.runsLimit} searches left today
                </span>
                <progress
                  aria-label="Daily searches used"
                  max={usage.runsLimit}
                  value={Math.min(usage.runsUsed, usage.runsLimit)}
                  className="my-1.5 block h-1 w-full overflow-hidden rounded-full bg-secondary [&::-webkit-progress-bar]:bg-secondary [&::-webkit-progress-value]:bg-primary [&::-moz-progress-bar]:bg-primary"
                />
                <span className="text-muted-foreground">
                  {resetCountdown ? `Resets in ${resetCountdown}` : "Resets at midnight UTC"}
                </span>
              </Link>
            )}
            <div className="mb-2 px-1 text-xs">
              {user.name && <p className="font-medium">{user.name}</p>}
              <p className="text-muted-foreground">{user.email}</p>
            </div>
            <form action={signOutAction}>
              <button
                type="submit"
                className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-destructive hover:bg-destructive/10"
              >
                <LogOut className="size-4" /> Sign out
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Desktop Sticky Collapsible Sidebar (Screens >= 768px) */}
      <aside
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 flex-col border-r bg-sidebar p-3 transition-all duration-200 ease-in-out md:flex",
          collapsed ? "w-16 items-center" : "w-56"
        )}
      >
        {/* Top Header with Logo and Collapse Toggle */}
        <div className={cn("flex items-center pb-4", collapsed ? "flex-col gap-3 justify-center" : "justify-between px-1")}>
          {collapsed ? (
            <Link href="/dashboard" title="RadarOps Dashboard" className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground glow-primary">
              <Radar className="size-4.5" />
            </Link>
          ) : (
            <Logo className="px-1" />
          )}

          <button
            type="button"
            onClick={toggleCollapsed}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground"
          >
            {collapsed ? <ChevronRight className="size-4" /> : <ChevronLeft className="size-4" />}
          </button>
        </div>

        {/* Business Switcher */}
        <div className="w-full pb-3">
          <BusinessSwitcher businesses={businesses} activeId={activeBusinessId} compact={collapsed} />
        </div>

        {/* Navigation Items */}
        <nav className="flex w-full flex-col gap-1">
          {nav.map(({ href, label, icon: Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                title={collapsed ? label : undefined}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center rounded-md text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground",
                  collapsed ? "size-10 justify-center" : "gap-3 px-3 py-2",
                  active && "bg-sidebar-accent font-medium text-foreground"
                )}
              >
                <Icon className="size-4 shrink-0" />
                {!collapsed && <span className="truncate">{label}</span>}
              </Link>
            );
          })}
        </nav>

        {/* Bottom Section: Plan, User Info & Sign Out */}
        <div className="mt-auto w-full space-y-2 pt-3">
          {usage && (
            <Link
              href="/billing"
              title={collapsed ? `${usage.plan === "pro" ? "Pro" : "Free"} (${usage.runsRemaining}/${usage.runsLimit} searches left)` : undefined}
              className={cn(
                "block rounded-md border text-xs hover:bg-sidebar-accent",
                collapsed ? "p-2 text-center" : "p-2.5"
              )}
            >
              {collapsed ? (
                <div className="text-[10px] font-semibold text-primary">
                  {usage.runsRemaining}
                </div>
              ) : (
                <>
                  <span className="block font-medium">
                    {usage.plan === "pro" ? "Pro" : "Free"} · {usage.runsRemaining} of {usage.runsLimit} left
                  </span>
                  <progress
                    aria-label="Daily searches used"
                    max={usage.runsLimit}
                    value={Math.min(usage.runsUsed, usage.runsLimit)}
                    className="my-1.5 block h-1 w-full overflow-hidden rounded-full bg-secondary [&::-webkit-progress-bar]:bg-secondary [&::-webkit-progress-value]:bg-primary [&::-moz-progress-bar]:bg-primary"
                  />
                  <span className="block text-[11px] text-muted-foreground">
                    {resetCountdown ? `Resets in ${resetCountdown}` : "Midnight UTC"}
                  </span>
                </>
              )}
            </Link>
          )}

          {!collapsed && (
            <div className="min-w-0 px-2 py-1">
              {user.name && <p className="truncate text-sm font-medium">{user.name}</p>}
              <p className="truncate text-xs text-muted-foreground">{user.email}</p>
            </div>
          )}

          <form action={signOutAction} className="w-full">
            <button
              type="submit"
              title={collapsed ? "Sign out" : undefined}
              className={cn(
                "flex w-full items-center rounded-md text-sm text-muted-foreground transition-colors hover:text-foreground",
                collapsed ? "size-10 justify-center hover:bg-sidebar-accent" : "gap-3 px-3 py-2"
              )}
            >
              <LogOut className="size-4 shrink-0" />
              {!collapsed && <span>Sign out</span>}
            </button>
          </form>
        </div>
      </aside>
    </>
  );
}
