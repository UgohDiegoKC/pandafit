import { useEffect, useState } from "react";
import { Alert, Platform, Switch, View } from "react-native";
import { router } from "expo-router";
import { ApiError, errorMessage } from "@/api/client";
import { Api } from "@/api/endpoints";
import type { NotificationPrefs, ThemePreference, UnitSystem } from "@/api/types";
import { useAuth } from "@/auth/AuthProvider";
import { Button, Card, Chip, ErrorBanner, Field, Row, Screen, Text } from "@/components/ui";
import { space, useColors } from "@/components/theme";

const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export default function ProfileTab() {
  const { user, setUser, signOut } = useAuth();
  const c = useColors();
  const [prefs, setPrefs] = useState<NotificationPrefs | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [password, setPassword] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { Api.prefs().then((r) => setPrefs(r.prefs)).catch(() => {}); }, []);
  if (!user) return null;

  async function patchMe(b: { unitSystem?: UnitSystem; themePreference?: ThemePreference }) {
    setError(null);
    try {
      setUser((await Api.updateMe(b)).user);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function patchPrefs(b: Partial<NotificationPrefs>) {
    if (!prefs) return;
    setPrefs({ ...prefs, ...b });
    try {
      setPrefs((await Api.updatePrefs(b)).prefs);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function confirmDelete() {
    setBusy(true);
    setDeleteError(null);
    try {
      await Api.deleteAccount(password);
      await signOut();
    } catch (e) {
      setDeleteError(e instanceof ApiError && e.status === 403 ? "Password is incorrect." : errorMessage(e));
      setBusy(false);
    }
  }

  function askSignOut() {
    if (Platform.OS === "web") return void signOut();
    Alert.alert("Sign out?", undefined, [{ text: "Cancel", style: "cancel" }, { text: "Sign out", style: "destructive", onPress: () => void signOut() }]);
  }

  const toggle = (label: string, key: keyof NotificationPrefs) => prefs && (
    <Row style={{ justifyContent: "space-between", minHeight: 44 }}>
      <Text style={{ flex: 1 }}>{label}</Text>
      <Switch accessibilityLabel={label} value={!!prefs[key]} onValueChange={(v) => patchPrefs({ [key]: v })} trackColor={{ true: c.accent, false: c.surface3 }} thumbColor="#fff" />
    </Row>
  );

  return (
    <Screen>
      <View>
        <Text variant="title">{user.name}</Text>
        <Text variant="muted">{user.email}{user.isPro ? " · Pro" : ""}</Text>
      </View>
      <ErrorBanner message={error} />

      <Card style={{ gap: space(3) }}>
        <Text variant="heading">Training profile</Text>
        <Text variant="muted">Age, body, goal, gym days and limitations. Changing them doesn't rebuild your plan until you ask.</Text>
        <Button title="Edit training profile" variant="secondary" onPress={() => router.push("/onboarding?edit=1")} />
      </Card>

      <Card style={{ gap: space(3) }}>
        <Text variant="heading">Units</Text>
        <Row>
          <Chip label="kg / cm" selected={user.unitSystem === "metric"} onPress={() => patchMe({ unitSystem: "metric" })} />
          <Chip label="lb / in" selected={user.unitSystem === "imperial"} onPress={() => patchMe({ unitSystem: "imperial" })} />
        </Row>
        <Text variant="heading" style={{ marginTop: space(2) }}>Appearance</Text>
        <Row>
          {(["system", "dark", "light"] as const).map((t) => <Chip key={t} label={t[0].toUpperCase() + t.slice(1)} selected={user.themePreference === t} onPress={() => patchMe({ themePreference: t })} />)}
        </Row>
      </Card>

      {prefs && (
        <Card style={{ gap: space(1) }}>
          <Text variant="heading">Reminders</Text>
          <Text variant="small">Sent by email for now. Phone notifications are coming in the next update. Quiet hours {hhmm(prefs.quietStartMin)} to {hhmm(prefs.quietEndMin)} ({prefs.timezone}).</Text>
          {toggle("Email reminders", "emailEnabled")}
          {toggle("Gym-day reminders", "gymReminders")}
          {toggle("Break ending reminders", "breakReminders")}
          {toggle("Coach check-in reminders", "checkinReminders")}
        </Card>
      )}

      <Button title="Sign out" variant="secondary" onPress={askSignOut} />

      <Card style={{ gap: space(3), borderColor: c.danger }}>
        <Text variant="heading">Delete account</Text>
        <Text variant="muted">Permanently deletes your account, plan, workouts and records. This can't be undone.</Text>
        {deleting ? (
          <>
            <ErrorBanner message={deleteError} />
            <Field label="Confirm with your password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" />
            <Row>
              <Button title="Cancel" variant="secondary" onPress={() => { setDeleting(false); setPassword(""); }} style={{ flex: 1 }} />
              <Button title="Delete forever" variant="danger" onPress={confirmDelete} loading={busy} disabled={!password} style={{ flex: 1 }} />
            </Row>
          </>
        ) : (
          <Button title="Delete my account" variant="danger" onPress={() => setDeleting(true)} />
        )}
      </Card>
    </Screen>
  );
}
