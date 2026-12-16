import { useState } from "react";
import { View } from "react-native";
import { errorMessage } from "@/api/client";
import { Api } from "@/api/endpoints";
import { Button, Card, ErrorBanner, Field, Screen, Text } from "@/components/ui";
import { space } from "@/components/theme";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      setSent((await Api.forgotPassword(email)).message);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen edges={[]}>
      <View style={{ gap: space(2) }}>
        <Text variant="title">Reset your password</Text>
        <Text variant="muted">We'll email you a link to choose a new one.</Text>
      </View>
      {sent ? (
        <Card><Text>{sent}</Text></Card>
      ) : (
        <>
          <ErrorBanner message={error} />
          <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
          <Button title="Send reset link" onPress={submit} loading={busy} disabled={!email} />
        </>
      )}
    </Screen>
  );
}
