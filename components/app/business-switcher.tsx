"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronsUpDown, Plus } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { AddBusinessDialog } from "@/components/app/add-business-dialog";
import { selectBusinessAction } from "@/app/actions/business";
import { cn } from "@/lib/utils";

export type SwitcherBusiness = { id: string; name: string; website: string; favicon: string | null };

function BusinessIcon({ business, className }: { business: SwitcherBusiness; className?: string }) {
  return (
    <Avatar size="sm" className={cn("rounded-md after:rounded-md", className)}>
      {business.favicon && <AvatarImage src={business.favicon} alt="" className="rounded-md bg-white p-0.5" />}
      <AvatarFallback className="rounded-md text-[10px] font-semibold">
        {business.name.slice(0, 1).toUpperCase()}
      </AvatarFallback>
    </Avatar>
  );
}

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

export function BusinessSwitcher({
  businesses,
  activeId,
  compact = false,
}: {
  businesses: SwitcherBusiness[];
  activeId: string | null;
  compact?: boolean;
}) {
  const router = useRouter();
  const [addOpen, setAddOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const active = businesses.find((b) => b.id === activeId) ?? null;

  const select = (id: string) => {
    if (id === activeId) return;
    startTransition(async () => {
      await selectBusinessAction(id);
      router.refresh();
    });
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          title={compact && active ? `${active.name} (${hostOf(active.website)})` : undefined}
          className={cn(
            "flex items-center rounded-md border bg-background/40 text-left text-sm outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring",
            compact ? "size-9 justify-center p-1" : "w-full gap-2.5 px-2 py-1.5",
            pending && "opacity-60"
          )}
        >
          {active ? (
            <>
              <BusinessIcon business={active} />
              {!compact && (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{active.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">{hostOf(active.website)}</span>
                  </span>
                  <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
                </>
              )}
            </>
          ) : (
            <>
              {!compact ? (
                <>
                  <span className="flex-1 truncate px-1 text-muted-foreground">No business yet</span>
                  <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
                </>
              ) : (
                <Plus className="size-4 text-muted-foreground" />
              )}
            </>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-60" align={compact ? "start" : "center"}>
          {businesses.length > 0 && (
            <>
              <DropdownMenuGroup>
                <DropdownMenuLabel>Businesses</DropdownMenuLabel>
                {businesses.map((b) => (
                  <DropdownMenuItem key={b.id} onClick={() => select(b.id)} className="gap-2">
                    <BusinessIcon business={b} />
                    <span className="min-w-0 flex-1 truncate">{b.name}</span>
                    {b.id === activeId && <Check className="size-4 text-primary" />}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuItem onClick={() => setAddOpen(true)} className="gap-2">
            <span className="grid size-6 place-items-center rounded-md border">
              <Plus className="size-3.5" />
            </span>
            Add business
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AddBusinessDialog open={addOpen} onOpenChange={setAddOpen} showTrigger={false} />
    </>
  );
}
