import { getDbUser } from "@/lib/businesses";
import { getDashboardData, getOwnedBusiness } from "@/lib/leads";

export const dynamic = "force-dynamic";

/** GET ?businessId= → stats, leads per day (7 days), count per platform, 5 most recent leads. */
export async function GET(request: Request) {
  const user = await getDbUser();
  if (!user) return Response.json({ error: "Please sign in again." }, { status: 401 });
  const business = await getOwnedBusiness(user.id, new URL(request.url).searchParams.get("businessId"));
  if (!business) return Response.json({ error: "Business not found." }, { status: 404 });
  return Response.json(await getDashboardData(business.id), { headers: { "cache-control": "no-store" } });
}
