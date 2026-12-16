import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { setUnauthorizedHandler, tokenStore } from "@/api/client";
import { Api } from "@/api/endpoints";
import type { AuthResponse, User } from "@/api/types";

type Status = "loading" | "signedOut" | "signedIn";

interface AuthValue {
  status: Status;
  user: User | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (b: { name: string; email: string; password: string }) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  setUser: (u: User) => void;
}

const Ctx = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [user, setUser] = useState<User | null>(null);

  const signOut = useCallback(async () => {
    await tokenStore.clear();
    setUser(null);
    setStatus("signedOut");
  }, []);

  const refresh = useCallback(async () => {
    const { user } = await Api.me();
    setUser(user);
    setStatus("signedIn");
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => void signOut());
    (async () => {
      if (!(await tokenStore.get())) return setStatus("signedOut");
      try {
        await refresh();
      } catch {
        // Offline at launch with a stored token: stay signed out of the UI but keep the token.
        setStatus((s) => (s === "loading" ? "signedOut" : s));
      }
    })();
    return () => setUnauthorizedHandler(null);
  }, [refresh, signOut]);

  const accept = useCallback(async (r: AuthResponse) => {
    await tokenStore.set(r.token);
    setUser(r.user);
    setStatus("signedIn");
    // Reminders follow the phone's time zone.
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz) Api.updatePrefs({ timezone: tz }).catch(() => {});
  }, []);

  const value = useMemo<AuthValue>(() => ({
    status, user, signOut, refresh, setUser,
    signIn: async (email, password) => accept(await Api.signIn(email, password)),
    signUp: async (b) => accept(await Api.signUp(b)),
  }), [status, user, signOut, refresh, accept]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth outside AuthProvider");
  return v;
}
