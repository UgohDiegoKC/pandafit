import { Stack } from "expo-router";
import { useColors } from "@/components/theme";

export default function AuthLayout() {
  const c = useColors();
  return (
    <Stack screenOptions={{ headerStyle: { backgroundColor: c.bg }, headerTintColor: c.accentInk, headerTitleStyle: { color: c.text }, headerShadowVisible: false, contentStyle: { backgroundColor: c.bg }, headerBackButtonDisplayMode: "minimal" }}>
      <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      <Stack.Screen name="sign-up" options={{ title: "" }} />
      <Stack.Screen name="forgot-password" options={{ title: "" }} />
    </Stack>
  );
}
