import { useState } from "react";
import { View } from "react-native";
import { errorMessage } from "@/api/client";
import { Api } from "@/api/endpoints";
import { useAuth } from "@/auth/AuthProvider";
import { Button, Card, Chip, ErrorBanner, Loading, Row, Screen, Text } from "@/components/ui";
import { space, useColors } from "@/components/theme";
import { useFocusedData } from "@/lib/useAsync";
import { isoDate } from "@/lib/schedule";
import { formatMinutes, formatNumber, formatWeight, fromKg, weightUnit } from "@/lib/units";

const PR_LABEL = { max_weight: "Heaviest", est_1rm: "Est. 1-rep max", max_reps: "Most reps" } as const;
const BREAK_WEEKS = [1, 2, 3, 4];

export default function ProgressTab() {
  const { user } = useAuth();
  const c = useColors();
  const unit = user?.unitSystem ?? "metric";
  const { data, error, refreshing, reload } = useFocusedData(async () => {
    const [progress, { sessions }] = await Promise.all([Api.progress(), Api.history(30)]);
    return { progress, sessions };
  });
  const [breakWeeks, setBreakWeeks] = useState(1);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  if (!data) return error ? <Screen><ErrorBanner message={error} /><Button title="Retry" onPress={reload} /></Screen> : <Loading />;
  const p = data.progress;
  const bestByExercise = new Map<string, (typeof p.personalRecords)[number]>();
  for (const r of p.personalRecords) if (r.kind === "max_weight" && !bestByExercise.has(r.exerciseSlug)) bestByExercise.set(r.exerciseSlug, r);

  async function act(fn: () => Promise<unknown>) {
    setBusy(true);
    setActionError(null);
    try {
      await fn();
      await reload();
    } catch (e) {
      setActionError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen refreshing={refreshing} onRefresh={reload}>
      <Text variant="title">Progress</Text>
      <Row style={{ alignItems: "stretch" }}>
        <Card style={{ flex: 1 }}><Text variant="big">{p.streakWeeks}</Text><Text variant="muted">Week streak</Text></Card>
        <Card style={{ flex: 1 }}><Text variant="big">{p.totalWorkouts}</Text><Text variant="muted">Workouts</Text></Card>
      </Row>
      <Card>
        <Text variant="muted">Volume, last 7 days</Text>
        <Text variant="big">{formatNumber(fromKg(p.volume7dKg, unit))} <Text variant="muted">{weightUnit(unit)}</Text></Text>
      </Card>

      <Text variant="heading" style={{ marginTop: space(2) }}>Personal records</Text>
      {bestByExercise.size === 0 ? (
        <Text variant="muted">Finish a workout to set your first records.</Text>
      ) : (
        <Card style={{ gap: space(3) }}>
          {[...bestByExercise.values()].slice(0, 12).map((r) => (
            <Row key={r.exerciseSlug} style={{ justifyContent: "space-between" }}>
              <Text style={{ flex: 1 }}>{r.name}</Text>
              <Text style={{ fontWeight: "700" }}>{formatWeight(r.weightKg, unit)} × {r.reps}</Text>
            </Row>
          ))}
          <Text variant="small">{PR_LABEL.max_weight} set per exercise.</Text>
        </Card>
      )}

      <Text variant="heading" style={{ marginTop: space(2) }}>Taking a break</Text>
      <ErrorBanner message={actionError} />
      {p.onBreak ? (
        <Card style={{ gap: space(3) }}>
          <Text>On a break until <Text style={{ fontWeight: "700" }}>{p.onBreak.endsOn}</Text>. Your streak won't drop while you're away.</Text>
          <Button title="I'm back, end the break" variant="secondary" loading={busy} onPress={() => act(() => Api.endBreak(p.onBreak!.id))} />
        </Card>
      ) : (
        <Card style={{ gap: space(3) }}>
          <Text variant="muted">Sick, travelling or need rest? Pause your streak for up to 6 weeks.</Text>
          <Row style={{ flexWrap: "wrap" }}>
            {BREAK_WEEKS.map((w) => <Chip key={w} label={`${w} week${w > 1 ? "s" : ""}`} selected={breakWeeks === w} onPress={() => setBreakWeeks(w)} />)}
          </Row>
          <Button title="Start break" variant="secondary" loading={busy} onPress={() => act(() => Api.startBreak(isoDate(new Date(Date.now() + (breakWeeks * 7 - 1) * 864e5))))} />
        </Card>
      )}

      <Text variant="heading" style={{ marginTop: space(2) }}>History</Text>
      {data.sessions.length === 0 ? <Text variant="muted">No workouts yet.</Text> : data.sessions.map((s) => (
        <View key={s.id} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: space(3), borderBottomWidth: 1, borderBottomColor: c.border }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: "600" }}>{s.title}</Text>
            <Text variant="small">{new Date(s.completedAt).toLocaleDateString("en", { weekday: "short", day: "numeric", month: "short" })}{s.durationSec ? ` · ${formatMinutes(s.durationSec)}` : ""} · {s.setsCompleted} sets</Text>
          </View>
          <Text variant="muted">{formatNumber(fromKg(s.volumeKg, unit))} {weightUnit(unit)}</Text>
        </View>
      ))}
    </Screen>
  );
}
