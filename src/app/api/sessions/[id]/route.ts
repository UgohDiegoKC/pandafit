import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { InputError } from "@/lib/services/errors";
import { discardSession, saveSession, sessionSaveSchema } from "@/lib/services/workouts";

export const runtime = "nodejs";

function fail(e: unknown) {
  if (e instanceof InputError) return NextResponse.json({ error: e.code === "invalid" ? e.message : e.code }, { status: e.status });
  throw e;
}

/**
 * PUT /api/sessions/:id — save logged sets (idempotent: replaces the session's sets).
 * With complete=true, closes the session and records any new personal bests.
 * Used by the web logger; the apps use /api/v1/sessions/:id.
 */
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await params;
  const parsed = sessionSaveSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid", issues: parsed.error.issues.slice(0, 5) }, { status: 400 });
  try {
    return NextResponse.json(await saveSession(user.id, id, parsed.data));
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await params;
  try {
    await discardSession(user.id, id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
