import { getDbUser } from "@/lib/businesses";
import { computersConfigured } from "@/lib/computer/client";
import { listConnections, markComputerViewed, refreshComputerState } from "@/lib/computer/store";

export const dynamic = "force-dynamic";

/**
 * GET [?viewing=1] → { configured, computer: { state } | null, connections }.
 * `viewing=1` is the Connect page's heartbeat: a finishing deep run won't stop a computer that's being viewed.
 */
export async function GET(request: Request) {
  const user = await getDbUser();
  if (!user) return Response.json({ error: "Please sign in again." }, { status: 401 });
  const configured = computersConfigured();
  const [row, connections] = await Promise.all([configured ? refreshComputerState(user.id) : null, listConnections(user.id)]);
  if (row && new URL(request.url).searchParams.get("viewing") === "1") await markComputerViewed(user.id);
  return Response.json(
    {
      configured,
      computer: row ? { state: row.state } : null,
      connections: connections.map((c) => ({
        platform: c.platform,
        status: c.status,
        accountHandle: c.accountHandle,
        lastVerifiedAt: c.lastVerifiedAt?.toISOString() ?? null,
      })),
    },
    { headers: { "cache-control": "no-store" } }
  );
}
