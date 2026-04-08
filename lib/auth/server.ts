import { cookies } from "next/headers";

import { AUTH_COOKIE_NAME, type SessionPayload, signSessionToken, verifySessionToken } from "@/lib/auth/session";
import { env } from "@/lib/env";

export class UnauthorizedError extends Error {
  constructor(message = "Unauthorized") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

const cookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: env.sessionDays * 24 * 60 * 60,
};

export const getSession = async (): Promise<SessionPayload | null> => {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;

  if (!token) {
    return null;
  }

  return verifySessionToken(token);
};

export const requireSession = async (): Promise<SessionPayload> => {
  const session = await getSession();
  if (!session) {
    throw new UnauthorizedError();
  }
  return session;
};

export const setSessionCookie = async (payload: SessionPayload): Promise<void> => {
  const cookieStore = await cookies();
  const token = await signSessionToken(payload);
  cookieStore.set(AUTH_COOKIE_NAME, token, cookieOptions);
};

export const clearSessionCookie = async (): Promise<void> => {
  const cookieStore = await cookies();
  cookieStore.delete(AUTH_COOKIE_NAME);
};
