import { z } from "zod";
import { getDbUser } from "@/lib/businesses";
import { readPage, screenshot } from "@/lib/computer/client";
import { computerErrorResponse, getRunningComputer, setConnection } from "@/lib/computer/store";
import { geminiLookJson } from "@/lib/ai/vision";
import { SOCIAL_CONFIG, isSocialPlatform } from "@/lib/social-platforms";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 90;

const schema = z.object({
  loggedIn: z.unknown().optional().transform((v) => v === true || v === "true"),
  handle: z
  .unknown()
  .optional()
    .transform((v) => (typeof v === "string" && v.trim() && !/^(null|unknown|n\/a)$/i.test(v.trim()) ? v.trim().slice(0, 80) : null)),
});

/** POST { platform } → looks at the screen and asks Gemini whether the user is signed in. */
export async function POST(request: Request) {
  const user = await getDbUser();
  if (!user) return Response.json({ error: "Please sign in again." }, { status: 401 });
  const { platform } = ((await request.json().catch(() => null)) ?? {}) as { platform?: unknown };
  if (!isSocialPlatform(platform)) return Response.json({ error: "Unknown platform." }, { status: 400 });

  const row = await getRunningComputer(user.id);
  if (!row) return Response.json({ error: "Your cloud computer is not running. Start it and sign in again." }, { status: 409 });

  const label = SOCIAL_CONFIG[platform].label;
  try {
    const [shot, page] = await Promise.all([screenshot(row.computerId).catch(() => null), readPage(row.computerId, { clipboardFallback: false }).catch(() => null)]);
    const text = [
      `Platform: ${label} (${SOCIAL_CONFIG[platform].hosts.join(", ")})`,
      page?.url && `Current URL: ${page.url}`,
      page?.title && `Page title: ${page.title}`,
      page?.text && `Visible page text:\n${page.text.slice(0, 5000)}`,
      shot ? "A screenshot of the screen is attached." : "",
    ]
      .filter(Boolean)
      .join("\n\n");

    const result = await geminiLookJson(
      schema,
      `You check a browser screen. Is the user logged in to ${label}? Signs of being logged in: a home feed, the user's avatar/profile menu, "Post"/"Start a post" buttons, no "Log in"/"Sign up" prompts. A login form, sign-up wall, 2FA/verification prompt or CAPTCHA means NOT logged in (yet). If the screen shows a different site, answer false.
If logged in and the account's handle or name is visible, return it as "handle".
Reply with ONLY JSON: {"loggedIn": boolean, "handle": string | null}`,
      text,
      shot,
      { signal: AbortSignal.timeout(60_000) }
    );

    if (result?.loggedIn) {
      await setConnection(user.id, platform, "connected", { accountHandle: result.handle, verified: true });
      return Response.json({ status: "connected", accountHandle: result.handle });
    }
    await setConnection(user.id, platform, "connecting");
    return Response.json({
      status: "connecting",
      message: `We couldn't confirm you're signed in to ${label} yet. Finish signing in (including any verification step), then click "I'm signed in" again.`,
    });
  } catch (err) {
    return computerErrorResponse(err);
  }
}
