import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { track } from "@/lib/analytics";
import { onboardingSchema } from "@/lib/plan/types";
import { toCm, toKg } from "@/lib/units";
import { InputError, zodFieldErrors } from "./errors";
import type { User } from "./account";

/** Plausibility bounds (metric) — reject obvious typos rather than feed them to the planner. */
const BOUNDS = { weightKg: [30, 300], heightCm: [120, 230] } as const;

/** App builds from before multiple goals send a single `goal`. */
function withGoalList(raw: unknown) {
  if (!raw || typeof raw !== "object" || !("goal" in raw) || "goals" in raw) return raw;
  return { ...raw, goals: [raw.goal] };
}

/**
 * Validates and saves the onboarding questionnaire (also used to edit the profile later).
 * `raw` uses the same field names as the web form; numbers may be strings.
 */
export async function saveProfile(user: User, raw: unknown) {
  const parsed = onboardingSchema.safeParse(withGoalList(raw));
  if (!parsed.success) throw new InputError("Check the highlighted fields.", zodFieldErrors(parsed.error.issues));
  const d = parsed.data;
  const weightKg = toKg(d.weight, d.unitSystem);
  const heightCm = toCm(d.height, d.unitSystem);
  if (weightKg < BOUNDS.weightKg[0] || weightKg > BOUNDS.weightKg[1]) throw new InputError("Check your weight.", { weight: "That weight looks off — please double-check it and the unit." });
  if (heightCm < BOUNDS.heightCm[0] || heightCm > BOUNDS.heightCm[1]) throw new InputError("Check your height.", { height: "That height looks off — please double-check it and the unit." });

  const values = {
    age: d.age, sex: d.sex, weightKg, heightCm, goals: d.goals, experience: d.experience,
    gymDays: [...new Set(d.gymDays)].sort((a, b) => a - b), sessionMinutes: d.sessionMinutes,
    limitations: d.limitations?.trim() || null, healthConsentAt: new Date(), updatedAt: new Date(),
  };

  await db.insert(schema.profiles).values({ userId: user.id, ...values }).onConflictDoUpdate({ target: schema.profiles.userId, set: values });
  await db.update(schema.users).set({ unitSystem: d.unitSystem, onboardedAt: user.onboardedAt ?? new Date() }).where(eq(schema.users.id, user.id));

  await track(user.onboardedAt ? "profile_updated" : "onboarding_completed", user.id, {
    goal: d.goals[0], goals: d.goals.join(","), experience: d.experience, days: values.gymDays.length, minutes: d.sessionMinutes, limitations: !!values.limitations,
  });
  return { firstTime: !user.onboardedAt };
}

/** Also returns the lead goal as `goal`, for app builds from before multiple goals. */
export async function getProfile(userId: string) {
  const profile = await db.query.profiles.findFirst({ where: eq(schema.profiles.userId, userId) });
  return profile ? { ...profile, goal: profile.goals[0] } : null;
}
