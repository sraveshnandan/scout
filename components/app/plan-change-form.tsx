"use client";

import { useActionState } from "react";
import { changePlanAction } from "@/app/actions/plan";
import { Button } from "@/components/ui/button";
import type { Plan } from "@/lib/plans";

export function PlanChangeForm({ plan }: { plan: Plan }) {
  const [error, action, pending] = useActionState(changePlanAction, null);

  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="plan" value={plan} />
      <Button type="submit" variant={plan === "pro" ? "default" : "outline"} disabled={pending}>
        {pending ? "Updating…" : plan === "pro" ? "Upgrade to Pro" : "Switch to Free"}
      </Button>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </form>
  );
}
