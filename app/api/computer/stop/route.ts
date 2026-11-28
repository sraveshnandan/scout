import { getDbUser } from "@/lib/businesses";
import { computerErrorResponse, stopUserComputer } from "@/lib/computer/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST → stops the computer. Files and sign-ins are kept; nothing is charged while stopped. */
export async function POST() {
  const user = await getDbUser();
  if (!user) return Response.json({ error: "Please sign in again." }, { status: 401 });
  try {
    await stopUserComputer(user.id);
    return Response.json({ state: "stopped" });
  } catch (err) {
    return computerErrorResponse(err);
  }
}
