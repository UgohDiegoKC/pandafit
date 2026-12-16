import { apiError, json, parseBody, readJson, withUser } from "@/lib/api/http";
import { discardSession, getWorkoutDetail, saveSession, sessionSaveSchema } from "@/lib/services/workouts";

export const runtime = "nodejs";

type P = { id: string };

/** GET /api/v1/sessions/:id → {session, exercises}: targets, last-time and best hints, and saved or pre-filled sets. */
export const GET = withUser<P>(async (_req, user, { id }) => {
  const detail = await getWorkoutDetail(user.id, id);
  return detail ? json(detail) : apiError(404, "not_found");
});

/**
 * PUT /api/v1/sessions/:id {complete, durationSec, sets: [{exerciseSlug, setNumber, weightKg, reps, completed}]}
 * Idempotent; safe to call repeatedly while logging. complete=true closes it → {records: new PRs}.
 */
export const PUT = withUser<P>(async (req, user, { id }) => json(await saveSession(user.id, id, parseBody(sessionSaveSchema, await readJson(req)))));

/** DELETE /api/v1/sessions/:id → discards an unfinished workout. */
export const DELETE = withUser<P>(async (_req, user, { id }) => {
  await discardSession(user.id, id);
  return json({ ok: true });
});
