import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { errorMessage } from "@/api/client";
import { Api } from "@/api/endpoints";
import { useAuth } from "@/auth/AuthProvider";
import { Button, Card, ErrorBanner, Loading, Row, Screen, Text } from "@/components/ui";
import { radius, space, useColors } from "@/components/theme";
import { useFocusedData } from "@/lib/useAsync";
import { isoDate, nextPlanDay, WEEKDAY_LONG } from "@/lib/schedule";
import { formatNumber, fromKg, weightUnit } from "@/lib/units";

export default function Today() {
  const { user } = useAuth();
  const c = useColors();
  const unit = user?.unitSystem ?? "metric";
  const { data, error, refreshing, reload } = useFocusedData(async () => {
    const [{ plan }, progress, { sessions }] = await Promise.all([Api.plan(), Api.progress(), Api.history(1)]);
    return { plan, progress, last: sessions[0] ?? null };
  });
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  if (!data) return error ? <Screen><ErrorBanner message={error} /><Button title="Retry" onPress={reload} /></Screen> : <Loading />;

  const now = new Date();
  const todayDone = !!data.last && isoDate(new Date(data.last.completedAt)) === isoDate(now);
  const next = data.plan ? nextPlanDay(data.plan.days, now, todayDone) : null;
  const p = data.progress;

  async function start(dayId: string) {
    setStarting(true);
    setStartError(null);
    try {
      const { sessionId } = await Api.startWorkout(dayId);
      router.push(`/workout/${sessionId}`);
    } catch (e) {
      setStartError(errorMessage(e));
    } finally {
      setStarting(false);
    }
  }

  return (
    <Screen refreshing={refreshing} onRefresh={reload}>
      <View>
        <Text variant="muted">{now.toLocaleDateString("en", { weekday: "long", day: "numeric", month: "short" })}</Text>
        <Text variant="title">Hi, {user?.name.split(" ")[0]}</Text>
      </View>

      {p.onBreak && (
        <Card style={{ flexDirection: "row", alignItems: "center", gap: space(3), padding: space(4) }} onPress={() => router.push("/progress")}>
          <Ionicons name="cafe" size={22} color={c.accentInk} />
          <Text style={{ flex: 1 }}>You're on a break until <Text style={{ fontWeight: "700" }}>{p.onBreak.endsOn}</Text>. Your streak is paused, not lost.</Text>
        </Card>
      )}

      {!next ? (
        <Card style={{ gap: space(3) }}>
          <Text variant="heading">No plan yet</Text>
          <Text variant="muted">Let your coach build a plan from your profile.</Text>
          <Button title="Generate my plan" onPress={() => router.push("/onboarding/generating")} />
        </Card>
      ) : (
        <Card style={{ gap: space(3) }} onPress={() => router.push(`/plan/day/${next.day.id}`)} accessibilityLabel={`${next.isToday ? "Today" : "Up next"}: ${next.day.title}`}>
          <Row style={{ justifyContent: "space-between" }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 3, borderColor: c.accent, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ fontWeight: "800" }}>{next.day.position + 1}</Text>
            </View>
            <Text variant="eyebrow">{next.isToday ? "Today" : "Up next"}</Text>
          </Row>
          <View style={{ marginTop: space(4) }}>
            <Text style={{ fontSize: 26, fontWeight: "800" }}>{next.day.title}</Text>
            <Text variant="muted">{WEEKDAY_LONG[next.day.weekday]} · {next.day.exercises.length} exercises · ~{next.day.estMinutes} min</Text>
            <Text variant="muted">{next.day.focus}</Text>
          </View>
          <ErrorBanner message={startError} />
          <Button title={next.isToday ? "Start workout" : "Start anyway"} onPress={() => start(next.day.id)} loading={starting} variant={next.isToday ? "primary" : "secondary"} />
        </Card>
      )}

      <Row style={{ alignItems: "stretch" }}>
        <Card style={{ flex: 1, gap: space(6) }}>
          <Ionicons name="flame" size={22} color={c.accentInk} />
          <View>
            <Text variant="big">{p.streakWeeks}<Text variant="muted"> wk</Text></Text>
            <Text variant="muted">Weekly streak</Text>
          </View>
        </Card>
        <Card style={{ flex: 1, gap: space(6) }}>
          <Text variant="eyebrow">This week</Text>
          <View>
            <Text variant="big">{p.workouts7d}<Text variant="muted"> / {data.plan?.days.length ?? 0}</Text></Text>
            <Text variant="muted">Workouts (7 days)</Text>
          </View>
        </Card>
      </Row>

      <Card style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <View>
          <Text variant="heading">Volume lifted</Text>
          <Text variant="muted">Last 7 days</Text>
        </View>
        <Text style={{ fontSize: 28, fontWeight: "800" }}>{formatNumber(fromKg(p.volume7dKg, unit))}<Text variant="muted"> {weightUnit(unit)}</Text></Text>
      </Card>

      {data.last && (
        <View style={{ backgroundColor: c.surface2, borderRadius: radius.md, padding: space(4) }}>
          <Text variant="small">Last workout</Text>
          <Text style={{ fontWeight: "700" }}>{data.last.title} · {new Date(data.last.completedAt).toLocaleDateString("en", { weekday: "short", day: "numeric", month: "short" })}</Text>
        </View>
      )}
    </Screen>
  );
}
