import { json, withUser } from "@/lib/api/http";
import { getExercise } from "@/lib/catalog";
import { getPRs, getProgressSummary } from "@/lib/queries";

export const runtime = "nodejs";

/** GET /api/v1/progress → streak, active break, 7-day stats, activity grid, breaks and personal records. */
export const GET = withUser(async (_req, user) => {
  const [p, prs] = await Promise.all([getProgressSummary(user.id), getPRs(user.id)]);
  return json({
    streakWeeks: p.streak,
    onBreak: p.onBreak,
    workouts7d: p.workouts7d,
    volume7dKg: p.volume7d,
    totalWorkouts: p.sessions.length,
    lastWorkoutAt: p.sessions[0]?.completedAt ?? null,
    grid: p.grid,
    breaks: p.breaks,
    personalRecords: prs.map((r) => ({ exerciseSlug: r.exerciseSlug, name: getExercise(r.exerciseSlug)?.name ?? r.exerciseSlug, kind: r.kind, value: r.value, weightKg: r.weightKg, reps: r.reps, achievedAt: r.achievedAt })),
  });
});
