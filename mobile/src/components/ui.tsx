import { ReactNode, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text as RNText, TextInput, View, type TextInputProps, type TextProps, type ViewStyle, type StyleProp, RefreshControl } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { radius, space, useColors } from "./theme";

export function Screen({ children, scroll = true, refreshing, onRefresh, edges = ["top"] }: { children: ReactNode; scroll?: boolean; refreshing?: boolean; onRefresh?: () => void; edges?: ("top" | "bottom")[] }) {
  const c = useColors();
  const body = scroll ? (
    <ScrollView
      contentContainerStyle={{ padding: space(5), paddingBottom: space(12), gap: space(4) }}
      keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={c.accent} /> : undefined}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={{ flex: 1, padding: space(5), gap: space(4) }}>{children}</View>
  );
  return <SafeAreaView edges={edges} style={{ flex: 1, backgroundColor: c.bg }}>{body}</SafeAreaView>;
}

type Variant = "title" | "heading" | "body" | "muted" | "eyebrow" | "big" | "small";
export function Text({ variant = "body", style, ...rest }: TextProps & { variant?: Variant }) {
  const c = useColors();
  const v: Record<Variant, object> = {
    title: { fontSize: 30, fontWeight: "800", color: c.text, letterSpacing: -0.5 },
    heading: { fontSize: 18, fontWeight: "700", color: c.text },
    body: { fontSize: 16, color: c.text },
    muted: { fontSize: 14, color: c.muted },
    small: { fontSize: 12, color: c.muted },
    eyebrow: { fontSize: 12, fontWeight: "700", color: c.accentInk, textTransform: "uppercase", letterSpacing: 1 },
    big: { fontSize: 36, fontWeight: "800", color: c.text },
  };
  return <RNText {...rest} style={[v[variant], style]} />;
}

export function Card({ children, style, onPress, accessibilityLabel }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; accessibilityLabel?: string }) {
  const c = useColors();
  const base = { backgroundColor: c.surface, borderColor: c.border, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.lg, padding: space(5) };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={({ pressed }) => [base, { opacity: pressed ? 0.8 : 1 }, style]}>
      {children}
    </Pressable>
  );
}

export function Button({ title, onPress, variant = "primary", loading, disabled, style }: { title: string; onPress: () => void; variant?: "primary" | "secondary" | "ghost" | "danger"; loading?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const bg = { primary: c.accent, secondary: c.surface2, ghost: "transparent", danger: "transparent" }[variant];
  const fg = { primary: c.onAccent, secondary: c.text, ghost: c.accentInk, danger: c.danger }[variant];
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [{ backgroundColor: bg, borderRadius: radius.pill, minHeight: 50, paddingHorizontal: space(5), alignItems: "center", justifyContent: "center", opacity: off ? 0.5 : pressed ? 0.85 : 1, borderWidth: variant === "danger" ? 1 : 0, borderColor: c.danger }, style]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <RNText style={{ color: fg, fontSize: 16, fontWeight: "700" }}>{title}</RNText>}
    </Pressable>
  );
}

export function Field({ label, error, hint, ...input }: TextInputProps & { label: string; error?: string; hint?: string }) {
  const c = useColors();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: space(1.5) }}>
      <Text variant="muted" style={{ fontWeight: "600", color: c.text }}>{label}</Text>
      <TextInput
        placeholderTextColor={c.muted}
        accessibilityLabel={label}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        {...input}
        style={{ backgroundColor: c.surface2, color: c.text, borderRadius: radius.md, paddingHorizontal: space(4), minHeight: 50, fontSize: 16, borderWidth: 1, borderColor: error ? c.danger : focused ? c.accent : c.border }}
      />
      {error ? <Text variant="small" style={{ color: c.danger }}>{error}</Text> : hint ? <Text variant="small">{hint}</Text> : null}
    </View>
  );
}

export function Chip({ label, selected, disabled, onPress }: { label: string; selected: boolean; disabled?: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{ paddingHorizontal: space(4), minHeight: 44, justifyContent: "center", opacity: disabled ? 0.5 : 1, borderRadius: radius.pill, backgroundColor: selected ? c.accent : c.surface2, borderWidth: 1, borderColor: selected ? c.accent : c.border }}
    >
      <RNText style={{ color: selected ? c.onAccent : c.text, fontWeight: "600", fontSize: 15 }}>{label}</RNText>
    </Pressable>
  );
}

export function ErrorBanner({ message }: { message?: string | null }) {
  const c = useColors();
  if (!message) return null;
  return (
    <View accessibilityRole="alert" style={{ backgroundColor: c.surface2, borderLeftWidth: 3, borderLeftColor: c.danger, borderRadius: radius.sm, padding: space(3) }}>
      <Text style={{ color: c.text }}>{message}</Text>
    </View>
  );
}

export function Loading() {
  const c = useColors();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: c.bg }}>
      <ActivityIndicator color={c.accent} size="large" />
    </View>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: "row", alignItems: "center", gap: space(3) }, style]}>{children}</View>;
}
