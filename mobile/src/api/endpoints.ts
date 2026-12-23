import { api } from "./client";
import type {
  AiAllowance, AuthResponse, Break, GenerateResult, NewRecord, NotificationPrefs, Plan, Profile, ProfileInput, Progress,
  SessionSummary, ThemePreference, UnitSystem, User, WorkoutDetail,
} from "./types";

export const Api = {
  signIn: (email: string, password: string) => api<AuthResponse>("POST", "/auth/sign-in", { email, password }),
  signUp: (b: { name: string; email: string; password: string }) => api<AuthResponse>("POST", "/auth/sign-up", { ...b, acceptedTerms: true }),
  forgotPassword: (email: string) => api<{ message: string }>("POST", "/auth/forgot-password", { email }),

  me: () => api<{ user: User; profile: Profile | null }>("GET", "/me"),
  updateMe: (b: { name?: string; unitSystem?: UnitSystem; themePreference?: ThemePreference }) => api<{ user: User }>("PATCH", "/me", b),
  deleteAccount: (password: string) => api<{ ok: true }>("DELETE", "/me", { password }),

  saveProfile: (b: ProfileInput) => api<{ profile: Profile; firstTime: boolean }>("PUT", "/profile", b),

  plan: () => api<{ plan: Plan | null; ai: AiAllowance }>("GET", "/plan"),
  generatePlan: (regenerate = false) => api<GenerateResult>("POST", `/plan/generate${regenerate ? "?trigger=regenerate" : ""}`, {}, { timeoutMs: 90_000 }),
  startWorkout: (dayId: string) => api<{ sessionId: string; resumed: boolean }>("POST", `/plan/days/${dayId}/start`, {}),

  workout: (id: string) => api<WorkoutDetail>("GET", `/sessions/${id}`),
  saveWorkout: (id: string, b: { complete: boolean; durationSec: number; sets: { exerciseSlug: string; setNumber: number; weightKg: number; reps: number; completed: boolean }[] }) =>
    api<{ records: NewRecord[] }>("PUT", `/sessions/${id}`, b),
  discardWorkout: (id: string) => api<{ ok: true }>("DELETE", `/sessions/${id}`),
  history: (limit = 20) => api<{ sessions: SessionSummary[] }>("GET", `/sessions?limit=${limit}`),

  progress: () => api<Progress>("GET", "/progress"),
  startBreak: (endsOn: string, reason?: string) => api<{ break: Break }>("POST", "/breaks", { endsOn, ...(reason ? { reason } : {}) }),
  endBreak: (id: string) => api<{ ok: true }>("PATCH", `/breaks/${id}`, { end: true }),

  prefs: () => api<{ prefs: NotificationPrefs }>("GET", "/notification-prefs"),
  updatePrefs: (b: Partial<NotificationPrefs>) => api<{ prefs: NotificationPrefs }>("PATCH", "/notification-prefs", b),
};
