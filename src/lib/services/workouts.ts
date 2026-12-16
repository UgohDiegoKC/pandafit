import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { track } from "@/lib/analytics";
import { CATALOG_BY_SLUG, getExercise, isTimed } from "@/lib/catalog";
import { detectPRs } from "@/lib/progress";
import { applySafety, PlanValidationError } from "@/lib/plan/safety";
import { getActivePlan, profileToPlannerInput, savePlan, storedPlanToDraft } from "@/lib/plan/service";
import { planExerciseSchema } from "@/lib/plan/types";
import { getLastPerformance, getMonthBest, getPRs } from "@/lib/queries";
import { InputError } from "./errors";

async function ownedDay(userId: string, dayId: string) {
  const plan = await getActivePlan(userId);
  const day = plan?.days.find((d) => d.id === dayId);
  if (!plan || !day) throw new InputError("Workout not found.", undefined, 404, "not_found");
  return { plan, day };
}

/** Starts a workout for a plan day, or resumes the unfinished one for that day. */
export async function startOrResumeWorkout(userId: string, dayId: string) {
  const { day } = await ownedDay(userId, dayId);
  const open = await db.query.workoutSessions.findFirst({
    where: and(eq(schema.workoutSessions.userId, userId), eq(schema.workoutSessions.planDayId, dayId), isNull(schema.workoutSessions.completedAt)),
  });
  const id = open?.id ?? (await db.insert(schema.workoutSessions).values({ userId, planDayId: day.id, title: day.title, startedAt: new Date() }).returning())[0].id;
  await track("workout_started", userId, { resumed: !!open });
  return { sessionId: id, resumed: !!open };
}

export const dayEditSchema = z.object({
  title: z.string().trim().min(1).max(60),
  exercises: z.array(planExerciseSchema).min(2, "Keep at least 2 exercises.").max(8, "Keep it to 8 exercises or fewer."),
});

/** Saves edits to one plan day (re-runs the safety rules). Returns the new day id, since saving creates a new plan version. */
export async function editPlanDay(userId: string, dayId: string, payload: unknown): Promise<string> {
  const parsed = dayEditSchema.safeParse(payload);
  if (!parsed.success) throw new InputError(parsed.error.issues[0].message);
  const { plan, day } = await ownedDay(userId, dayId);
  const profile = await db.query.profiles.findFirst({ where: eq(schema.profiles.userId, userId) });
  if (!profile) throw new InputError("Profile missing.", undefined, 409, "onboarding_incomplete");

  const draft = storedPlanToDraft(plan);
  draft.days[day.position] = { ...draft.days[day.position], title: parsed.data.title, exercises: parsed.data.exercises };
  let safe;
  try {
    safe = applySafety(draft, profileToPlannerInput(profile));
  } catch (e) {
    throw new InputError(e instanceof PlanValidationError ? e.message : "Couldn't save those changes.");
  }
  await savePlan(userId, safe, { source: "edited", model: plan.model });
  await track("plan_edited", userId, { exercises: parsed.data.exercises.length });
  const fresh = await getActivePlan(userId);
  return fresh!.days[day.position].id;
}

/** Everything the workout logger needs for one session: targets, history hints and any sets already saved. */
export async function getWorkoutDetail(userId: string, sessionId: string) {
  const session = await db.query.workoutSessions.findFirst({ where: and(eq(schema.workoutSessions.id, sessionId), eq(schema.workoutSessions.userId, userId)) });
  if (!session) return null;
  const plan = await getActivePlan(userId);
  const day = plan?.days.find((d) => d.id === session.planDayId) ?? null;

  const logged = await db.select().from(schema.setLogs).where(eq(schema.setLogs.sessionId, session.id));
  // A completed session can outlive its plan version; fall back to the slugs it logged.
  const slugs = day ? day.exercises.map((e) => e.exerciseSlug) : [...new Set(logged.map((l) => l.exerciseSlug))];
  const [last, monthBest, prs] = await Promise.all([getLastPerformance(userId, slugs), getMonthBest(userId, slugs), getPRs(userId, slugs)]);

  const exercises = slugs.map((slug) => {
    const target = day?.exercises.find((e) => e.exerciseSlug === slug);
    const lp = last.get(slug);
    const saved = logged.filter((l) => l.exerciseSlug === slug).sort((a, b) => a.setNumber - b.setNumber);
    const maxWeightPr = prs.find((p) => p.exerciseSlug === slug && p.kind === "max_weight");
    const targetSets = target?.sets ?? saved.length;
    return {
      slug,
      name: getExercise(slug)?.name ?? slug,
      timed: isTimed(slug),
      targetSets,
      repsMin: target?.repsMin ?? null,
      repsMax: target?.repsMax ?? null,
      restSec: target?.restSec ?? null,
      guidance: target?.weightGuidance ?? null,
      notes: target?.notes ?? null,
      last: lp ? { weightKg: lp.weightKg, reps: lp.reps, sets: lp.sets } : null,
      monthBest: monthBest.get(slug) ?? null,
      prWeightKg: maxWeightPr?.value ?? null,
      sets: saved.length
        ? saved.map((s) => ({ setNumber: s.setNumber, weightKg: s.weightKg, reps: s.reps, completed: s.completed }))
        : Array.from({ length: targetSets }, (_, i) => ({ setNumber: i + 1, weightKg: lp?.weightKg ?? 0, reps: lp?.reps ?? target?.repsMax ?? 0, completed: false })),
    };
  });

  return {
    session: { id: session.id, title: session.title, planDayId: session.planDayId, startedAt: session.startedAt, completedAt: session.completedAt, durationSec: session.durationSec, inActivePlan: !!day },
    exercises,
  };
}

export const sessionSaveSchema = z.object({
  complete: z.boolean(),
  durationSec: z.number().int().min(0).max(6 * 3600),
  sets: z.array(z.object({
    exerciseSlug: z.string().refine((s) => CATALOG_BY_SLUG.has(s), "Unknown exercise"),
    setNumber: z.number().int().min(1).max(20),
    weightKg: z.number().min(0).max(600),
    reps: z.number().int().min(0).max(300),
    completed: z.boolean(),
  })).max(200),
});

/**
 * Saves logged sets (idempotent: replaces the session's sets).
 * With complete=true, closes the session and records any new personal bests.
 * Returns null when the session isn't this user's.
 */
export async function saveSession(userId: string, id: string, body: z.infer<typeof sessionSaveSchema>) {
  const session = await db.query.workoutSessions.findFirst({ where: and(eq(schema.workoutSessions.id, id), eq(schema.workoutSessions.userId, userId)) });
  if (!session) throw new InputError("Workout not found.", undefined, 404, "not_found");
  const { sets, complete, durationSec } = body;
  const user = { id: userId };

  const result = await db.transaction(async (tx) => {
    await tx.delete(schema.setLogs).where(eq(schema.setLogs.sessionId, id));
    if (sets.length) await tx.insert(schema.setLogs).values(sets.map((s) => ({ ...s, sessionId: id })));

    if (!complete) return { records: [] };

    const now = new Date();
    await tx.update(schema.workoutSessions).set({ completedAt: session.completedAt ?? now, durationSec }).where(eq(schema.workoutSessions.id, id));

    // PRs are only computed once per session to avoid duplicate celebrations on re-save.
    if (session.completedAt) return { records: [] };
    const slugs = [...new Set(sets.map((s) => s.exerciseSlug))];
    const existing = slugs.length
      ? (await tx.select().from(schema.personalRecords).where(eq(schema.personalRecords.userId, user.id))).filter((p) => slugs.includes(p.exerciseSlug))
      : [];
    const { records, baselines } = detectPRs(sets, existing);
    for (const pr of [...records, ...baselines]) {
      const values = { userId: user.id, exerciseSlug: pr.exerciseSlug, kind: pr.kind, value: pr.value, weightKg: pr.weightKg, reps: pr.reps, sessionId: id, achievedAt: now };
      await tx.insert(schema.personalRecords).values(values).onConflictDoUpdate({
        target: [schema.personalRecords.userId, schema.personalRecords.exerciseSlug, schema.personalRecords.kind],
        set: { value: pr.value, weightKg: pr.weightKg, reps: pr.reps, sessionId: id, achievedAt: now },
      });
    }
    return { records };
  });

  if (complete && !session.completedAt) {
    await track("workout_completed", user.id, { sets: sets.filter((s) => s.completed).length, minutes: Math.round(durationSec / 60), prs: result.records.length });
    for (const r of result.records) await track("pr_achieved", user.id, { kind: r.kind });
  }
  return result;
}

/** Discards an unfinished session. Completed sessions are kept. */
export async function discardSession(userId: string, id: string) {
  const session = await db.query.workoutSessions.findFirst({ where: and(eq(schema.workoutSessions.id, id), eq(schema.workoutSessions.userId, userId)) });
  if (!session) throw new InputError("Workout not found.", undefined, 404, "not_found");
  if (session.completedAt) throw new InputError("Completed workouts are kept.", undefined, 409, "completed_sessions_are_kept");
  await db.delete(schema.workoutSessions).where(eq(schema.workoutSessions.id, id));
}
