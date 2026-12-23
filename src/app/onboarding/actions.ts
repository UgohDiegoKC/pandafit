"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { saveProfile as save } from "@/lib/services/profile";
import { InputError } from "@/lib/services/errors";

export type OnboardingState = { fieldErrors?: Record<string, string>; error?: string } | undefined;

export async function saveProfile(_: OnboardingState, form: FormData): Promise<OnboardingState> {
  const user = await requireUser({ allowUnonboarded: true });
  const raw = {
    ...Object.fromEntries(form),
    goals: form.getAll("goals"),
    gymDays: form.getAll("gymDays"),
    healthConsent: form.get("healthConsent") === "on",
  };
  try {
    await save(user, raw);
  } catch (e) {
    if (e instanceof InputError) return { fieldErrors: e.fieldErrors, error: e.fieldErrors ? undefined : e.message };
    throw e;
  }
  redirect(form.get("returnTo") === "profile" ? "/app/profile?saved=1" : "/onboarding/generating");
}
