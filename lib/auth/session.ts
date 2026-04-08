import { jwtVerify, SignJWT, type JWTPayload } from "jose";

import { env } from "@/lib/env";

const encoder = new TextEncoder();

export const AUTH_COOKIE_NAME = "readbuddy_session";

export interface SessionPayload {
  userId: string;
  email: string;
}

const getSecretKey = (): Uint8Array => {
  if (!env.authSecret || env.authSecret.length < 32) {
    throw new Error("AUTH_SECRET must be set and at least 32 characters");
  }

  return encoder.encode(env.authSecret);
};

export const signSessionToken = async (payload: SessionPayload): Promise<string> => {
  const jwtPayload: JWTPayload = {
    userId: payload.userId,
    email: payload.email,
  };

  return new SignJWT(jwtPayload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${env.sessionDays}d`)
    .sign(getSecretKey());
};

export const verifySessionToken = async (token: string): Promise<SessionPayload | null> => {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    const userId = typeof payload.userId === "string" ? payload.userId : "";
    const email = typeof payload.email === "string" ? payload.email : "";

    if (!userId || !email) {
      return null;
    }

    return { userId, email };
  } catch {
    return null;
  }
};
