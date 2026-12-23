/** Response shapes of the PandaFit /api/v1 routes (see src/app/api/v1 in the repo root). Dates arrive as ISO strings. */

export type UnitSystem = "metric" | "imperial";
export type ThemePreference = "light" | "dark" | "system";
export type Goal = "build_muscle" | "lose_fat" | "get_stronger" | "general_fitness" | "endurance";
export type Experience = "beginner" | "intermediate" | "advanced";
export type Sex = "male" | "female" | "other" | "prefer_not";

export interface User {
  id: string; email: string; name: string; themePreference: ThemePreference; unitSystem: UnitSystem;
  isPro: boolean; role: "user" | "coach" | "admin"; onboarded: boolean; onboardedAt: string | null; hasAvatar: boolean; createdAt: string;
}

export interface Profile {
  userId: string; age: number; sex: Sex; weightKg: number; heightCm: number; goals: Goal[]; experience: Experience;
  gymDays: number[]; sessionMinutes: number; limitations: string | null; healthConsentAt: string; updatedAt: string;
}

export interface AuthResponse { token: string; expiresIn: number; user: User }

export interface ProfileInput {
  age: number; sex: Sex; weight: number; height: number; unitSystem: UnitSystem; goals: Goal[]; experience: Experience;
  gymDays: number[]; sessionMinutes: number; limitations?: string; healthConsent: true;
}

export interface PlanExercise {
  id: string; position: number; slug: string; name: string; timed: boolean; sets: number; repsMin: number; repsMax: number;
  restSec: number; weightGuidance: string; notes: string | null;
}
export interface PlanDay { id: string; position: number; weekday: number; title: string; focus: string; estMinutes: number; exercises: PlanExercise[] }
export interface Plan {
  id: string; name: string; summary: string; rationale: string; source: "ai" | "fallback" | "edited";
  safetyNotes: string[]; createdAt: string; days: PlanDay[];
}

/** How many AI plans are left. Pro renews monthly; free accounts get a one-off taste (resetsAt: null). */
export interface AiAllowance { tier: "free" | "pro"; limit: number; remaining: number; resetsAt: string | null }

export interface GenerateResult { planId: string; source: "ai" | "fallback"; fallbackReason?: string }

export interface WorkoutSet { setNumber: number; weightKg: number; reps: number; completed: boolean }
export interface WorkoutExercise {
  slug: string; name: string; timed: boolean; targetSets: number; repsMin: number | null; repsMax: number | null;
  restSec: number | null; guidance: string | null; notes: string | null;
  last: { weightKg: number; reps: number; sets: number } | null;
  monthBest: { weightKg: number; reps: number } | null;
  prWeightKg: number | null;
  sets: WorkoutSet[];
}
export interface WorkoutDetail {
  session: { id: string; title: string; planDayId: string | null; startedAt: string; completedAt: string | null; durationSec: number | null; inActivePlan: boolean };
  exercises: WorkoutExercise[];
}

export type PrKind = "max_weight" | "est_1rm" | "max_reps";
export interface NewRecord { exerciseSlug: string; kind: PrKind; value: number; weightKg: number; reps: number; previous?: number | null }

export interface SessionSummary { id: string; title: string; startedAt: string; completedAt: string; durationSec: number | null; setsCompleted: number; volumeKg: number }

export interface Break { id: string; startsOn: string; endsOn: string; reason: string | null; endedEarlyOn: string | null }

export interface Progress {
  streakWeeks: number; onBreak: Break | null; workouts7d: number; volume7dKg: number; totalWorkouts: number;
  lastWorkoutAt: string | null; grid: unknown; breaks: Break[];
  personalRecords: { exerciseSlug: string; name: string; kind: PrKind; value: number; weightKg: number; reps: number; achievedAt: string }[];
}

export interface NotificationPrefs {
  timezone: string; emailEnabled: boolean; pushEnabled: boolean; gymReminders: boolean; breakReminders: boolean; checkinReminders: boolean;
  gymTimeMin: number; gymLeadMin: number; quietStartMin: number; quietEndMin: number;
}
