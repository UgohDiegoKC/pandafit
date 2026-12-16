import { useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { errorMessage } from "@/api/client";
import { Api } from "@/api/endpoints";
import { Button, Card, ErrorBanner, Loading, Row, Screen, Text } from "@/components/ui";
import { space, useColors } from "@/components/theme";
import { useFocusedData } from "@/lib/useAsync";
import { WEEKDAY_LONG } from "@/lib/schedule";

export default function DayDetail() {
  const { dayId } = useLocalSearchParams<{ dayId: string }>();
  const c = useColors();
  const { data, error, reload } = useFocusedData(() => Api.plan());
  const [busy, setBusy] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  if (!data) return error ? <Screen edges={[]}><ErrorBanner message={error} /><Button title="Retry" onPress={reload} /></Screen> : <Loading />;
  const day = data.plan?.days.find((d) => d.id === dayId);
  if (!day) {
    return (
      <Screen edges={[]}>
        <Text variant="heading">This workout isn't in your current plan.</Text>
        <Button title="Back to plan" onPress={() => router.replace("/plan")} />
      </Screen>
    );
  }

  async function start() {
    setBusy(true);
    setStartError(null);
    try {
      const { sessionId } = await Api.startWorkout(day!.id);
      router.push(`/workout/${sessionId}`);
    } catch (e) {
      setStartError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Screen edges={[]}>
        <View style={{ gap: space(1) }}>
          <Text variant="eyebrow">{WEEKDAY_LONG[day.weekday]}</Text>
          <Text variant="title">{day.title}</Text>
          <Text variant="muted">~{day.estMinutes} min · {day.focus}</Text>
        </View>
        {day.exercises.map((e, i) => {
          return (
            <Card key={e.id} style={{ gap: space(1), padding: space(4) }}>
              <Row>
                <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: c.accent, alignItems: "center", justifyContent: "center" }}>
                  <Text style={{ color: c.onAccent, fontWeight: "800", fontSize: 13 }}>{i + 1}</Text>
                </View>
                <Text variant="heading" style={{ flex: 1 }}>{e.name}</Text>
              </Row>
              <Text variant="muted">{e.sets} sets × {e.repsMin === e.repsMax ? e.repsMin : `${e.repsMin}–${e.repsMax}`} {e.timed ? "sec" : "reps"} · rest {e.restSec}s</Text>
              <Text variant="small">{e.weightGuidance}</Text>
              {e.notes ? <Text variant="small" style={{ fontStyle: "italic" }}>{e.notes}</Text> : null}
            </Card>
          );
        })}
        <ErrorBanner message={startError} />
        <Text variant="small" style={{ textAlign: "center" }}>Swapping exercises comes to the app soon. You can edit a day on the web meanwhile.</Text>
      </Screen>
      <View style={{ padding: space(5), paddingBottom: space(8), backgroundColor: c.bg, borderTopColor: c.border, borderTopWidth: 1 }}>
        <Button title="Start workout" onPress={start} loading={busy} />
      </View>
    </View>
  );
}
