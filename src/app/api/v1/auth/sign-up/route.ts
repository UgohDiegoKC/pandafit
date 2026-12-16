import { z } from "zod";
import { issueToken, TOKEN_TTL_SEC } from "@/lib/auth";
import { handle, json, parseBody, readJson } from "@/lib/api/http";
import { createAccount, publicUser } from "@/lib/services/account";

export const runtime = "nodejs";

const body = z.object({
  name: z.string(), email: z.string(), password: z.string(),
  acceptedTerms: z.literal(true, { error: "Please accept the terms to continue." }),
});

/** POST /api/v1/auth/sign-up {name, email, password, acceptedTerms: true} → 201 {token, expiresIn, user} */
export async function POST(req: Request) {
  return handle(async () => {
    const input = parseBody(body, await readJson(req));
    const user = await createAccount(input);
    return json({ token: await issueToken(user.id), expiresIn: TOKEN_TTL_SEC, user: publicUser(user) }, 201);
  });
}
