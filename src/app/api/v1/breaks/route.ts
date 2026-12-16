import { z } from "zod";
import { json, parseBody, readJson, withUser } from "@/lib/api/http";
import { startBreak } from "@/lib/services/breaks";

export const runtime = "nodejs";

/** POST /api/v1/breaks {endsOn: "YYYY-MM-DD", reason?} → 201 {break}. Pauses the streak until endsOn. */
export const POST = withUser(async (req, user) => {
  const { endsOn, reason } = parseBody(z.object({ endsOn: z.string(), reason: z.string().max(120).optional() }), await readJson(req));
  return json({ break: await startBreak(user.id, endsOn, reason) }, 201);
});
