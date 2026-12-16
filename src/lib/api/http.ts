import "server-only";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import type { z } from "zod";
import { db, schema } from "@/db";
import { verifyToken } from "@/lib/auth";
import { InputError, zodFieldErrors } from "@/lib/services/errors";
import type { User } from "@/lib/services/account";

/**
 * Helpers for the /api/v1 routes the iOS, watchOS and Android apps call.
 * Auth is `Authorization: Bearer <token>` only. The web cookie is deliberately not
 * accepted here, so these JSON endpoints can't be driven cross-site from a browser.
 */

export const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });
export const apiError = (status: number, error: string, message?: string, fieldErrors?: Record<string, string>) =>
  json({ error, ...(message ? { message } : {}), ...(fieldErrors ? { fieldErrors } : {}) }, status);

export function bearer(req: Request) {
  const h = req.headers.get("authorization");
  return h?.startsWith("Bearer ") ? h.slice(7).trim() : undefined;
}

export async function userFromRequest(req: Request): Promise<User | null> {
  const id = await verifyToken(bearer(req));
  if (!id) return null;
  return (await db.query.users.findFirst({ where: eq(schema.users.id, id) })) ?? null;
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return null;
  }
}

export function parseBody<T extends z.ZodType>(s: T, body: unknown): z.infer<T> {
  const r = s.safeParse(body);
  if (!r.success) throw new InputError("Check the highlighted fields.", zodFieldErrors(r.error.issues));
  return r.data;
}

type Ctx<P> = { params: Promise<P> };
type Opts = { allowUnonboarded?: boolean };

/** Wraps a handler: 401 without a valid token, 409 before onboarding (unless allowed), InputError → 4xx JSON. */
export function withUser<P = Record<string, never>>(handler: (req: Request, user: User, params: P) => Promise<Response>, opts: Opts = {}) {
  return async (req: Request, ctx: Ctx<P>) => {
    const user = await userFromRequest(req);
    if (!user) return apiError(401, "unauthorized");
    if (!opts.allowUnonboarded && !user.onboardedAt) return apiError(409, "onboarding_incomplete", "Finish onboarding first.");
    const params = (ctx?.params ? await ctx.params : {}) as P;
    return handle(() => handler(req, user, params));
  };
}

export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof InputError) return apiError(e.status, e.code, e.message, e.fieldErrors);
    console.error("[api]", e);
    return apiError(500, "server_error", "Something went wrong. Please try again.");
  }
}
