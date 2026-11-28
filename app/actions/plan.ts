"use server";

import { revalidatePath } from "next/cache";
import { getDbUser } from "@/lib/businesses";
import { planToggleAllowed, ScheduleError, setUserPlan } from "@/lib/jobs/scheduler";

export async function changePlanAction(_previous: string | null, form: FormData) {
  if (!planToggleAllowed()) return "Plan changes are unavailable.";
  const user = await getDbUser();
  if (!user) return "Please sign in again.";
  const plan = form.get("plan");
  if (plan !== "free" && plan !== "pro") return "Select a plan.";

  try {
    await setUserPlan(user.id, plan);
    revalidatePath("/", "layout");
    return null;
  } catch (error) {
    if (error instanceof ScheduleError) return error.message;
    console.error("[plans] Plan change failed", error);
    return "Could not change your plan. Please try again.";
  }
}
