import "server-only";
import { and, eq, gte, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { PROMPT_VERSION, type AiOutcome, type AiResult } from "./ai";

/**
 * AI plans are a Pro feature because every one costs model tokens. This caps that cost per member.
 * Two limits, both per UTC calendar month:
 *  - plans:    AI plans a member can receive. Failed attempts don't use one up.
 *  - attempts: model calls of any outcome, so repeated failures can't run up the bill either.
 */
export const AI_PLANS_PER_MONTH = 10;
export const AI_ATTEMPTS_PER_MONTH = 20;

/** A call still "pending" after this long was cut off (the route's maxDuration is 60s), so it produced no plan. */
const PENDING_TTL_MS = 5 * 60_000;

export interface AiAllowance {
  /** false for free accounts, which get template plans. */
  included: boolean;
  limit: number;
  remaining: number;
  resetsAt: Date;
}

export function monthWindow(now = new Date()) {
  return {
    start: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)),
    end: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)),
  };
}

const g = schema.aiGenerations;
const plansUsed = (now: Date) =>
  sql<number>`coalesce(sum(case when ${g.outcome} = 'success' or (${g.outcome} = 'pending' and ${g.createdAt} > ${now.getTime() - PENDING_TTL_MS}) then 1 else 0 end), 0)`;
const attemptsUsed = sql<number>`coalesce(sum(case when ${g.outcome} <> 'no_api_key' then 1 else 0 end), 0)`;

export async function getAiAllowance(user: { id: string; isPro: boolean }, now = new Date()): Promise<AiAllowance> {
  const { start, end } = monthWindow(now);
  if (!user.isPro) return { included: false, limit: 0, remaining: 0, resetsAt: end };
  const [u] = await db.select({ plans: plansUsed(now), attempts: attemptsUsed }).from(g).where(and(eq(g.userId, user.id), gte(g.createdAt, start)));
  const remaining = Math.max(0, Math.min(AI_PLANS_PER_MONTH - Number(u.plans), AI_ATTEMPTS_PER_MONTH - Number(u.attempts)));
  return { included: true, limit: AI_PLANS_PER_MONTH, remaining, resetsAt: end };
}

/**
 * Claims one model call before it is made. Checking and inserting happen in a single statement, so
 * parallel requests can't both take the last one. Pro status is checked in the same statement.
 * Returns the ledger row id, or null if the member isn't Pro or has nothing left.
 */
export async function reserveAiGeneration(userId: string, now = new Date()): Promise<string | null> {
  const id = crypto.randomUUID();
  const { start } = monthWindow(now);
  const usage = sql`from ${g} where ${g.userId} = ${userId} and ${g.createdAt} >= ${start.getTime()}`;
  const res = await db.run(sql`
    insert into ai_generations (id, user_id, prompt_version, outcome, latency_ms, created_at)
    select ${id}, ${userId}, ${PROMPT_VERSION}, 'pending', 0, ${now.getTime()}
    where exists (select 1 from users where id = ${userId} and is_pro = 1)
      and (select ${plansUsed(now)} ${usage}) < ${AI_PLANS_PER_MONTH}
      and (select ${attemptsUsed} ${usage}) < ${AI_ATTEMPTS_PER_MONTH}`);
  return res.rowsAffected === 1 ? id : null;
}

/** Records what the reserved call actually did. */
export async function settleAiGeneration(id: string, ai: AiResult, outcome: AiOutcome, error?: string) {
  await db.update(g).set({
    model: ai.model ?? null, outcome, latencyMs: ai.latencyMs,
    inputTokens: ai.inputTokens ?? null, outputTokens: ai.outputTokens ?? null, error: error ?? null,
  }).where(eq(g.id, id));
}
