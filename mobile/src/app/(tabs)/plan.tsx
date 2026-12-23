import { View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Api } from "@/api/endpoints";
import { Button, Card, ErrorBanner, Loading, Row, Screen, Text } from "@/components/ui";
import { radius, space, useColors } from "@/components/theme";
import { useFocusedData } from "@/lib/useAsync";
import { WEEKDAY_LONG, WEEKDAY_SHORT } from "@/lib/schedule";

export default function PlanTab() {
  const c = useColors();
  const { data, error, refreshing, reload } = useFocusedData(() => Api.plan());
  if (!data) return error ? <Screen><ErrorBanner message={error} /><Button title="Retry" onPress={reload} /></Screen> : <Loading />;
  const { plan, ai } = data;

  if (!plan) {
    return (
      <Screen>
        <Text variant="title">Your plan</Text>
        <Card style={{ gap: space(3) }}>
          <Text variant="muted">You don't have a plan yet.</Text>
          <Button title="Generate my plan" onPress={() => router.push("/onboarding/generating")} />
        </Card>
      </Screen>
    );
  }

  const today = new Date().getDay();
  return (
    <Screen refreshing={refreshing} onRefresh={reload}>
      <View style={{ gap: space(1) }}>
        <Text variant="eyebrow">{plan.source === "ai" ? "AI coach plan" : plan.source === "edited" ? "Your edited plan" : "Template plan"}</Text>
        <Text variant="title">{plan.name}</Text>
        <Text variant="muted">{plan.summary}</Text>
      </View>

      <Row style={{ justifyContent: "space-between" }}>
        {[1, 2, 3, 4, 5, 6, 0].map((d) => {
          const on = plan.days.some((x) => x.weekday === d);
          return (
            <View key={d} style={{ alignItems: "center", gap: space(1) }}>
              <Text variant="small" style={{ color: d === today ? c.accentInk : c.muted, fontWeight: d === today ? "800" : "500" }}>{WEEKDAY_SHORT[d][0]}</Text>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: on ? c.accent : c.surface3 }} />
            </View>
          );
        })}
      </Row>

      {plan.days.map((d) => (
        <Card key={d.id} onPress={() => router.push(`/plan/day/${d.id}`)} accessibilityLabel={`${WEEKDAY_LONG[d.weekday]}: ${d.title}`} style={{ gap: space(1) }}>
          <Row style={{ justifyContent: "space-between" }}>
            <Text variant="eyebrow" style={{ color: d.weekday === today ? c.accentInk : c.muted }}>{WEEKDAY_LONG[d.weekday]}{d.weekday === today ? " · Today" : ""}</Text>
            <Ionicons name="chevron-forward" size={18} color={c.muted} />
          </Row>
          <Text variant="heading">{d.title}</Text>
          <Text variant="muted">{d.exercises.length} exercises · ~{d.estMinutes} min · {d.focus}</Text>
        </Card>
      ))}

      <View style={{ backgroundColor: c.surface2, borderRadius: radius.md, padding: space(4), gap: space(2) }}>
        <Text variant="heading">Why this plan</Text>
        <Text variant="muted">{plan.rationale}</Text>
        {plan.safetyNotes.map((n) => <Text key={n} variant="small">• {n}</Text>)}
      </View>
      {ai.resetsAt ? (
        <Text variant="small">{ai.remaining} of {ai.limit} AI plans left this month. Resets {new Date(ai.resetsAt).toLocaleDateString(undefined, { day: "numeric", month: "long", timeZone: "UTC" })}.</Text>
      ) : ai.remaining > 0 ? (
        <Text variant="small">You have {ai.remaining} free AI plan to try. Rebuild to use it.</Text>
      ) : (
        <Card style={{ gap: space(1) }}>
          <Text variant="heading">{plan.source === "ai" ? "This was your free AI plan" : "You've used your free AI plan"}</Text>
          <Text variant="muted">PandaFit Pro members get new AI plans every month.{plan.source === "ai" ? " Rebuilding now replaces this plan with a template." : ""}</Text>
        </Card>
      )}
      <Button title={ai.remaining > 0 ? "Rebuild with AI" : "Rebuild my plan"} disabled={ai.tier === "pro" && ai.remaining === 0} variant="secondary" onPress={() => router.push("/onboarding/generating?regenerate=1")} />
    </Screen>
  );
}
