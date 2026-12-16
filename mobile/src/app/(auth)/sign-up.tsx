import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ApiError, errorMessage } from "@/api/client";
import { useAuth } from "@/auth/AuthProvider";
import { Button, ErrorBanner, Field, Row, Screen, Text } from "@/components/ui";
import { space, useColors } from "@/components/theme";

export default function SignUp() {
  const { signUp } = useAuth();
  const c = useColors();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [terms, setTerms] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    setFields({});
    try {
      await signUp({ name, email, password });
    } catch (e) {
      if (e instanceof ApiError && e.fieldErrors) setFields(e.fieldErrors);
      else setError(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen edges={[]}>
        <View style={{ gap: space(2), marginBottom: space(2) }}>
          <Text variant="title">Create your account</Text>
          <Text variant="muted">A few questions next, then your coach builds your plan.</Text>
        </View>
        <ErrorBanner message={error} />
        <Field label="Name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" error={fields.name} />
        <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" error={fields.email} />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword" error={fields.password} hint="At least 10 characters, with a letter and a number." />
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: terms }} onPress={() => setTerms(!terms)} style={{ minHeight: 44, justifyContent: "center" }}>
          <Row>
            <Ionicons name={terms ? "checkbox" : "square-outline"} size={24} color={terms ? c.accent : c.muted} />
            <Text variant="muted" style={{ flex: 1 }}>I accept the terms and privacy policy, and I'm 18 or older.</Text>
          </Row>
        </Pressable>
        <Button title="Create account" onPress={submit} loading={busy} disabled={!terms || !name || !email || !password} />
      </Screen>
    </KeyboardAvoidingView>
  );
}
