import { getDbUser } from "@/lib/businesses";
import { getPreviewUrl, openUrl } from "@/lib/computer/client";
import { computerErrorResponse, markComputerViewed, setConnection, startUserComputer } from "@/lib/computer/store";
import { SOCIAL_CONFIG, isSocialPlatform } from "@/lib/social-platforms";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 180;

/**
 * POST { platform } → starts the user's computer, opens that platform's login page and returns an
 * interactive preview URL. The user signs in themselves — we never see or type their password.
 */
export async function POST(request: Request) {
  const user = await getDbUser();
  if (!user) return Response.json({ error: "Please sign in again." }, { status: 401 });
  const { platform } = ((await request.json().catch(() => null)) ?? {}) as { platform?: unknown };
  if (!isSocialPlatform(platform)) return Response.json({ error: "Unknown platform." }, { status: 400 });

  try {
    const computer = await startUserComputer(user.id);
    await openUrl(computer.id, SOCIAL_CONFIG[platform].loginUrl);
    await setConnection(user.id, platform, "connecting");
    await markComputerViewed(user.id);
    return Response.json({ state: computer.state, previewUrl: await getPreviewUrl(computer.id, false) });
  } catch (err) {
    return computerErrorResponse(err);
  }
}
