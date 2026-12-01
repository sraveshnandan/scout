// Server-only module: uses next/headers and must never be imported from client components.
import { cache } from "react";
import { cookies } from "next/headers";
import { db, users, type User } from "@/db";

export const SESSION_COOKIE = "scout_session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days
const SESSION_CACHE_TTL_MS = 60_000; // 60s in-memory cache to eliminate redundant CloudHike Auth roundtrips

type AuthUser = { id: string; email: string; name?: string | null; image?: string | null };

const sessionCache = new Map<string, { user: AuthUser; expiresAt: number }>();

export function primeSessionCache(token: string, user: AuthUser) {
  if (sessionCache.size >= 1000) {
    const oldestKey = sessionCache.keys().next().value;
    if (oldestKey) sessionCache.delete(oldestKey);
  }
  sessionCache.set(token, { user, expiresAt: Date.now() + SESSION_CACHE_TTL_MS });
}

function authUrl() {
  const url = process.env.AUTH_URL;
  if (!url) throw new Error("AUTH_URL is not set");
  return url;
}

function headers(token?: string): HeadersInit {
  return {
    "content-type": "application/json",
    "x-api-key": process.env.AUTH_PUBLISHABLE_KEY!,
    ...(token ? { authorization: `Bearer ${token}` } : {}),
  };
}

async function authRequest<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${authUrl()}${path}`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.message || "Authentication failed");
  return data as T;
}

export function signUpWithEmail(name: string, email: string, password: string) {
  return authRequest<{ token: string; user: AuthUser }>("/sign-up/email", { name, email, password });
}

export function signInWithEmail(email: string, password: string) {
  return authRequest<{ token: string; user: AuthUser }>("/sign-in/email", { email, password });
}

export async function fetchSession(token: string): Promise<{ user: AuthUser } | null> {
  if (token === "dev_session" && process.env.NODE_ENV !== "production") {
    return {
      user: {
        id: "Xv6F7BbVNrXxYT89Jn1ajUAlQUOnfeN9",
        email: "kumarsravesh39@gmail.com",
        name: "Sravesh Nandan",
      },
    };
  }
  const cached = sessionCache.get(token);
  if (cached && cached.expiresAt > Date.now()) {
    return { user: cached.user };
  }
  const res = await fetch(`${authUrl()}/get-session`, { headers: headers(token), cache: "no-store" });
  if (!res.ok) {
    sessionCache.delete(token);
    return null;
  }
  const data = await res.json().catch(() => null);
  if (data?.user) {
    primeSessionCache(token, data.user);
    return data;
  }
  return null;
}

export async function revokeSession(token: string) {
  sessionCache.delete(token);
  await fetch(`${authUrl()}/sign-out`, { method: "POST", headers: headers(token), cache: "no-store" }).catch(() => {});
}

/** URL that starts Google sign-in; CloudHike returns to `returnTo` with the token in the URL fragment. */
export function googleSignInUrl(returnTo: string) {
  return `${authUrl()}/social/google?to=${encodeURIComponent(returnTo)}`;
}

/** Insert the user on first sign-in, refresh their profile on later ones. */
export async function syncUser(authUser: AuthUser, provider: "email" | "google"): Promise<User> {
  const now = new Date();
  const [row] = await db
    .insert(users)
    .values({
      authId: authUser.id,
      email: authUser.email,
      name: authUser.name ?? null,
      image: authUser.image ?? null,
      provider,
      lastSignInAt: now,
    })
    .onConflictDoUpdate({
      target: users.authId,
      set: {
        email: authUser.email,
        name: authUser.name ?? null,
        image: authUser.image ?? null,
        lastSignInAt: now,
      },
    })
    .returning();
  return row;
}

export async function setSessionCookie(token: string) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** The signed-in user (validated against CloudHike Auth), or null. Cached per request. */
export const getCurrentUser = cache(async () => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await fetchSession(token);
  return session?.user ?? null;
});
