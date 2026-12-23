import { describe, expect, it } from "vitest";
import { userPrompt } from "@/lib/plan/ai";
import { generateFallbackPlan } from "@/lib/plan/fallback";
import { applySafety } from "@/lib/plan/safety";
import { GOAL_LABEL, GOALS, onboardingSchema, type PlannerInput } from "@/lib/plan/types";

const base: PlannerInput = { age: 30, sex: "male", weightKg: 80, heightCm: 180, goals: ["build_muscle"], experience: "intermediate", gymDays: [1, 3, 5], sessionMinutes: 60 };
const plan = (o: Partial<PlannerInput>) => { const input = { ...base, ...o }; return applySafety(generateFallbackPlan(input), input); };
const find = (p: ReturnType<typeof plan>, slug: string) => p.days.flatMap((d) => d.exercises).find((e) => e.slug === slug)!;
const intervals = (p: ReturnType<typeof plan>) => p.days.filter((d) => d.exercises.some((e) => e.slug.endsWith("-intervals"))).length;

describe("template plans with several goals", () => {
  it("lets the first goal set the main lifts and the second set the accessories", () => {
    const p = plan({ goals: ["get_stronger", "build_muscle"] });
    expect(find(p, "barbell-back-squat")).toMatchObject({ repsMin: 4, repsMax: 6, restSec: 180 });
    expect(find(p, "leg-curl")).toMatchObject({ repsMin: 10, repsMax: 15, restSec: 75 });
  });

  it("gives a different plan when the order is swapped", () => {
    expect(find(plan({ goals: ["build_muscle", "get_stronger"] }), "barbell-back-squat")).toMatchObject({ repsMin: 6, repsMax: 10 });
  });

  it.each([30, 45, 60, 75, 90])("keeps conditioning in every %i-minute session when fat loss is a secondary goal", (sessionMinutes) => {
    for (const experience of ["beginner", "intermediate", "advanced"] as const) {
      expect(intervals(plan({ goals: ["build_muscle", "lose_fat"], sessionMinutes, experience }))).toBe(3);
    }
  });

  it("names both goals in the plan name and rationale, for every pair", () => {
    for (const a of GOALS) for (const b of GOALS) {
      if (a === b) continue;
      const p = plan({ goals: [a, b] });
      expect(p.name).toContain(`${GOAL_LABEL[a]} + ${GOAL_LABEL[b]}`);
      expect(p.rationale).toContain(GOAL_LABEL[a].toLowerCase());
      expect(p.rationale).toContain(GOAL_LABEL[b].toLowerCase());
    }
  });
});

describe("AI prompt", () => {
  it("lists the goals in priority order", () => {
    expect(userPrompt({ ...base, goals: ["get_stronger", "lose_fat"] })).toContain("Goals, in priority order: 1. Get stronger (lead), 2. Lose fat");
  });
  it("keeps a single goal simple", () => {
    expect(userPrompt(base)).toContain("Goal: Build muscle\n");
  });
});

describe("goals validation", () => {
  const form = { age: 30, sex: "male", weight: 80, height: 180, unitSystem: "metric", experience: "beginner", gymDays: [1], sessionMinutes: 45, healthConsent: true };
  it("needs at least one goal", () => {
    expect(onboardingSchema.safeParse({ ...form, goals: [] }).success).toBe(false);
    expect(onboardingSchema.safeParse(form).success).toBe(false);
  });
  it("allows two goals but not three", () => {
    expect(onboardingSchema.safeParse({ ...form, goals: ["lose_fat", "endurance"] }).success).toBe(true);
    const three = onboardingSchema.safeParse({ ...form, goals: ["lose_fat", "endurance", "build_muscle"] });
    expect(three.error?.issues[0].message).toBe("Pick up to 2 goals.");
  });
  it("removes repeats but keeps the picked order", () => {
    expect(onboardingSchema.parse({ ...form, goals: ["lose_fat", "build_muscle", "lose_fat"] }).goals).toEqual(["lose_fat", "build_muscle"]);
  });
});
