import { z } from "zod";
import { issueToken, TOKEN_TTL_SEC } from "@/lib/auth";
import { apiError, handle, json, parseBody, readJson } from "@/lib/api/http";
import { authenticate, publicUser } from "@/lib/services/account";

export const runtime = "nodejs";

const body = z.object({ email: z.string().max(320), password: z.string().max(128) });

/** POST /api/v1/auth/sign-in {email, password} → {token, expiresIn, user} */
export async function POST(req: Request) {
  return handle(async () => {
    const { email, password } = parseBody(body, await readJson(req));
    const user = await authenticate(email, password);
    // Same answer for unknown email and wrong password (no account enumeration).
    if (!user) return apiError(401, "invalid_credentials", "That email and password don't match.");
    return json({ token: await issueToken(user.id), expiresIn: TOKEN_TTL_SEC, user: publicUser(user) });
  });
}
