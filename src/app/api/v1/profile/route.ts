import { json, readJson, withUser } from "@/lib/api/http";
import { getProfile, saveProfile } from "@/lib/services/profile";

export const runtime = "nodejs";

/**
 * PUT /api/v1/profile — the onboarding questionnaire (also used to edit it later).
 * Body: {age, sex, weight, height, unitSystem, goals: string[] (1 or 2, first one leads), experience, gymDays: number[], sessionMinutes, limitations?, healthConsent: true}
 * → {profile, firstTime}. After the first save, call POST /api/v1/plan/generate.
 */
export const PUT = withUser(async (req, user) => {
  const { firstTime } = await saveProfile(user, await readJson(req));
  return json({ profile: await getProfile(user.id), firstTime });
}, { allowUnonboarded: true });
