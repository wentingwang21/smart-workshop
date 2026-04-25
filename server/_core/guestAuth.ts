import { SignJWT, jwtVerify } from "jose";
import { parse as parseCookieHeader } from "cookie";
import type { Request } from "express";
import { ENV } from "./env";

export const GUEST_COOKIE_NAME = "guest_session";

export type GuestPayload = {
  type: "guest";
  sessionId: number;
  guestName: string;
  participantId: number;
  role?: "moderator" | "participant";
};

function getSecret() {
  return new TextEncoder().encode(ENV.cookieSecret + "_guest");
}

export async function signGuestToken(payload: GuestPayload): Promise<string> {
  const expirationSeconds = Math.floor(Date.now() / 1000) + 60 * 60 * 24; // 24h
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setExpirationTime(expirationSeconds)
    .sign(getSecret());
}

export async function verifyGuestToken(token: string | undefined | null): Promise<GuestPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSecret(), { algorithms: ["HS256"] });
    if (
      payload.type === "guest" &&
      typeof payload.sessionId === "number" &&
      typeof payload.guestName === "string" &&
      typeof payload.participantId === "number"
    ) {
      return {
        type: "guest",
        sessionId: payload.sessionId as number,
        guestName: payload.guestName as string,
        participantId: payload.participantId as number,
        role: payload.role as "moderator" | "participant" | undefined,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function getGuestTokenFromRequest(req: Request): string | undefined {
  const cookies = parseCookieHeader(req.headers.cookie ?? "");
  return cookies[GUEST_COOKIE_NAME];
}
