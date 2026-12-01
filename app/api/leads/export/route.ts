import { getDbUser } from "@/lib/businesses";
import { db, leads, businesses } from "@/db";
import { and, eq } from "drizzle-orm";
import { cookies } from "next/headers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/leads/export?format=csv|json&businessId=<uuid>
 *
 * Exports all leads for a business. Supports CSV and JSON.
 * Requires authenticated session.
 *
 * CSV fields: Name, Username, Platform, Post URL, Post Excerpt,
 *   Intent Score, Fit Score, Overall Score, Role, Company, Company Domain,
 *   Verified Email, Email Source, Email Confidence,
 *   Reply Draft, DM Draft, Cold Email Subject, Cold Email Body,
 *   Safety Tip, Status, Created At
 */
export async function GET(request: Request) {
  // Ensure cookies() is awaited per Next.js 16
  await cookies();

  const user = await getDbUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const url = new URL(request.url);
  const format = url.searchParams.get("format") === "json" ? "json" : "csv";
  const businessId = url.searchParams.get("businessId");

  if (!businessId) {
    return Response.json({ error: "businessId query parameter is required." }, { status: 400 });
  }

  // Verify ownership
  const business = await db.query.businesses.findFirst({
    where: and(eq(businesses.id, businessId), eq(businesses.userId, user.id)),
  });
  if (!business) {
    return Response.json({ error: "Business not found." }, { status: 404 });
  }

  const rows = await db.query.leads.findMany({
    where: eq(leads.businessId, businessId),
    orderBy: (l, { desc }) => [desc(l.score)],
  });

  if (format === "json") {
    const data = rows.map((l) => ({
      id: l.id,
      name: l.personName ?? null,
      username: l.username ?? null,
      platform: l.platform,
      postUrl: l.postUrl,
      postExcerpt: l.postExcerpt ?? null,
      intentScore: l.intentScore,
      fitScore: l.fitScore,
      score: l.score,
      role: l.role ?? null,
      company: l.company ?? null,
      companyDomain: l.companyDomain ?? null,
      verifiedEmail: l.email ?? null,
      emailSource: l.emailSource ?? null,
      emailConfidence: l.emailConfidence ?? null,
      replyDraft: l.drafts?.replyComment ?? null,
      dmDraft: l.drafts?.directMessage ?? null,
      coldEmailSubject: l.drafts?.coldEmail?.subject ?? null,
      coldEmailBody: l.drafts?.coldEmail?.body ?? null,
      safetyTip: l.drafts?.safetyTip ?? null,
      status: l.status,
      createdAt: l.createdAt,
    }));

    return Response.json(data, {
      headers: {
        "Content-Disposition": `attachment; filename="velosig-leads-${businessId.slice(0, 8)}.json"`,
      },
    });
  }

  // CSV format
  const header = [
    "Name",
    "Username",
    "Platform",
    "Post URL",
    "Post Excerpt",
    "Intent Score",
    "Fit Score",
    "Overall Score",
    "Role",
    "Company",
    "Company Domain",
    "Verified Email",
    "Email Source",
    "Email Confidence %",
    "Reply Draft",
    "DM Draft",
    "Cold Email Subject",
    "Cold Email Body",
    "Community Safety Tip",
    "Status",
    "Found At",
  ];

  function csvCell(value: string | number | null | undefined): string {
    if (value == null) return "";
    let str = String(value);
    if (/^[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
    if (str.includes(",") || str.includes('"') || str.includes("\n") || str.includes("\r")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  const csvRows = rows.map((l) =>
    [
      l.personName ?? "",
      l.username ?? "",
      l.platform,
      l.postUrl,
      l.postExcerpt ?? "",
      l.intentScore,
      l.fitScore,
      l.score,
      l.role ?? "",
      l.company ?? "",
      l.companyDomain ?? "",
      l.email ?? "",
      l.emailSource ?? "",
      l.emailConfidence ?? "",
      l.drafts?.replyComment ?? "",
      l.drafts?.directMessage ?? "",
      l.drafts?.coldEmail?.subject ?? "",
      l.drafts?.coldEmail?.body ?? "",
      l.drafts?.safetyTip ?? "",
      l.status,
      l.createdAt ? new Date(l.createdAt).toISOString() : "",
    ]
      .map(csvCell)
      .join(",")
  );

  const csv = [header.join(","), ...csvRows].join("\n");

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="velosig-leads-${businessId.slice(0, 8)}.csv"`,
    },
  });
}
