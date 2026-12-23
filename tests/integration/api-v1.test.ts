import { beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { resetDb } from "./helpers";
import * as signUp from "@/app/api/v1/auth/sign-up/route";
import * as signIn from "@/app/api/v1/auth/sign-in/route";
import * as me from "@/app/api/v1/me/route";
import * as profile from "@/app/api/v1/profile/route";
import * as plan from "@/app/api/v1/plan/route";
import * as startDay from "@/app/api/v1/plan/days/[dayId]/start/route";
import * as editDay from "@/app/api/v1/plan/days/[dayId]/route";
import * as session from "@/app/api/v1/sessions/[id]/route";
import * as sessions from "@/app/api/v1/sessions/route";
import * as progress from "@/app/api/v1/progress/route";
import * as breaks from "@/app/api/v1/breaks/route";
import * as breakOne from "@/app/api/v1/breaks/[id]/route";
import * as prefs from "@/app/api/v1/notification-prefs/route";
import { savePlan, profileToPlannerInput } from "@/lib/plan/service";
import { applySafety } from "@/lib/plan/safety";
import { generateFallbackPlan } from "@/lib/plan/fallback";

const BASE = "http://test.local/api/v1";
type Handler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;

async function call(h: Handler, opts: { token?: string; body?: unknown; params?: Record<string, string>; method?: string; query?: string } = {}) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (opts.token) headers.authorization = `Bearer ${opts.token}`;
  const req = new Request(BASE + (opts.query ?? ""), { method: opts.method ?? (opts.body === undefined ? "GET" : "POST"), headers, body: opts.body === undefined ? undefined : JSON.stringify(opts.body) });
  const res = await h(req, { params: Promise.resolve(opts.params ?? {}) });
  return { status: res.status, body: await res.json() };
}

const onboarding = {
  age: 31, sex: "male", weight: 80, height: 180, unitSystem: "metric", goals: ["build_muscle", "lose_fat"], experience: "beginner",
  gymDays: [1, 3, 5], sessionMinutes: 45, healthConsent: true,
};

/** Sign up + onboard + a fallback plan (no AI call in tests). */
async function onboardedUser(email = `a${Date.now()}${Math.random()}@test.local`) {
  const r = await call(signUp.POST as Handler, { body: { name: "Ada Lovelace", email, password: "correcthorse1", acceptedTerms: true } });
  const token = r.body.token as string;
  await call(profile.PUT as Handler, { token, body: onboarding, method: "PUT" });
  const p = (await db.query.profiles.findFirst({ where: eq(schema.profiles.userId, r.body.user.id) }))!;
  const input = profileToPlannerInput(p);
  await savePlan(p.userId, applySafety(generateFallbackPlan(input), input), { source: "fallback", model: null });
  return { token, userId: r.body.user.id as string, email };
}

describe("mobile API v1 (integration)", () => {
  beforeEach(resetDb);

  it("signs up, refuses duplicates, signs in, and never leaks the password hash", async () => {
    const email = "Ada@Example.com";
    const up = await call(signUp.POST as Handler, { body: { name: "Ada", email, password: "correcthorse1", acceptedTerms: true } });
    expect(up.status).toBe(201);
    expect(up.body.token).toBeTruthy();
    expect(up.body.user.email).toBe("ada@example.com");
    expect(up.body.user.onboarded).toBe(false);
    expect(JSON.stringify(up.body)).not.toContain("passwordHash");

    const dup = await call(signUp.POST as Handler, { body: { name: "Ada", email: "ada@example.com", password: "correcthorse1", acceptedTerms: true } });
    expect(dup.status).toBe(409);
    expect(dup.body.error).toBe("email_taken");

    const weak = await call(signUp.POST as Handler, { body: { name: "B", email: "b@example.com", password: "short", acceptedTerms: true } });
    expect(weak.status).toBe(400);
    expect(weak.body.fieldErrors.password).toBeTruthy();

    const bad = await call(signIn.POST as Handler, { body: { email, password: "wrongpassword1" } });
    const unknown = await call(signIn.POST as Handler, { body: { email: "nobody@example.com", password: "wrongpassword1" } });
    expect(bad.status).toBe(401);
    expect(unknown.body).toEqual(bad.body);

    const ok = await call(signIn.POST as Handler, { body: { email, password: "correcthorse1" } });
    expect(ok.status).toBe(200);
    expect(ok.body.user.name).toBe("Ada");
  });

  it("rejects missing or forged tokens and gates signed-in routes on onboarding", async () => {
    expect((await call(me.GET as Handler)).status).toBe(401);
    expect((await call(me.GET as Handler, { token: "not-a-jwt" })).status).toBe(401);

    const up = await call(signUp.POST as Handler, { body: { name: "C", email: "c@example.com", password: "correcthorse1", acceptedTerms: true } });
    const token = up.body.token;
    expect((await call(me.GET as Handler, { token })).body.profile).toBeNull();
    const gated = await call(plan.GET as Handler, { token });
    expect(gated.status).toBe(409);
    expect(gated.body.error).toBe("onboarding_incomplete");

    const bad = await call(profile.PUT as Handler, { token, method: "PUT", body: { ...onboarding, weight: 900 } });
    expect(bad.status).toBe(400);
    expect(bad.body.fieldErrors.weight).toBeTruthy();

    const saved = await call(profile.PUT as Handler, { token, method: "PUT", body: onboarding });
    expect(saved.status).toBe(200);
    expect(saved.body.firstTime).toBe(true);
    expect(saved.body.profile.gymDays).toEqual([1, 3, 5]);
    expect(saved.body.profile).toMatchObject({ goals: ["build_muscle", "lose_fat"], goal: "build_muscle" });
    expect((await call(plan.GET as Handler, { token })).body).toMatchObject({ plan: null, ai: { tier: "free", limit: 1, remaining: 1, resetsAt: null } });
  });

  it("still accepts the single goal that older app builds send, and reads profiles saved before multiple goals", async () => {
    const { token, userId } = await onboardedUser();
    const old = await call(profile.PUT as Handler, { token, method: "PUT", body: { ...onboarding, goals: undefined, goal: "endurance" } });
    expect(old.body.profile.goals).toEqual(["endurance"]);

    await db.run(sql`update profiles set goal = 'get_stronger' where user_id = ${userId}`);
    expect((await call(me.GET as Handler, { token })).body.profile.goals).toEqual(["get_stronger"]);
  });

  it("runs the core loop: plan → start → log → complete → progress", async () => {
    const { token } = await onboardedUser();
    const p = (await call(plan.GET as Handler, { token })).body.plan;
    expect(p.days).toHaveLength(3);
    const day = p.days[0];
    expect(day.exercises[0].name).toBeTruthy();

    const start = await call(startDay.POST as Handler, { token, params: { dayId: day.id }, body: {} });
    expect(start.status).toBe(200);
    const again = await call(startDay.POST as Handler, { token, params: { dayId: day.id }, body: {} });
    expect(again.body).toEqual({ sessionId: start.body.sessionId, resumed: true });

    const id = start.body.sessionId;
    const detail = (await call(session.GET as Handler, { token, params: { id } })).body;
    expect(detail.exercises).toHaveLength(day.exercises.length);
    expect(detail.exercises[0].sets.length).toBe(day.exercises[0].sets);

    const sets = detail.exercises.flatMap((e: { slug: string; sets: unknown[] }) =>
      e.sets.map((_: unknown, i: number) => ({ exerciseSlug: e.slug, setNumber: i + 1, weightKg: 40, reps: 8, completed: true })));
    const partial = await call(session.PUT as Handler, { token, params: { id }, method: "PUT", body: { complete: false, durationSec: 600, sets } });
    expect(partial.body).toEqual({ records: [] });
    const done = await call(session.PUT as Handler, { token, params: { id }, method: "PUT", body: { complete: true, durationSec: 2400, sets } });
    expect(done.status).toBe(200);

    const discard = await call(session.DELETE as Handler, { token, params: { id }, method: "DELETE" });
    expect(discard.status).toBe(409);

    const hist = (await call(sessions.GET as Handler, { token })).body.sessions;
    expect(hist).toHaveLength(1);
    expect(hist[0].volumeKg).toBe(sets.length * 40 * 8);

    const prog = (await call(progress.GET as Handler, { token })).body;
    expect(prog.totalWorkouts).toBe(1);
    expect(prog.workouts7d).toBe(1);
    expect(prog.streakWeeks).toBeGreaterThanOrEqual(1);
    expect(prog.personalRecords.length).toBeGreaterThan(0);
  });

  it("keeps users out of each other's data", async () => {
    const a = await onboardedUser();
    const b = await onboardedUser();
    const dayA = (await call(plan.GET as Handler, { token: a.token })).body.plan.days[0];
    const { sessionId } = (await call(startDay.POST as Handler, { token: a.token, params: { dayId: dayA.id }, body: {} })).body;

    expect((await call(startDay.POST as Handler, { token: b.token, params: { dayId: dayA.id }, body: {} })).status).toBe(404);
    expect((await call(session.GET as Handler, { token: b.token, params: { id: sessionId } })).status).toBe(404);
    const put = await call(session.PUT as Handler, { token: b.token, params: { id: sessionId }, method: "PUT", body: { complete: true, durationSec: 1, sets: [] } });
    expect(put.status).toBe(404);
    expect((await call(session.DELETE as Handler, { token: b.token, params: { id: sessionId }, method: "DELETE" })).status).toBe(404);
  });

  it("edits a plan day through the safety rules", async () => {
    const { token } = await onboardedUser();
    const day = (await call(plan.GET as Handler, { token })).body.plan.days[0];
    const exercises = day.exercises.map((e: Record<string, unknown>) => ({ slug: e.slug, sets: e.sets, repsMin: e.repsMin, repsMax: e.repsMax, restSec: e.restSec, weightGuidance: e.weightGuidance }));
    const ok = await call(editDay.PUT as Handler, { token, params: { dayId: day.id }, method: "PUT", body: { title: "Push day", exercises } });
    expect(ok.status).toBe(200);
    expect(ok.body.dayId).not.toBe(day.id);
    const fresh = (await call(plan.GET as Handler, { token })).body.plan;
    expect(fresh.days[0].title).toBe("Push day");

    const tooFew = await call(editDay.PUT as Handler, { token, params: { dayId: ok.body.dayId }, method: "PUT", body: { title: "X", exercises: exercises.slice(0, 1) } });
    expect(tooFew.status).toBe(400);
  });

  it("manages breaks, prefs, profile edits and account deletion", async () => {
    const { token, userId, email } = await onboardedUser();
    const endsOn = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10);
    const b = await call(breaks.POST as Handler, { token, body: { endsOn, reason: "Travel" } });
    expect(b.status).toBe(201);
    expect((await call(breaks.POST as Handler, { token, body: { endsOn } })).status).toBe(409);
    expect((await call(progress.GET as Handler, { token })).body.onBreak.id).toBe(b.body.break.id);
    expect((await call(breakOne.PATCH as Handler, { token, params: { id: b.body.break.id }, method: "PATCH", body: { end: true } })).status).toBe(200);
    expect((await call(progress.GET as Handler, { token })).body.onBreak).toBeNull();

    const pr = await call(prefs.PATCH as Handler, { token, method: "PATCH", body: { timezone: "Europe/London", gymLeadMin: 30 } });
    expect(pr.body.prefs).toMatchObject({ timezone: "Europe/London", gymLeadMin: 30 });
    expect((await call(prefs.PATCH as Handler, { token, method: "PATCH", body: { gymLeadMin: 7 } })).status).toBe(400);
    expect((await call(prefs.PATCH as Handler, { token, method: "PATCH", body: { timezone: "Mars/Base" } })).status).toBe(400);

    const m = await call(me.PATCH as Handler, { token, method: "PATCH", body: { unitSystem: "imperial", name: "Ada L" } });
    expect(m.body.user).toMatchObject({ unitSystem: "imperial", name: "Ada L" });
    expect((await call(me.PATCH as Handler, { token, method: "PATCH", body: { isPro: true } })).status).toBe(400);

    expect((await call(me.DELETE as Handler, { token, method: "DELETE", body: { password: "nope" } })).status).toBe(403);
    expect((await call(me.DELETE as Handler, { token, method: "DELETE", body: { password: "correcthorse1" } })).status).toBe(200);
    expect(await db.query.users.findFirst({ where: eq(schema.users.id, userId) })).toBeUndefined();
    expect((await call(signIn.POST as Handler, { body: { email, password: "correcthorse1" } })).status).toBe(401);
    expect((await call(me.GET as Handler, { token })).status).toBe(401);
  });
});
