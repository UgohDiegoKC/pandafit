import { json, withUser } from "@/lib/api/http";
import { getExercise, isTimed } from "@/lib/catalog";
import { getActivePlan } from "@/lib/plan/service";

export const runtime = "nodejs";

/** GET /api/v1/plan → {plan} with days and exercises (exercise names included), or {plan: null}. */
export const GET = withUser(async (_req, user) => {
  const plan = await getActivePlan(user.id);
  if (!plan) return json({ plan: null });
  return json({
    plan: {
      id: plan.id, name: plan.name, summary: plan.summary, rationale: plan.rationale, source: plan.source,
      safetyNotes: plan.safetyNotes, createdAt: plan.createdAt,
      days: plan.days.map((d) => ({
        id: d.id, position: d.position, weekday: d.weekday, title: d.title, focus: d.focus, estMinutes: d.estMinutes,
        exercises: d.exercises.map((e) => ({
          id: e.id, position: e.position, slug: e.exerciseSlug, name: getExercise(e.exerciseSlug)?.name ?? e.exerciseSlug, timed: isTimed(e.exerciseSlug),
          sets: e.sets, repsMin: e.repsMin, repsMax: e.repsMax, restSec: e.restSec, weightGuidance: e.weightGuidance, notes: e.notes,
        })),
      })),
    },
  });
});
