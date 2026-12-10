import { createCookieSessionStorage, redirect } from "@remix-run/node";

import { getDb } from "./db.server";
import type { Role, User } from "./types";

/**
 * MVP sign-in: pick a demo persona. The session only stores the user id, so swapping in
 * real authentication (SSO for Bloom staff, magic links for owners and bidders) only
 * changes how the id gets into the cookie.
 */
const storage = createCookieSessionStorage({
  cookie: {
    name: "pb_session",
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    secrets: [process.env.SESSION_SECRET ?? "powerbid-dev-secret"],
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 7,
  },
});

export async function getUser(request: Request): Promise<User | null> {
  const session = await storage.getSession(request.headers.get("Cookie"));
  const userId = session.get("userId");
  if (!userId) return null;
  return getDb().users.find((u) => u.id === userId) ?? null;
}

export async function requireUser(request: Request, roles?: Role[]): Promise<User> {
  const user = await getUser(request);
  if (!user) throw redirect("/");
  if (roles && !roles.includes(user.role)) {
    throw new Response("You don't have access to this page.", { status: 403 });
  }
  return user;
}

export async function signIn(request: Request, userId: string, redirectTo = "/portal") {
  const session = await storage.getSession(request.headers.get("Cookie"));
  session.set("userId", userId);
  return redirect(redirectTo, {
    headers: { "Set-Cookie": await storage.commitSession(session) },
  });
}

export async function signOut(request: Request) {
  const session = await storage.getSession(request.headers.get("Cookie"));
  return redirect("/", {
    headers: { "Set-Cookie": await storage.destroySession(session) },
  });
}
