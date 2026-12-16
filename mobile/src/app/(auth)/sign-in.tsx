import { useState } from "react";
import { KeyboardAvoidingView, Platform, View } from "react-native";
import { Link } from "expo-router";
import { errorMessage } from "@/api/client";
import { useAuth } from "@/auth/AuthProvider";
import { Button, ErrorBanner, Field, Screen, Text } from "@/components/ui";
import { space, useColors } from "@/components/theme";

export default function SignIn() {
  const { signIn } = useAuth();
  const c = useColors();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await signIn(email, password);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen>
        <View style={{ marginTop: space(10), marginBottom: space(6), gap: space(2) }}>
          <Text style={{ fontSize: 44 }} accessibilityElementsHidden>🐼</Text>
          <Text variant="title">Welcome back</Text>
          <Text variant="muted">Sign in to see today's workout.</Text>
        </View>
        <ErrorBanner message={error} />
        <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" returnKeyType="next" />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" textContentType="password" returnKeyType="go" onSubmitEditing={submit} />
        <Button title="Sign in" onPress={submit} loading={busy} disabled={!email || !password} />
        <Link href="/forgot-password" style={{ color: c.accentInk, textAlign: "center", padding: space(2), fontWeight: "600" }}>Forgot password?</Link>
        <View style={{ flexDirection: "row", justifyContent: "center", gap: space(1), marginTop: space(4) }}>
          <Text variant="muted">New to PandaFit?</Text>
          <Link href="/sign-up" style={{ color: c.accentInk, fontWeight: "700", fontSize: 14 }}>Create an account</Link>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}
