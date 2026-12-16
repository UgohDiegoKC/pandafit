import "server-only";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { track } from "@/lib/analytics";
import { activeBreak, isoDate, DAY_MS } from "@/lib/progress";
import { InputError } from "./errors";

export const MAX_BREAK_DAYS = 42;
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

export async function startBreak(userId: string, endsOn: string, reason?: string | null) {
  const today = isoDate(new Date());
  if (!isDate(endsOn) || endsOn < today) throw new InputError("Pick an end date from today onwards.");
  if (new Date(endsOn).getTime() - new Date(today).getTime() > MAX_BREAK_DAYS * DAY_MS) throw new InputError(`Breaks can be up to ${MAX_BREAK_DAYS / 7} weeks.`);
  const existing = await db.select().from(schema.breaks).where(eq(schema.breaks.userId, userId));
  if (activeBreak(existing, today)) throw new InputError("You're already on a break — end or adjust it first.", undefined, 409, "already_on_break");
  const [row] = await db.insert(schema.breaks).values({ userId, startsOn: today, endsOn, reason: reason?.slice(0, 120) || null }).returning();
  await track("break_started", userId, { days: Math.round((new Date(endsOn).getTime() - new Date(today).getTime()) / DAY_MS) + 1 });
  return row;
}

async function ownBreak(userId: string, id: string) {
  const row = await db.query.breaks.findFirst({ where: and(eq(schema.breaks.id, id), eq(schema.breaks.userId, userId)) });
  if (!row) throw new InputError("Break not found.", undefined, 404, "not_found");
  return row;
}

export async function adjustBreak(userId: string, id: string, endsOn: string) {
  if (!isDate(endsOn) || endsOn < isoDate(new Date())) throw new InputError("Pick an end date from today onwards.");
  await ownBreak(userId, id);
  await db.update(schema.breaks).set({ endsOn }).where(and(eq(schema.breaks.id, id), eq(schema.breaks.userId, userId)));
  await track("break_adjusted", userId);
}

export async function endBreak(userId: string, id: string) {
  await ownBreak(userId, id);
  const yesterday = isoDate(new Date(Date.now() - DAY_MS));
  await db.update(schema.breaks).set({ endedEarlyOn: yesterday }).where(and(eq(schema.breaks.id, id), eq(schema.breaks.userId, userId)));
  await track("break_ended_early", userId);
}
