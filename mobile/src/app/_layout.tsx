import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "@/auth/AuthProvider";
import { useColors } from "@/components/theme";
import { Loading } from "@/components/ui";

function RootStack() {
  const { status, user } = useAuth();
  const c = useColors();
  if (status === "loading") return <Loading />;
  const signedIn = status === "signedIn";
  const onboarded = signedIn && !!user?.onboarded;
  return (
    <>
      <StatusBar style={c.scheme === "dark" ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: c.bg },
          headerTintColor: c.accentInk,
          headerTitleStyle: { color: c.text },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: c.bg },
          headerBackButtonDisplayMode: "minimal",
        }}
      >
        <Stack.Protected guard={onboarded}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="plan/day/[dayId]" options={{ title: "" }} />
          <Stack.Screen name="workout/[sessionId]" options={{ headerShown: false, gestureEnabled: false }} />
          <Stack.Screen name="workout/summary" options={{ headerShown: false, gestureEnabled: false }} />
        </Stack.Protected>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="onboarding/index" options={{ title: onboarded ? "Training profile" : "Your profile", headerBackVisible: onboarded }} />
          <Stack.Screen name="onboarding/generating" options={{ headerShown: false, gestureEnabled: false }} />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <RootStack />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
