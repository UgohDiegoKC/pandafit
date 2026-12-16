import { json, withUser } from "@/lib/api/http";
import { startOrResumeWorkout } from "@/lib/services/workouts";

export const runtime = "nodejs";

/** POST /api/v1/plan/days/:dayId/start → {sessionId, resumed}. Resumes an unfinished session for that day. */
export const POST = withUser<{ dayId: string }>(async (_req, user, { dayId }) => json(await startOrResumeWorkout(user.id, dayId)));
