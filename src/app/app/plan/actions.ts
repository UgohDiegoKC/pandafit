"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { editPlanDay, startOrResumeWorkout } from "@/lib/services/workouts";
import { InputError } from "@/lib/services/errors";

export async function startWorkout(dayId: string) {
  const user = await requireUser();
  const { sessionId } = await startOrResumeWorkout(user.id, dayId);
  redirect(`/app/workout/${sessionId}`);
}

export async function saveDayEdits(dayId: string, payload: unknown): Promise<{ error?: string }> {
  const user = await requireUser();
  let newDayId: string;
  try {
    newDayId = await editPlanDay(user.id, dayId, payload);
  } catch (e) {
    if (e instanceof InputError) return { error: e.message };
    throw e;
  }
  redirect(`/app/plan/day/${newDayId}?saved=1`);
}
