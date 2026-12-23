import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { track } from "@/lib/analytics";
import { generatePlanForUser } from "@/lib/plan/service";
import { InputError } from "@/lib/services/errors";

export const runtime = "nodejs";
export const maxDuration = 60;

/** POST /api/plan/generate — (re)generate the signed-in user's plan with AI, or from a template once a free user's AI plan is used. 429 when a Pro member is out for the month. */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!user.onboardedAt) return NextResponse.json({ error: "onboarding_incomplete" }, { status: 409 });
  try {
    const result = await generatePlanForUser(user);
    const trigger = new URL(req.url).searchParams.get("trigger") === "regenerate" ? "regenerate" : "signup";
    await track("plan_generated", user.id, { source: result.source, trigger, ...(result.fallbackReason ? { fallbackReason: result.fallbackReason } : {}) });
    return NextResponse.json(result);
  } catch (e) {
    if (e instanceof InputError) return NextResponse.json({ error: e.code, message: e.message }, { status: e.status });
    console.error("[plan] generation failed", e);
    return NextResponse.json({ error: "generation_failed" }, { status: 500 });
  }
}
