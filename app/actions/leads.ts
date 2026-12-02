"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { businesses, db, leads } from "@/db";
import { getDbUser } from "@/lib/businesses";
import { invalidateLeadCache, uuidRe } from "@/lib/leads";

const STATUSES = ["new", "contacted", "replied", "ignored"] as const;
type Status = (typeof STATUSES)[number];

/** Mark a lead as contacted / replied / ignored (the user posts manually — we only track it). */
export async function updateLeadStatusAction(id: string, status: Status) {
  const user = await getDbUser();
  if (!user || !uuidRe.test(id) || !STATUSES.includes(status)) return { error: "Not allowed" };

  const owned = db.select({ id: businesses.id }).from(businesses).where(eq(businesses.userId, user.id));
  const [row] = await db
    .update(leads)
    .set({ status })
    .where(and(eq(leads.id, id), inArray(leads.businessId, owned)))
    .returning({ id: leads.id, businessId: leads.businessId });
  if (!row) return { error: "Lead not found" };

  invalidateLeadCache(row.businessId);
  revalidatePath("/leads");
  revalidatePath("/dashboard");
  return { ok: true };
}
