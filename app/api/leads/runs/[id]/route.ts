import { getDbUser } from "@/lib/businesses";
import { getRunForUser } from "@/lib/leads";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getDbUser();
  if (!user) return Response.json({ error: "Please sign in again." }, { status: 401 });
  const run = await getRunForUser(user.id, (await params).id);
  if (!run) return Response.json({ error: "Run not found." }, { status: 404 });
  return Response.json({ run }, { headers: { "cache-control": "no-store" } });
}
