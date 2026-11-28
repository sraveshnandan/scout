import { z } from "zod";

/* Shared by the API route (server) and the dialog (client). No secrets here. */

const PRIVATE_HOST =
  /^(localhost|.*\.local|.*\.internal|0\.0\.0\.0|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?$|\[?f[cd][0-9a-f]{2}:)/i;

/** Accepts "acme.com" or "https://acme.com/x" and returns a normalized https?:// origin+path, or null. */
export function normalizeWebsite(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname.includes(".") || PRIVATE_HOST.test(url.hostname)) return null;
    if (url.username || url.password) return null;
    url.hash = "";
    // Drop trailing slash on the root so "acme.com" and "acme.com/" dedupe to the same row.
    return url.pathname === "/" && !url.search ? url.origin : url.toString();
  } catch {
    return null;
  }
}

export const businessInputSchema = z.object({
  name: z.string().trim().min(1, "Business name is required").max(120),
  website: z
    .string()
    .trim()
    .transform((v, ctx) => {
      const url = normalizeWebsite(v);
      if (!url) {
        ctx.addIssue({ code: "custom", message: "Enter a valid public website URL, e.g. https://acme.com" });
        return z.NEVER;
      }
      return url;
    }),
  description: z.string().trim().max(2000).default(""),
});

const str = z.string().trim();
const strList = (max: number) =>
  z
    .array(z.string())
    .default([])
    .transform((items) => [...new Set(items.map((s) => s.trim()).filter(Boolean))].slice(0, max));
const nullableUrl = z
  .string()
  .nullish()
  .transform((v) => {
    if (!v) return null;
    try {
      const u = new URL(v);
      return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
    } catch {
      return null;
    }
  });

/** What the agent must return. Lenient on shape (defaults), strict on types. */
export const businessProfileSchema = z.object({
  name: str.min(1),
  website: str.min(1),
  tagline: str.default(""),
  summary: str.min(1),
  industry: str.default(""),
  productType: z
    .string()
    .default("other")
    .transform((v) => {
      const map: Record<string, "SaaS" | "ecommerce" | "agency" | "app" | "other"> = {
        saas: "SaaS",
        ecommerce: "ecommerce",
        "e-commerce": "ecommerce",
        agency: "agency",
        app: "app",
      };
      return map[v.trim().toLowerCase()] ?? "other";
    }),
  features: strList(15),
  pricing: z
    .object({
      model: str.default("unknown"),
      plans: z
        .array(z.object({ name: str, price: z.union([z.string(), z.number()]).transform(String) }))
        .default([]),
    })
    .default({ model: "unknown", plans: [] }),
  targetAudience: strList(10),
  idealCustomerProfile: z
    .object({
      roles: strList(10),
      companySize: str.default(""),
      industries: strList(10),
      painPoints: strList(12),
    })
    .default({ roles: [], companySize: "", industries: [], painPoints: [] }),
  keywords: strList(25),
  competitors: strList(10),
  socialLinks: z
    .object({ x: nullableUrl, linkedin: nullableUrl, instagram: nullableUrl })
    .default({ x: null, linkedin: null, instagram: null }),
  logoUrl: nullableUrl,
});

export type BusinessProfile = z.infer<typeof businessProfileSchema>;
