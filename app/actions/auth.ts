"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import {
  SESSION_COOKIE,
  clearSessionCookie,
  fetchSession,
  primeSessionCache,
  revokeSession,
  setSessionCookie,
  signInWithEmail,
  signUpWithEmail,
  syncUser,
} from "@/lib/auth";

export type AuthState = { error?: string } | undefined;

export async function signUpAction(_: AuthState, formData: FormData): Promise<AuthState> {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!name) return { error: "Please enter your name." };
  if (!email) return { error: "Please enter your email." };
  if (password.length < 8) return { error: "Password must be at least 8 characters." };

  try {
    const { token, user } = await signUpWithEmail(name, email, password);
    await syncUser({ ...user, name: user.name ?? name }, "email");
    primeSessionCache(token, { ...user, name: user.name ?? name });
    await setSessionCookie(token);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not create your account." };
  }
  redirect("/dashboard");
}

export async function signInAction(_: AuthState, formData: FormData): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Please enter your email and password." };

  try {
    const { token, user } = await signInWithEmail(email, password);
    await syncUser(user, "email");
    primeSessionCache(token, user);
    await setSessionCookie(token);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not sign you in." };
  }
  redirect("/dashboard");
}

/** Called by /auth/callback after Google sign-in with the token from the URL fragment. */
export async function completeSocialSignIn(token: string): Promise<AuthState> {
  const session = await fetchSession(token);
  if (!session) return { error: "Google sign-in could not be verified. Please try again." };
  try {
    await syncUser(session.user, "google");
  } catch {
    return { error: "Could not save your account. Please try again." };
  }
  await setSessionCookie(token);
  return undefined;
}

export async function devSignInAction(): Promise<void> {
  if (process.env.NODE_ENV === "production") return;
  await setSessionCookie("dev_session");
  redirect("/dashboard");
}

export async function signOutAction() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (token) await revokeSession(token);
  await clearSessionCookie();
  redirect("/sign-in");
}
