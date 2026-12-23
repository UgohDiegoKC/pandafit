import "server-only";
import { and, eq, gte, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { PROMPT_VERSION, type AiOutcome, type AiResult } from "./ai";

/**
 * Every AI plan costs model tokens, so each account has an allowance:
 *   Pro:  per UTC calendar month.
 *   Free: for the lifetime of the account, enough to see what Pro is like.
 *
 *  - plans:    AI plans the user can receive. Failed attempts don't use one up.
 *  - attempts: model calls of any outcome, so repeated failures can't run up the bill either.
 */
export const AI_LIMITS = {
  pro: { plans: 10, attempts: 20 },
  free: { plans: 1, attempts: 3 },
} as const;

/** A call still "pending" after this long was cut off (the route's maxDuration is 60s), so it produced no plan. */
const PENDING_TTL_MS = 5 * 60_000;

export interface AiAllowance {
  tier: "free" | "pro";
  limit: number;
  remaining: number;
  /** null for free accounts: their allowance never renews. */
  resetsAt: Date | null;
}

type Account = { id: string; isPro: boolean };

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

function policy(user: Account, now: Date) {
  if (!user.isPro) return { tier: "free" as const, ...AI_LIMITS.free, since: new Date(0), resetsAt: null };
  const { start, end } = monthWindow(now);
  return { tier: "pro" as const, ...AI_LIMITS.pro, since: start, resetsAt: end };
}

export async function getAiAllowance(user: Account, now = new Date()): Promise<AiAllowance> {
  const p = policy(user, now);
  const [u] = await db.select({ plans: plansUsed(now), attempts: attemptsUsed }).from(g).where(and(eq(g.userId, user.id), gte(g.createdAt, p.since)));
  const outOfAttempts = Number(u.attempts) >= p.attempts;
  return { tier: p.tier, limit: p.plans, remaining: outOfAttempts ? 0 : Math.max(0, p.plans - Number(u.plans)), resetsAt: p.resetsAt };
}

/**
 * Claims one model call before it is made. Checking and inserting happen in a single statement, so
 * parallel requests can't both take the last one. The tier is re-checked in the same statement.
 * Returns the ledger row id, or null if nothing is left.
 */
export async function reserveAiGeneration(user: Account, now = new Date()): Promise<string | null> {
  const id = crypto.randomUUID();
  const p = policy(user, now);
  const usage = sql`from ${g} where ${g.userId} = ${user.id} and ${g.createdAt} >= ${p.since.getTime()}`;
  const res = await db.run(sql`
    insert into ai_generations (id, user_id, prompt_version, outcome, latency_ms, created_at)
    select ${id}, ${user.id}, ${PROMPT_VERSION}, 'pending', 0, ${now.getTime()}
    where exists (select 1 from users where id = ${user.id} and is_pro = ${user.isPro ? 1 : 0})
      and (select ${plansUsed(now)} ${usage}) < ${p.plans}
      and (select ${attemptsUsed} ${usage}) < ${p.attempts}`);
  return res.rowsAffected === 1 ? id : null;
}

/** Records what the reserved call actually did. */
export async function settleAiGeneration(id: string, ai: AiResult, outcome: AiOutcome, error?: string) {
  await db.update(g).set({
    model: ai.model ?? null, outcome, latencyMs: ai.latencyMs,
    inputTokens: ai.inputTokens ?? null, outputTokens: ai.outputTokens ?? null, error: error ?? null,
  }).where(eq(g.id, id));
}
