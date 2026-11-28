import { getDbUser } from "@/lib/businesses";
import { getUsage } from "@/lib/plans";

export async function GET() {
  const user = await getDbUser();
  if (!user) return Response.json({ error: "Please sign in again." }, { status: 401 });
  return Response.json(await getUsage(user.id), { headers: { "Cache-Control": "private, no-store" } });
}
