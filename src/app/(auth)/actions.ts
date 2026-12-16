"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { endSession, startSession } from "@/lib/auth";
import { authenticate, createAccount, newAccountSchema, requestPasswordReset as sendResetLink, resetPasswordWithToken, RESET_GENERIC_MESSAGE } from "@/lib/services/account";
import { InputError, zodFieldErrors } from "@/lib/services/errors";

export type FormState = { error?: string; fieldErrors?: Record<string, string>; message?: string; devLink?: string } | undefined;

const signUpSchema = newAccountSchema.extend({
  terms: z.literal("on", { error: "Please accept the terms to continue." }),
});

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const parsed = signUpSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error.issues) };
  try {
    const user = await createAccount(parsed.data);
    await startSession(user.id);
  } catch (e) {
    if (e instanceof InputError) return { fieldErrors: e.fieldErrors, error: e.fieldErrors ? undefined : e.message };
    throw e;
  }
  redirect("/onboarding");
}

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const user = await authenticate(String(form.get("email") ?? ""), String(form.get("password") ?? ""));
  // Same message whether the email exists or not (no account enumeration).
  if (!user) return { error: "That email and password don't match." };
  await startSession(user.id);
  redirect(user.onboardedAt ? "/app" : "/onboarding");
}

export async function signOut() {
  await endSession();
  redirect("/");
}

export async function requestPasswordReset(_: FormState, form: FormData): Promise<FormState> {
  const { devLink } = await sendResetLink(String(form.get("email") ?? ""));
  return { message: RESET_GENERIC_MESSAGE, devLink };
}

export async function resetPassword(_: FormState, form: FormData): Promise<FormState> {
  let userId: string;
  try {
    userId = await resetPasswordWithToken(String(form.get("token") ?? ""), form.get("password"));
  } catch (e) {
    if (e instanceof InputError) return e.fieldErrors ? { fieldErrors: e.fieldErrors } : { error: e.message };
    throw e;
  }
  await startSession(userId);
  redirect("/app");
}
