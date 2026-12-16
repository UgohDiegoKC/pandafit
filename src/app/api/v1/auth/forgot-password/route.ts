import { z } from "zod";
import { handle, json, parseBody, readJson } from "@/lib/api/http";
import { requestPasswordReset, RESET_GENERIC_MESSAGE } from "@/lib/services/account";

export const runtime = "nodejs";

/** POST /api/v1/auth/forgot-password {email} → always 200 with the same message. The link opens the web reset page. */
export async function POST(req: Request) {
  return handle(async () => {
    const { email } = parseBody(z.object({ email: z.string().max(320) }), await readJson(req));
    await requestPasswordReset(email);
    return json({ message: RESET_GENERIC_MESSAGE });
  });
}
