import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { track } from "@/lib/analytics";
import { appUrl } from "@/lib/app-url";
import { emailProvider, sendEmail } from "@/lib/email";
import { hashPassword, verifyPassword } from "@/lib/password";
import { InputError, zodFieldErrors } from "./errors";

export const passwordSchema = z
  .string()
  .min(10, "Use at least 10 characters.")
  .max(128)
  .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), "Include at least one letter and one number.");

export const newAccountSchema = z.object({
  name: z.string().trim().min(1, "Tell us your name.").max(60),
  email: z.email("Enter a valid email.").transform((e) => e.toLowerCase().trim()),
  password: passwordSchema,
});

export type User = typeof schema.users.$inferSelect;

export async function createAccount(input: unknown): Promise<User> {
  const parsed = newAccountSchema.safeParse(input);
  if (!parsed.success) throw new InputError("Check the highlighted fields.", zodFieldErrors(parsed.error.issues));
  const { name, email, password } = parsed.data;
  const existing = await db.query.users.findFirst({ where: eq(schema.users.email, email) });
  if (existing) throw new InputError("An account with this email already exists.", { email: "An account with this email already exists. Try signing in." }, 409, "email_taken");
  const [user] = await db.insert(schema.users).values({ name, email, passwordHash: await hashPassword(password) }).returning();
  await track("signed_up", user.id);
  return user;
}

/** Returns the user only if the email and password match. Same result for unknown email and wrong password. */
export async function authenticate(emailRaw: string, password: string): Promise<User | null> {
  const email = emailRaw.toLowerCase().trim();
  const user = email ? await db.query.users.findFirst({ where: eq(schema.users.email, email) }) : undefined;
  if (!user || !(await verifyPassword(password, user.passwordHash))) return null;
  return user;
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export const RESET_GENERIC_MESSAGE = "If an account exists for that email, we've sent a reset link. It expires in 1 hour.";

/** Emails a one-time reset link. Returns the link only in development with the console mailer. */
export async function requestPasswordReset(emailRaw: string): Promise<{ devLink?: string }> {
  const email = emailRaw.toLowerCase().trim();
  const user = email ? await db.query.users.findFirst({ where: eq(schema.users.email, email) }) : undefined;
  if (!user) return {};
  const token = randomBytes(32).toString("base64url");
  await db.insert(schema.passwordResetTokens).values({ tokenHash: sha256(token), userId: user.id, expiresAt: new Date(Date.now() + 3600_000) });
  const link = `${appUrl()}/reset-password?token=${token}`;
  await sendEmail({
    to: user.email,
    subject: "Reset your PandaFit password",
    text: `Hi ${user.name.split(" ")[0]},\n\nUse this link to choose a new password. It expires in 1 hour and works once:\n${link}\n\nIf you didn't ask for this, you can ignore this email — your password won't change.`,
  });
  const showLink = process.env.NODE_ENV !== "production" && emailProvider() === "console";
  return { devLink: showLink ? link : undefined };
}

/** Sets a new password from a reset token. Returns the user id. */
export async function resetPasswordWithToken(token: string, newPassword: unknown): Promise<string> {
  const parsed = passwordSchema.safeParse(newPassword);
  if (!parsed.success) throw new InputError(parsed.error.issues[0].message, { password: parsed.error.issues[0].message });
  const row = await db.query.passwordResetTokens.findFirst({
    where: and(eq(schema.passwordResetTokens.tokenHash, sha256(token)), isNull(schema.passwordResetTokens.usedAt), gt(schema.passwordResetTokens.expiresAt, new Date())),
  });
  if (!row) throw new InputError("This reset link is invalid or has expired. Request a new one.", undefined, 400, "invalid_token");
  await db.update(schema.users).set({ passwordHash: await hashPassword(parsed.data) }).where(eq(schema.users.id, row.userId));
  await db.update(schema.passwordResetTokens).set({ usedAt: new Date() }).where(eq(schema.passwordResetTokens.tokenHash, row.tokenHash));
  return row.userId;
}

/** Permanently deletes the account and all related data (cascading foreign keys). Requires the password. */
export async function deleteAccount(user: User, password: string) {
  if (!(await verifyPassword(password, user.passwordHash))) throw new InputError("Password is incorrect.", { password: "Password is incorrect." }, 403, "wrong_password");
  await db.delete(schema.users).where(eq(schema.users.id, user.id));
  await track("account_deleted", null);
}

/** The account as the apps see it: never the password hash, and no inline avatar blob. */
export function publicUser(u: User) {
  return {
    id: u.id, email: u.email, name: u.name, themePreference: u.themePreference, unitSystem: u.unitSystem,
    isPro: u.isPro, role: u.role, onboarded: !!u.onboardedAt, onboardedAt: u.onboardedAt, hasAvatar: !!u.avatarDataUrl, createdAt: u.createdAt,
  };
}
