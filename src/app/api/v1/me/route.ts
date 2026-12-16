import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { json, parseBody, readJson, withUser } from "@/lib/api/http";
import { track } from "@/lib/analytics";
import { deleteAccount, publicUser } from "@/lib/services/account";
import { getProfile } from "@/lib/services/profile";

export const runtime = "nodejs";

/** GET /api/v1/me → {user, profile} (profile is null before onboarding) */
export const GET = withUser(async (_req, user) => json({ user: publicUser(user), profile: await getProfile(user.id) }), { allowUnonboarded: true });

const patch = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  unitSystem: z.enum(["metric", "imperial"]).optional(),
  themePreference: z.enum(["light", "dark", "system"]).optional(),
}).strict();

/** PATCH /api/v1/me {name?, unitSystem?, themePreference?} → {user} */
export const PATCH = withUser(async (req, user) => {
  const changes = parseBody(patch, await readJson(req));
  if (Object.keys(changes).length) {
    await db.update(schema.users).set(changes).where(eq(schema.users.id, user.id));
    if (changes.themePreference) await track("theme_changed", user.id, { theme: changes.themePreference });
  }
  const fresh = await db.query.users.findFirst({ where: eq(schema.users.id, user.id) });
  return json({ user: publicUser(fresh!) });
}, { allowUnonboarded: true });

/** DELETE /api/v1/me {password} → permanently deletes the account and its data (App Store guideline 5.1.1(v)). */
export const DELETE = withUser(async (req, user) => {
  const { password } = parseBody(z.object({ password: z.string().max(128) }), await readJson(req));
  await deleteAccount(user, password);
  return json({ ok: true });
}, { allowUnonboarded: true });
