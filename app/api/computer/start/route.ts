import { getDbUser } from "@/lib/businesses";
import { ensureBrowser, getPreviewUrl } from "@/lib/computer/client";
import { computerErrorResponse, markComputerViewed, startUserComputer } from "@/lib/computer/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 180;

/** POST → starts (or creates) the user's computer, opens Chrome, returns an interactive preview URL. */
export async function POST() {
  const user = await getDbUser();
  if (!user) return Response.json({ error: "Please sign in again." }, { status: 401 });
  try {
    const computer = await startUserComputer(user.id);
    await ensureBrowser(computer.id);
    await markComputerViewed(user.id);
    return Response.json({ state: computer.state, previewUrl: await getPreviewUrl(computer.id, false) });
  } catch (err) {
    return computerErrorResponse(err);
  }
}
