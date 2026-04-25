import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import type { User } from "../../drizzle/schema";
import { sdk } from "./sdk";
import { getGuestTokenFromRequest, verifyGuestToken, type GuestPayload } from "./guestAuth";

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: User | null;
  guest: GuestPayload | null;
};

export async function createContext(
  opts: CreateExpressContextOptions
): Promise<TrpcContext> {
  let user: User | null = null;
  let guest: GuestPayload | null = null;

  try {
    user = await sdk.authenticateRequest(opts.req);
  } catch {
    // Authentication is optional for public procedures.
    user = null;
  }

  if (!user) {
    const guestToken = getGuestTokenFromRequest(opts.req);
    guest = await verifyGuestToken(guestToken);
  }

  return {
    req: opts.req,
    res: opts.res,
    user,
    guest,
  };
}
