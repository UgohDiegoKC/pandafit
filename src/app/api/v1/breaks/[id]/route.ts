import { z } from "zod";
import { json, parseBody, readJson, withUser } from "@/lib/api/http";
import { adjustBreak, endBreak } from "@/lib/services/breaks";

export const runtime = "nodejs";

/** PATCH /api/v1/breaks/:id {endsOn} to change the end date, or {end: true} to end it today. */
export const PATCH = withUser<{ id: string }>(async (req, user, { id }) => {
  const body = parseBody(z.union([z.object({ endsOn: z.string() }), z.object({ end: z.literal(true) })]), await readJson(req));
  if ("end" in body) await endBreak(user.id, id);
  else await adjustBreak(user.id, id, body.endsOn);
  return json({ ok: true });
});
