import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, leadAlerts } from "@/db";
import { getDbUser } from "@/lib/businesses";
import { isSafeWebhookUrl } from "@/lib/alerts/webhook";

export async function GET() {
  const user = await getDbUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const alerts = await db
    .select()
    .from(leadAlerts)
    .where(eq(leadAlerts.userId, user.id))
    .orderBy(leadAlerts.createdAt);

  return NextResponse.json({ alerts });
}

export async function POST(req: Request) {
  const user = await getDbUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const { id, businessId, webhookUrl, webhookType, minScore, notifyOnEmailFound, enabled } = body;

    if (!webhookUrl || typeof webhookUrl !== "string" || !isSafeWebhookUrl(webhookUrl)) {
      return NextResponse.json({ error: "Invalid webhook URL." }, { status: 400 });
    }

    if (id) {
      const [updated] = await db
        .update(leadAlerts)
        .set({
          businessId: businessId || null,
          webhookUrl,
          webhookType: webhookType || "generic",
          minScore: typeof minScore === "number" ? minScore : 80,
          notifyOnEmailFound: notifyOnEmailFound ?? true,
          enabled: enabled ?? true,
          updatedAt: new Date(),
        })
        .where(and(eq(leadAlerts.id, id), eq(leadAlerts.userId, user.id)))
        .returning();

      return NextResponse.json({ alert: updated });
    }

    const [created] = await db
      .insert(leadAlerts)
      .values({
        userId: user.id,
        businessId: businessId || null,
        webhookUrl,
        webhookType: webhookType || "generic",
        minScore: typeof minScore === "number" ? minScore : 80,
        notifyOnEmailFound: notifyOnEmailFound ?? true,
        enabled: enabled ?? true,
      })
      .returning();

    return NextResponse.json({ alert: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message || "Failed to process request" }, { status: 500 });
  }
}
