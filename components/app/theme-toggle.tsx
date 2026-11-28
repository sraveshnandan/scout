"use client";

import * as React from "react";
import { Laptop, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";

const emptySubscribe = () => () => {};

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  if (!mounted) {
    return (
      <div
        className={cn(
          "inline-flex h-9 items-center rounded-lg border border-slate-200/80 bg-white/60 p-0.5 opacity-60 dark:border-white/10 dark:bg-white/5",
          className
        )}
        aria-hidden="true"
      >
        <div className="h-7 w-24" />
      </div>
    );
  }

  const currentTheme = theme || "system";

  return (
    <div
      role="group"
      aria-label="Theme selection"
      className={cn(
        "inline-flex items-center rounded-lg border border-slate-200 bg-white/80 p-0.5 text-slate-500 shadow-xs dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-400 backdrop-blur-md transition-colors",
        className
      )}
    >
      <button
        type="button"
        onClick={() => setTheme("light")}
        aria-pressed={currentTheme === "light"}
        title="Switch to Light mode"
        className={cn(
          "flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-all duration-200 cursor-pointer",
          currentTheme === "light"
            ? "bg-slate-100 text-slate-900 shadow-xs dark:bg-white/15 dark:text-white font-semibold"
            : "hover:text-slate-900 dark:hover:text-white"
        )}
      >
        <Sun className={cn("size-3.5", currentTheme === "light" ? "text-amber-500" : "text-slate-400")} />
        <span className="hidden sm:inline">Light</span>
      </button>

      <button
        type="button"
        onClick={() => setTheme("dark")}
        aria-pressed={currentTheme === "dark"}
        title="Switch to Dark mode"
        className={cn(
          "flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-all duration-200 cursor-pointer",
          currentTheme === "dark"
            ? "bg-slate-100 text-slate-900 shadow-xs dark:bg-white/15 dark:text-white font-semibold"
            : "hover:text-slate-900 dark:hover:text-white"
        )}
      >
        <Moon className={cn("size-3.5", currentTheme === "dark" ? "text-emerald-500" : "text-slate-400")} />
        <span className="hidden sm:inline">Dark</span>
      </button>

      <button
        type="button"
        onClick={() => setTheme("system")}
        aria-pressed={currentTheme === "system"}
        title="Sync with System OS preference"
        className={cn(
          "flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-all duration-200 cursor-pointer",
          currentTheme === "system"
            ? "bg-slate-100 text-slate-900 shadow-xs dark:bg-white/15 dark:text-white font-semibold"
            : "hover:text-slate-900 dark:hover:text-white"
        )}
      >
        <Laptop className={cn("size-3.5", currentTheme === "system" ? "text-cyan-500" : "text-slate-400")} />
        <span className="hidden sm:inline">System</span>
      </button>
    </div>
  );
}
