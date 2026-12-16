import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { json, parseBody, readJson, withUser } from "@/lib/api/http";
import { getPrefs } from "@/lib/notify/service";
import { isValidTimeZone } from "@/lib/tz";

export const runtime = "nodejs";

const shape = (p: Awaited<ReturnType<typeof getPrefs>>) => ({
  timezone: p.timezone, emailEnabled: p.emailEnabled, pushEnabled: p.pushEnabled, gymReminders: p.gymReminders,
  breakReminders: p.breakReminders, checkinReminders: p.checkinReminders,
  gymTimeMin: p.gymTimeMin, gymLeadMin: p.gymLeadMin, quietStartMin: p.quietStartMin, quietEndMin: p.quietEndMin,
});

/** GET /api/v1/notification-prefs → reminder settings. Times are minutes after local midnight in `timezone`. */
export const GET = withUser(async (_req, user) => json({ prefs: shape(await getPrefs(user.id)) }), { allowUnonboarded: true });

const LEAD_TIMES = [15, 30, 60, 90, 120, 180];
const minute = z.number().int().min(0).max(1439);
const patch = z.object({
  timezone: z.string().refine(isValidTimeZone, "Unknown time zone").optional(),
  emailEnabled: z.boolean().optional(), pushEnabled: z.boolean().optional(), gymReminders: z.boolean().optional(),
  breakReminders: z.boolean().optional(), checkinReminders: z.boolean().optional(),
  gymTimeMin: minute.optional(), quietStartMin: minute.optional(), quietEndMin: minute.optional(),
  gymLeadMin: z.number().int().refine((n) => LEAD_TIMES.includes(n), "Pick a reminder lead time from the list.").optional(),
}).strict();

/** PATCH /api/v1/notification-prefs {any subset} → {prefs}. Send `timezone` on app launch so reminders follow travel. */
export const PATCH = withUser(async (req, user) => {
  const changes = parseBody(patch, await readJson(req));
  await getPrefs(user.id);
  if (Object.keys(changes).length) await db.update(schema.notificationPrefs).set({ ...changes, updatedAt: new Date() }).where(eq(schema.notificationPrefs.userId, user.id));
  return json({ prefs: shape(await getPrefs(user.id)) });
}, { allowUnonboarded: true });
