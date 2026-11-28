import { getDbUser } from "@/lib/businesses";
import { getLatestRun, getOwnedBusiness } from "@/lib/leads";

export const dynamic = "force-dynamic";

/** GET ?businessId= → { run } (null when the business has never run). */
export async function GET(request: Request) {
  const user = await getDbUser();
  if (!user) return Response.json({ error: "Please sign in again." }, { status: 401 });
  const business = await getOwnedBusiness(user.id, new URL(request.url).searchParams.get("businessId"));
  if (!business) return Response.json({ error: "Business not found." }, { status: 404 });
  return Response.json({ run: await getLatestRun(business.id) }, { headers: { "cache-control": "no-store" } });
}
