"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import * as breaks from "@/lib/services/breaks";
import { InputError } from "@/lib/services/errors";

export type BreakState = { error?: string } | undefined;

export async function startBreak(_: BreakState, form: FormData): Promise<BreakState> {
  const user = await requireUser();
  try {
    await breaks.startBreak(user.id, String(form.get("endsOn") ?? ""), String(form.get("reason") ?? ""));
  } catch (e) {
    if (e instanceof InputError) return { error: e.message };
    throw e;
  }
  revalidatePath("/app", "layout");
}

export async function adjustBreak(id: string, form: FormData) {
  const user = await requireUser();
  try {
    await breaks.adjustBreak(user.id, id, String(form.get("endsOn") ?? ""));
  } catch (e) {
    if (!(e instanceof InputError)) throw e;
    return;
  }
  revalidatePath("/app", "layout");
}

export async function endBreak(id: string) {
  const user = await requireUser();
  try {
    await breaks.endBreak(user.id, id);
  } catch (e) {
    if (!(e instanceof InputError)) throw e;
    return;
  }
  revalidatePath("/app", "layout");
}
