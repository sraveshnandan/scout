"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { businesses, db } from "@/db";
import { ACTIVE_BUSINESS_COOKIE, getDbUser } from "@/lib/businesses";
import { discardOwnedBusiness } from "@/lib/jobs/scheduler";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Make a business the active one (sidebar switcher, and after confirming "Add business"). */
export async function selectBusinessAction(id: string) {
  const user = await getDbUser();
  if (!user || !uuid.test(id)) return { error: "Not allowed" };

  const [row] = await db
    .select({ id: businesses.id })
    .from(businesses)
    .where(and(eq(businesses.id, id), eq(businesses.userId, user.id), eq(businesses.status, "ready")))
    .limit(1);
  if (!row) return { error: "Business not found" };

  (await cookies()).set(ACTIVE_BUSINESS_COOKIE, row.id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Called when the user closes the review step without confirming — drop the analyzed row. */
export async function discardBusinessAction(id: string) {
  const user = await getDbUser();
  if (!user || !uuid.test(id)) return;
  await discardOwnedBusiness(user.id, id);
  revalidatePath("/", "layout");
}
