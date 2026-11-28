import { NextResponse } from "next/server";
import { getDbUser } from "@/lib/businesses";
import { sendTestAlert } from "@/lib/alerts/webhook";

export async function POST(req: Request) {
  const user = await getDbUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { webhookUrl, webhookType } = await req.json();
    if (!webhookUrl) {
      return NextResponse.json({ error: "webhookUrl is required" }, { status: 400 });
    }

    const result = await sendTestAlert(webhookUrl, webhookType);
    return NextResponse.json(result, { status: result.success ? 200 : 400 });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message || "Failed to send test alert" }, { status: 500 });
  }
}
