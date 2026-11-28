import { getDbUser } from "@/lib/businesses";
import { getPreviewUrl } from "@/lib/computer/client";
import { computerErrorResponse, getRunningComputer } from "@/lib/computer/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST { viewOnly?: boolean, fresh?: boolean } → { url } for the user's running computer.
 * The only CloudHike data the browser ever receives. Never starts a computer.
 */
export async function POST(request: Request) {
  const user = await getDbUser();
  if (!user) return Response.json({ error: "Please sign in again." }, { status: 401 });
  const body = ((await request.json().catch(() => null)) ?? {}) as { viewOnly?: unknown; fresh?: unknown };
  const row = await getRunningComputer(user.id);
  if (!row) return Response.json({ error: "Your cloud computer is not running.", state: "stopped" }, { status: 409 });
  try {
    const url = await getPreviewUrl(row.computerId, body.viewOnly !== false, { fresh: body.fresh === true });
    return Response.json({ url }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return computerErrorResponse(err);
  }
}
