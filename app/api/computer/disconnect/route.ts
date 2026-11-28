import { getDbUser } from "@/lib/businesses";
import { setConnection } from "@/lib/computer/store";
import { isSocialPlatform } from "@/lib/social-platforms";

export const dynamic = "force-dynamic";

/**
 * POST { platform } → Scout stops using that account. (The browser session itself stays in the
 * computer's Chrome profile until the user signs out there.)
 */
export async function POST(request: Request) {
  const user = await getDbUser();
  if (!user) return Response.json({ error: "Please sign in again." }, { status: 401 });
  const { platform } = ((await request.json().catch(() => null)) ?? {}) as { platform?: unknown };
  if (!isSocialPlatform(platform)) return Response.json({ error: "Unknown platform." }, { status: 400 });
  await setConnection(user.id, platform, "not_connected", { accountHandle: null });
  return Response.json({ status: "not_connected" });
}
