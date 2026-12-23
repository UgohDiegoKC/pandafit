import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { issueToken } from "@/lib/auth";
import { generateFallbackPlan } from "@/lib/plan/fallback";
import type { PlannerInput } from "@/lib/plan/types";
import { makeUser, resetDb } from "./helpers";

const ai = vi.hoisted(() => ({ generateAiPlan: vi.fn() }));
vi.mock("@/lib/plan/ai", async (orig) => ({ ...(await orig<typeof import("@/lib/plan/ai")>()), generateAiPlan: ai.generateAiPlan }));

import { POST as generate } from "@/app/api/v1/plan/generate/route";
import { AI_LIMITS, getAiAllowance, monthWindow, reserveAiGeneration } from "@/lib/plan/allowance";
import { generatePlanForUser, getActivePlan } from "@/lib/plan/service";

const ok = async (input: PlannerInput) => ({ outcome: "success", draft: generateFallbackPlan(input), model: "test-model", latencyMs: 5, inputTokens: 3000, outputTokens: 2500 });
const timeout = async () => ({ outcome: "timeout", model: "test-model", latencyMs: 25_000, error: "timed out" });
const rows = (userId: string) => db.select().from(schema.aiGenerations).where(eq(schema.aiGenerations.userId, userId));

type Outcome = (typeof schema.aiGenerations.$inferInsert)["outcome"];
async function addUsage(userId: string, n: number, outcome: Outcome, createdAt = new Date()) {
  await db.insert(schema.aiGenerations).values(Array.from({ length: n }, () => ({ userId, promptVersion: "t", outcome, latencyMs: 1, createdAt })));
}

describe("AI plan allowance", () => {
  beforeEach(async () => {
    await resetDb();
    await db.delete(schema.aiGenerations);
    ai.generateAiPlan.mockReset().mockImplementation(ok);
  });

  it("gives free users one AI plan ever, then templates without calling the model", async () => {
    const id = await makeUser({ gymDays: [1, 3] });
    const free = { id, isPro: false };
    expect(await getAiAllowance(free)).toEqual({ tier: "free", limit: 1, remaining: 1, resetsAt: null });
    expect((await generatePlanForUser(free)).source).toBe("ai");
    expect((await getAiAllowance(free)).remaining).toBe(0);

    expect(await generatePlanForUser(free)).toMatchObject({ source: "fallback", fallbackReason: "limit_reached" });
    expect((await getActivePlan(id))!.source).toBe("fallback");
    expect(ai.generateAiPlan).toHaveBeenCalledTimes(1);

    const nextYear = new Date(Date.now() + 365 * 864e5);
    expect((await getAiAllowance(free, nextYear)).remaining).toBe(0);
    expect(await reserveAiGeneration(free, nextYear)).toBeNull();
  });

  it("lets a free user retry after a failure, but only so many times", async () => {
    ai.generateAiPlan.mockImplementation(timeout);
    const free = { id: await makeUser({ gymDays: [1] }), isPro: false };
    await generatePlanForUser(free);
    expect((await getAiAllowance(free)).remaining).toBe(1);
    for (let i = 0; i < 4; i++) await generatePlanForUser(free);
    expect(ai.generateAiPlan).toHaveBeenCalledTimes(AI_LIMITS.free.attempts);
    expect((await getAiAllowance(free)).remaining).toBe(0);
  });

  it("opens the monthly allowance on upgrade, and won't trust a stale Pro flag", async () => {
    const id = await makeUser({ gymDays: [1] });
    await addUsage(id, 1, "success");
    expect(await reserveAiGeneration({ id, isPro: true })).toBeNull();
    await db.update(schema.users).set({ isPro: true }).where(eq(schema.users.id, id));
    expect(await reserveAiGeneration({ id, isPro: true })).toBeTruthy();
  });

  it("gives Pro members an AI plan and records its tokens", async () => {
    const id = await makeUser({ gymDays: [1, 3], isPro: true });
    expect((await generatePlanForUser({ id, isPro: true })).source).toBe("ai");
    expect((await getActivePlan(id))!.source).toBe("ai");
    expect(await rows(id)).toMatchObject([{ outcome: "success", inputTokens: 3000, outputTokens: 2500, model: "test-model" }]);
    expect(await getAiAllowance({ id, isPro: true })).toMatchObject({ tier: "pro", remaining: AI_LIMITS.pro.plans - 1 });
  });

  it("returns 429 at the limit and leaves the current plan alone", async () => {
    const id = await makeUser({ gymDays: [1, 3], isPro: true });
    const before = (await getActivePlan(id))!.id;
    await addUsage(id, AI_LIMITS.pro.plans, "success");
    const req = new Request("http://test.local/api/v1/plan/generate?trigger=regenerate", { method: "POST", headers: { authorization: `Bearer ${await issueToken(id)}` } });
    const res = await generate(req, { params: Promise.resolve({}) });
    expect(res.status).toBe(429);
    expect(await res.json()).toMatchObject({ error: "ai_limit_reached", message: expect.stringContaining("hasn't changed") });
    expect(ai.generateAiPlan).not.toHaveBeenCalled();
    expect((await getActivePlan(id))!.id).toBe(before);
  });

  it("still gives a template to a member at the limit who has no plan", async () => {
    const id = await makeUser({ gymDays: [1, 3], isPro: true });
    await db.delete(schema.plans).where(eq(schema.plans.userId, id));
    await addUsage(id, AI_LIMITS.pro.plans, "success");
    expect(await generatePlanForUser({ id, isPro: true })).toMatchObject({ source: "fallback", fallbackReason: "limit_reached" });
  });

  it("doesn't use up a plan on failure, but caps total attempts", async () => {
    ai.generateAiPlan.mockImplementation(timeout);
    const id = await makeUser({ gymDays: [1, 3], isPro: true });
    expect(await generatePlanForUser({ id, isPro: true })).toMatchObject({ source: "fallback", fallbackReason: "timeout" });
    expect((await getAiAllowance({ id, isPro: true })).remaining).toBe(AI_LIMITS.pro.plans);
    await addUsage(id, AI_LIMITS.pro.attempts - 1, "timeout");
    expect((await getAiAllowance({ id, isPro: true })).remaining).toBe(0);
    expect(await reserveAiGeneration({ id, isPro: true })).toBeNull();
  });

  it("lets parallel requests claim only what is left", async () => {
    const id = await makeUser({ gymDays: [1], isPro: true });
    await addUsage(id, AI_LIMITS.pro.plans - 1, "success");
    const claims = await Promise.all(Array.from({ length: 5 }, () => reserveAiGeneration({ id, isPro: true })));
    expect(claims.filter(Boolean)).toHaveLength(1);
  });

  it("resets each month, ignores calls with no API key, and releases cut-off calls", async () => {
    const id = await makeUser({ gymDays: [1], isPro: true });
    const now = new Date("2026-12-23T12:00:00Z");
    const { start, end } = monthWindow(now);
    expect(end.toISOString()).toBe("2027-01-01T00:00:00.000Z");
    await addUsage(id, AI_LIMITS.pro.plans, "success", new Date(start.getTime() - 1));
    await addUsage(id, AI_LIMITS.pro.attempts, "no_api_key", now);
    await addUsage(id, 1, "pending", new Date(now.getTime() - 10 * 60_000));
    expect((await getAiAllowance({ id, isPro: true }, now)).remaining).toBe(AI_LIMITS.pro.plans);
    await addUsage(id, 1, "pending", now);
    expect((await getAiAllowance({ id, isPro: true }, now)).remaining).toBe(AI_LIMITS.pro.plans - 1);
  });
});
