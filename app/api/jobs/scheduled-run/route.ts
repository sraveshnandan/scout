import { z } from "zod";
import { verifyCloudhikeSignature } from "@/lib/jobs/runner";
import { runScheduledSearch } from "@/lib/jobs/scheduler";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(request: Request) {
  const body = await request.text();
  if (!verifyCloudhikeSignature(body, request.headers.get("x-cloudhike-signature"))) {
    return Response.json({ error: "Invalid signature." }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return Response.json({ error: "Invalid schedule payload." }, { status: 400 });
  }
  const parsed = z.object({ scheduleId: z.uuid() }).safeParse(payload);
  if (!parsed.success) return Response.json({ error: "Invalid schedule payload." }, { status: 400 });

  const deliveryId = request.headers.get("x-cloudhike-run-id");
  const result = await runScheduledSearch(parsed.data.scheduleId, {
    source: "cloud",
    deliveryId: deliveryId && deliveryId.length <= 128 ? deliveryId : null,
  });
  return Response.json({ status: result.status });
}
