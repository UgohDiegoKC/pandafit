import { json, readJson, withUser } from "@/lib/api/http";
import { editPlanDay } from "@/lib/services/workouts";

export const runtime = "nodejs";

/**
 * PUT /api/v1/plan/days/:dayId {title, exercises: [{slug, sets, repsMin, repsMax, restSec, weightGuidance, notes?}]}
 * Saving creates a new plan version, so the response carries the day's new id.
 */
export const PUT = withUser<{ dayId: string }>(async (req, user, { dayId }) => json({ dayId: await editPlanDay(user.id, dayId, await readJson(req)) }));
