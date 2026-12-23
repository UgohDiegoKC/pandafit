import { json, withUser } from "@/lib/api/http";
import { track } from "@/lib/analytics";
import { generatePlanForUser } from "@/lib/plan/service";

export const runtime = "nodejs";
export const maxDuration = 60;

/** POST /api/v1/plan/generate[?trigger=regenerate] → {planId, source, fallbackReason?}. Can take up to ~60s.
 *  Uses AI, or a template (fallbackReason `limit_reached`) once a free user's AI plan is used.
 *  429 `ai_limit_reached` when a Pro member is out of AI plans for the month; their plan is unchanged. */
export const POST = withUser(async (req, user) => {
  const result = await generatePlanForUser(user);
  const trigger = new URL(req.url).searchParams.get("trigger") === "regenerate" ? "regenerate" : "signup";
  await track("plan_generated", user.id, { source: result.source, trigger, client: "app", ...(result.fallbackReason ? { fallbackReason: result.fallbackReason } : {}) });
  return json(result);
});
