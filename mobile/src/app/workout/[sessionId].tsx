import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useKeepAwake } from "expo-keep-awake";
import * as Haptics from "expo-haptics";
import { Ionicons } from "@expo/vector-icons";
import { errorMessage } from "@/api/client";
import { Api } from "@/api/endpoints";
import type { WorkoutExercise } from "@/api/types";
import { useAuth } from "@/auth/AuthProvider";
import { Button, ErrorBanner, Loading, Row, Text } from "@/components/ui";
import { radius, space, useColors } from "@/components/theme";
import { addSet, completeSet, progress, removeSet, toPayload, updateSet } from "@/lib/logger";
import { formatClock, formatWeight, fromKg, round1, toKg, weightUnit } from "@/lib/units";

const haptic = (fn: () => Promise<void>) => { if (Platform.OS !== "web") fn().catch(() => {}); };

export default function WorkoutLogger() {
  useKeepAwake();
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const { user } = useAuth();
  const unit = user?.unitSystem ?? "metric";
  const c = useColors();

  const [title, setTitle] = useState("");
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [exercises, setExercises] = useState<WorkoutExercise[] | null>(null);
  const [idx, setIdx] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [rest, setRest] = useState<{ total: number; endsAt: number } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  const dirty = useRef(false);

  useEffect(() => {
    Api.workout(sessionId).then((d) => {
      if (d.session.completedAt) return router.replace({ pathname: "/workout/summary", params: { sessionId } });
      setTitle(d.session.title);
      setStartedAt(new Date(d.session.startedAt).getTime());
      setExercises(d.exercises);
    }).catch((e) => setLoadError(errorMessage(e)));
  }, [sessionId]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const elapsed = startedAt ? (now - startedAt) / 1000 : 0;
  const restLeft = rest ? Math.max(0, Math.ceil((rest.endsAt - now) / 1000)) : 0;

  useEffect(() => {
    if (rest && restLeft === 0) {
      haptic(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
      setRest(null);
    }
  }, [rest, restLeft]);

  // Autosave: the server replaces the session's sets on every PUT, so saving often is safe
  // and means a dead battery or a closed app loses at most a few seconds of logging.
  const persist = useCallback(async (complete: boolean, list = exercises) => {
    if (!list || !startedAt) return null;
    const r = await Api.saveWorkout(sessionId, toPayload(list, complete, (Date.now() - startedAt) / 1000));
    dirty.current = false;
    return r;
  }, [exercises, sessionId, startedAt]);

  useEffect(() => {
    if (!dirty.current || finishing) return;
    const t = setTimeout(() => { persist(false).then(() => setSaveError(null)).catch(() => setSaveError("Not saved yet. We'll keep trying while you log.")); }, 1500);
    return () => clearTimeout(t);
  }, [exercises, persist, finishing]);

  const change = (fn: (cur: WorkoutExercise[]) => WorkoutExercise[]) => {
    dirty.current = true;
    setExercises((cur) => (cur ? fn(cur) : cur));
  };

  if (loadError) return <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, padding: space(5), gap: space(4) }}><ErrorBanner message={loadError} /><Button title="Back" onPress={() => router.back()} /></SafeAreaView>;
  if (!exercises || !startedAt) return <Loading />;

  const ex = exercises[idx];
  const prog = progress(exercises);
  const best = Math.max(0, ...ex.sets.filter((s) => s.completed).map((s) => s.weightKg));
  const beatsPr = ex.prWeightKg !== null && best > ex.prWeightKg;
  const step = unit === "imperial" ? 5 : 2.5;
  const reps = ex.repsMin === null ? "" : ex.repsMin === ex.repsMax ? `${ex.repsMin}` : `${ex.repsMin}–${ex.repsMax}`;

  function tick(si: number) {
    const wasDone = ex.sets[si].completed;
    change((cur) => completeSet(cur, idx, si));
    if (!wasDone) {
      haptic(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
      const last = si === ex.sets.length - 1 && idx === exercises!.length - 1;
      if (!last && ex.restSec) setRest({ total: ex.restSec, endsAt: Date.now() + ex.restSec * 1000 });
    }
  }

  async function finish() {
    setFinishing(true);
    setSaveError(null);
    try {
      const r = await persist(true);
      router.replace({ pathname: "/workout/summary", params: { sessionId, records: JSON.stringify(r?.records ?? []) } });
    } catch (e) {
      setSaveError(`${errorMessage(e)} Your sets are still here.`);
      setFinishing(false);
    }
  }

  function confirmFinish() {
    if (prog.done === 0) return setSaveError("Tick at least one set before finishing, or leave and come back later.");
    if (Platform.OS === "web" || prog.done === prog.total) return void finish();
    Alert.alert("Finish workout?", `${prog.done} of ${prog.total} sets done.`, [{ text: "Keep going", style: "cancel" }, { text: "Finish", onPress: () => void finish() }]);
  }

  async function leave() {
    try { if (dirty.current) await persist(false); } catch { /* the server keeps the last autosave */ }
    router.back();
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={["top", "bottom"]}>
      <Row style={{ justifyContent: "space-between", paddingHorizontal: space(5), paddingVertical: space(2) }}>
        <Pressable onPress={leave} accessibilityRole="button" accessibilityLabel="Leave workout. Progress is kept." style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.surface2, alignItems: "center", justifyContent: "center" }}>
          <Ionicons name="chevron-down" size={22} color={c.text} />
        </Pressable>
        <Text variant="muted" numberOfLines={1} style={{ flex: 1, textAlign: "center" }}>{title}</Text>
        <Text style={{ fontVariant: ["tabular-nums"], fontWeight: "700", width: 64, textAlign: "right" }} accessibilityLabel={`Elapsed ${formatClock(elapsed)}`}>{formatClock(elapsed)}</Text>
      </Row>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: space(5), gap: space(2) }} style={{ flexGrow: 0 }}>
        {exercises.map((e, i) => {
          const done = e.sets.length > 0 && e.sets.every((s) => s.completed);
          return (
            <Pressable key={e.slug} onPress={() => setIdx(i)} accessibilityRole="tab" accessibilityState={{ selected: i === idx }} accessibilityLabel={e.name}
              style={{ height: 36, minWidth: 36, paddingHorizontal: space(3), borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: i === idx ? c.accent : done ? c.accentSoft : c.surface2 }}>
              {done && i !== idx ? <Ionicons name="checkmark" size={16} color={c.accentInk} /> : <Text style={{ fontWeight: "700", color: i === idx ? c.onAccent : c.text }}>{i + 1}</Text>}
            </Pressable>
          );
        })}
      </ScrollView>

      <ScrollView contentContainerStyle={{ padding: space(5), gap: space(3), paddingBottom: space(64) }} keyboardShouldPersistTaps="handled">
        <Text variant="title" style={{ fontSize: 26 }}>{ex.name}</Text>
        <Text variant="muted">{ex.targetSets} sets{reps ? ` × ${reps} ${ex.timed ? "sec" : "reps"}` : ""}{ex.restSec ? ` · rest ${ex.restSec}s` : ""}</Text>
        {ex.guidance ? <Text variant="small">{ex.guidance}</Text> : null}
        <Row style={{ flexWrap: "wrap" }}>
          {ex.last && <Text variant="small" style={{ backgroundColor: c.surface2, paddingHorizontal: space(2), paddingVertical: space(1), borderRadius: radius.sm }}>Last time {formatWeight(ex.last.weightKg, unit)} × {ex.last.reps}</Text>}
          {ex.monthBest && <Text variant="small" style={{ backgroundColor: c.surface2, paddingHorizontal: space(2), paddingVertical: space(1), borderRadius: radius.sm }}>Best this month {formatWeight(ex.monthBest.weightKg, unit)}</Text>}
          {beatsPr && <Text variant="small" style={{ backgroundColor: c.accent, color: c.onAccent, fontWeight: "800", paddingHorizontal: space(2), paddingVertical: space(1), borderRadius: radius.sm }}>New record!</Text>}
        </Row>

        <Row style={{ marginTop: space(2), paddingHorizontal: space(1) }}>
          <Text variant="small" style={{ width: 28 }}>Set</Text>
          <Text variant="small" style={{ flex: 1, textAlign: "center" }}>{ex.timed ? "Added weight" : "Weight"} ({weightUnit(unit)})</Text>
          <Text variant="small" style={{ width: 92, textAlign: "center" }}>{ex.timed ? "Seconds" : "Reps"}</Text>
          <View style={{ width: 48 }} />
        </Row>

        {ex.sets.map((s, si) => (
          <Row key={si} style={{ backgroundColor: s.completed ? c.accentSoft : c.surface, borderRadius: radius.md, padding: space(2), borderWidth: 1, borderColor: s.completed ? c.accent : c.border }}>
            <Text style={{ width: 28, textAlign: "center", fontWeight: "700" }}>{si + 1}</Text>
            <Row style={{ flex: 1, gap: space(1), justifyContent: "center" }}>
              <Stepper icon="remove" label={`Less weight, set ${si + 1}`} onPress={() => change((cur) => updateSet(cur, idx, si, { weightKg: Math.max(0, toKg(round1(fromKg(s.weightKg, unit)) - step, unit)) }))} />
              <NumberInput value={round1(fromKg(s.weightKg, unit))} decimal label={`Weight for set ${si + 1}`} onChange={(v) => change((cur) => updateSet(cur, idx, si, { weightKg: toKg(v, unit) }))} />
              <Stepper icon="add" label={`More weight, set ${si + 1}`} onPress={() => change((cur) => updateSet(cur, idx, si, { weightKg: toKg(round1(fromKg(s.weightKg, unit)) + step, unit) }))} />
            </Row>
            <Row style={{ width: 92, gap: space(1), justifyContent: "center" }}>
              <NumberInput value={s.reps} label={`${ex.timed ? "Seconds" : "Reps"} for set ${si + 1}`} onChange={(v) => change((cur) => updateSet(cur, idx, si, { reps: Math.round(v) }))} />
            </Row>
            <Pressable onPress={() => tick(si)} accessibilityRole="checkbox" accessibilityState={{ checked: s.completed }} accessibilityLabel={`Set ${si + 1} done`}
              style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: s.completed ? c.accent : c.surface2 }}>
              <Ionicons name="checkmark" size={22} color={s.completed ? c.onAccent : c.muted} />
            </Pressable>
          </Row>
        ))}
        <Row style={{ justifyContent: "center" }}>
          <Button title="Remove set" variant="ghost" onPress={() => change((cur) => removeSet(cur, idx))} disabled={ex.sets.length <= 1} />
          <Button title="Add set" variant="ghost" onPress={() => change((cur) => addSet(cur, idx))} />
        </Row>
        {ex.notes ? <Text variant="small" style={{ fontStyle: "italic" }}>{ex.notes}</Text> : null}
      </ScrollView>

      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: space(5), paddingBottom: space(9), backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.border, gap: space(3) }}>
        {rest && (
          <Row style={{ backgroundColor: c.surface2, borderRadius: radius.md, padding: space(3) }} >
            <Ionicons name="timer-outline" size={22} color={c.accentInk} />
            <View style={{ flex: 1 }} accessibilityLiveRegion="polite">
              <Text style={{ fontWeight: "800", fontSize: 20, fontVariant: ["tabular-nums"] }}>Rest {formatClock(restLeft)}</Text>
              <View style={{ height: 4, backgroundColor: c.surface3, borderRadius: 2, marginTop: space(1) }}>
                <View style={{ height: 4, width: `${(restLeft / rest.total) * 100}%`, backgroundColor: c.accent, borderRadius: 2 }} />
              </View>
            </View>
            <Button title="+15s" variant="ghost" onPress={() => setRest({ ...rest, total: rest.total + 15, endsAt: rest.endsAt + 15_000 })} />
            <Button title="Skip" variant="ghost" onPress={() => setRest(null)} />
          </Row>
        )}
        <ErrorBanner message={saveError} />
        <Row>
          {idx < exercises.length - 1
            ? <Button title="Next exercise" variant="secondary" onPress={() => setIdx(idx + 1)} style={{ flex: 1 }} />
            : null}
          <Button title={`Finish (${prog.done}/${prog.total})`} onPress={confirmFinish} loading={finishing} style={{ flex: 1 }} />
        </Row>
      </View>
    </SafeAreaView>
  );
}

function Stepper({ icon, label, onPress }: { icon: "add" | "remove"; label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={4}
      style={{ width: 32, height: 44, borderRadius: radius.sm, alignItems: "center", justifyContent: "center", backgroundColor: c.surface2 }}>
      <Ionicons name={icon} size={18} color={c.text} />
    </Pressable>
  );
}

/** Numeric input that only commits on blur, so typing "12." doesn't get rewritten mid-edit. */
function NumberInput({ value, onChange, decimal, label }: { value: number; onChange: (v: number) => void; decimal?: boolean; label: string }) {
  const c = useColors();
  const [text, setText] = useState(String(value));
  const [editing, setEditing] = useState(false);
  useEffect(() => { if (!editing) setText(String(value)); }, [value, editing]);
  return (
    <TextInput
      accessibilityLabel={label}
      value={text}
      onChangeText={setText}
      onFocus={() => setEditing(true)}
      onBlur={() => {
        setEditing(false);
        const v = Number(text.replace(",", "."));
        if (Number.isFinite(v) && v >= 0) onChange(v);
        else setText(String(value));
      }}
      keyboardType={decimal ? "decimal-pad" : "number-pad"}
      selectTextOnFocus
      style={{ width: 56, height: 44, textAlign: "center", fontSize: 18, fontWeight: "700", color: c.text, backgroundColor: c.surface2, borderRadius: radius.sm }}
    />
  );
}
