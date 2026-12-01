import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { and, desc, eq } from "drizzle-orm";
import { businesses, db, users, type Business } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import type { BusinessDetails } from "@/lib/analyze-business";

export const ACTIVE_BUSINESS_COOKIE = "scout_business";

/** The signed-in user's row in our `users` table (null if signed out). Cached per request. */
export const getDbUser = cache(async () => {
  const authUser = await getCurrentUser();
  if (!authUser) return null;
  const [row] = await db.select().from(users).where(eq(users.authId, authUser.id)).limit(1);
  return row ?? null;
});

export const listReadyBusinesses = cache(async (userId: number) => {
  return db
    .select({ id: businesses.id, name: businesses.name, website: businesses.website, logoUrl: businesses.logoUrl })
    .from(businesses)
    .where(and(eq(businesses.userId, userId), eq(businesses.status, "ready")))
    .orderBy(desc(businesses.createdAt));
});

export type BusinessSummary = Awaited<ReturnType<typeof listReadyBusinesses>>[number];

/** Businesses for the sidebar switcher + the active one (cookie, falling back to the newest). Cached per request. */
export const getBusinessSwitcherData = cache(async (userId: number) => {
  const list = await listReadyBusinesses(userId);
  const activeId = (await cookies()).get(ACTIVE_BUSINESS_COOKIE)?.value;
  const active = list.find((b) => b.id === activeId) ?? list[0] ?? null;
  return { businesses: list, activeId: active?.id ?? null };
});

export function toBusinessDetails(row: Business): BusinessDetails {
  return {
    id: row.id,
    name: row.name,
    website: row.website,
    description: row.description ?? "",
    tagline: row.tagline ?? "",
    summary: row.summary ?? "",
    industry: row.industry ?? "",
    productType: row.productType ?? "other",
    features: row.features,
    pricing: row.pricing ?? { model: "unknown", plans: [] },
    targetAudience: row.targetAudience,
    idealCustomerProfile: row.idealCustomerProfile ?? { roles: [], companySize: "", industries: [], painPoints: [] },
    keywords: row.keywords,
    competitors: row.competitors,
    socialLinks: row.socialLinks ?? { x: null, linkedin: null, instagram: null },
    logoUrl: row.logoUrl,
    usedDescriptionFallback: false,
    pagesCrawled: row.rawPages.length,
  };
}

/** Small favicon for any site (used in the sidebar). */
export function faviconUrl(website: string) {
  try {
    return `https://www.google.com/s2/favicons?domain=${new URL(website).hostname}&sz=64`;
  } catch {
    return null;
  }
}
