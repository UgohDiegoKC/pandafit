import { useEffect, useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Api } from "@/api/endpoints";
import type { NewRecord, WorkoutDetail } from "@/api/types";
import { useAuth } from "@/auth/AuthProvider";
import { Button, Card, Loading, Row, Screen, Text } from "@/components/ui";
import { radius, space, useColors } from "@/components/theme";
import { formatMinutes, formatNumber, formatWeight, fromKg, weightUnit } from "@/lib/units";

const KIND = { max_weight: "Heaviest set", est_1rm: "Est. 1-rep max", max_reps: "Most reps" } as const;

export default function Summary() {
  const { sessionId, records: raw } = useLocalSearchParams<{ sessionId: string; records?: string }>();
  const { user } = useAuth();
  const unit = user?.unitSystem ?? "metric";
  const c = useColors();
  const [detail, setDetail] = useState<WorkoutDetail | null>(null);
  const records: NewRecord[] = (() => { try { return raw ? JSON.parse(raw) : []; } catch { return []; } })();

  useEffect(() => { Api.workout(sessionId).then(setDetail).catch(() => router.replace("/")); }, [sessionId]);
  if (!detail) return <Loading />;

  const done = detail.exercises.flatMap((e) => e.sets.filter((s) => s.completed));
  const volume = done.reduce((n, s) => n + s.weightKg * s.reps, 0);
  const nameOf = (slug: string) => detail.exercises.find((e) => e.slug === slug)?.name ?? slug;

  return (
    <Screen edges={["top", "bottom"]}>
      <View style={{ alignItems: "center", gap: space(2), marginTop: space(8) }}>
        <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: c.accent, alignItems: "center", justifyContent: "center" }}>
          <Ionicons name={records.length ? "trophy" : "checkmark"} size={36} color={c.onAccent} />
        </View>
        <Text variant="title" style={{ textAlign: "center" }}>{records.length ? "New personal best!" : "Workout done"}</Text>
        <Text variant="muted">{detail.session.title}</Text>
      </View>
      <Row style={{ alignItems: "stretch" }}>
        <Card style={{ flex: 1, alignItems: "center" }}><Text style={{ fontSize: 22, fontWeight: "800" }}>{detail.session.durationSec ? formatMinutes(detail.session.durationSec) : "–"}</Text><Text variant="small">Time</Text></Card>
        <Card style={{ flex: 1, alignItems: "center" }}><Text style={{ fontSize: 22, fontWeight: "800" }}>{done.length}</Text><Text variant="small">Sets</Text></Card>
        <Card style={{ flex: 1, alignItems: "center" }}><Text style={{ fontSize: 22, fontWeight: "800" }}>{formatNumber(fromKg(volume, unit))}</Text><Text variant="small">{weightUnit(unit)} lifted</Text></Card>
      </Row>
      {records.map((r) => (
        <Row key={r.exerciseSlug + r.kind} style={{ backgroundColor: c.accentSoft, borderRadius: radius.md, padding: space(4) }}>
          <Ionicons name="trophy-outline" size={20} color={c.accentInk} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: "700" }}>{nameOf(r.exerciseSlug)}</Text>
            <Text variant="small">{KIND[r.kind]}: {r.kind === "max_reps" ? `${r.value} reps` : formatWeight(r.value, unit)}</Text>
          </View>
        </Row>
      ))}
      <Button title="Done" onPress={() => router.replace("/")} style={{ marginTop: space(4) }} />
    </Screen>
  );
}
