import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { ApiError, errorMessage } from "@/api/client";
import { Api } from "@/api/endpoints";
import type { Experience, Goal, ProfileInput, Sex, UnitSystem } from "@/api/types";
import { useAuth } from "@/auth/AuthProvider";
import { Button, Card, Chip, ErrorBanner, Field, Row, Screen, Text } from "@/components/ui";
import { radius, space, useColors } from "@/components/theme";
import { WEEKDAY_SHORT } from "@/lib/schedule";
import { fromKg, heightUnit, round1, weightUnit } from "@/lib/units";

const SEXES: [Sex, string][] = [["male", "Male"], ["female", "Female"], ["other", "Other"], ["prefer_not", "Prefer not to say"]];
const GOALS: [Goal, string][] = [["build_muscle", "Build muscle"], ["lose_fat", "Lose fat"], ["get_stronger", "Get stronger"], ["general_fitness", "General fitness"], ["endurance", "Endurance"]];
const EXPERIENCE: [Experience, string, string][] = [
  ["beginner", "Beginner", "New to the gym or back after a long break"],
  ["intermediate", "Intermediate", "Training consistently for 6+ months"],
  ["advanced", "Advanced", "Years of structured training"],
];
const LENGTHS = [30, 45, 60, 75, 90];
const STEPS = ["About you", "Your body", "Your goal", "Your week", "Health & safety"];

/** Which step each server field error belongs to, so we can jump back to it. */
const FIELD_STEP: Record<string, number> = { age: 0, sex: 0, weight: 1, height: 1, unitSystem: 1, goal: 2, experience: 2, gymDays: 3, sessionMinutes: 3, limitations: 4, healthConsent: 4 };

function Why({ children }: { children: string }) {
  const c = useColors();
  return (
    <Row style={{ backgroundColor: c.surface2, borderRadius: radius.md, padding: space(3), alignItems: "flex-start" }}>
      <Ionicons name="information-circle-outline" size={16} color={c.accentInk} style={{ marginTop: 1 }} />
      <Text variant="small" style={{ flex: 1 }}>{children}</Text>
    </Row>
  );
}

export default function Onboarding() {
  const { user, refresh } = useAuth();
  const editing = useLocalSearchParams<{ edit?: string }>().edit === "1";
  const c = useColors();
  const [step, setStep] = useState(0);
  const [age, setAge] = useState("");
  const [sex, setSex] = useState<Sex | null>(null);
  const [unit, setUnit] = useState<UnitSystem>(user?.unitSystem ?? "metric");
  const [weight, setWeight] = useState("");
  const [height, setHeight] = useState("");
  const [goal, setGoal] = useState<Goal | null>(null);
  const [experience, setExperience] = useState<Experience | null>(null);
  const [days, setDays] = useState<number[]>([]);
  const [minutes, setMinutes] = useState(45);
  const [limitations, setLimitations] = useState("");
  const [consent, setConsent] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Editing an existing profile: prefill.
  useEffect(() => {
    if (!editing) return;
    Api.me().then(({ profile: p, user: u }) => {
      if (!p) return;
      const us = u.unitSystem;
      setAge(String(p.age)); setSex(p.sex); setUnit(us);
      setWeight(String(round1(fromKg(p.weightKg, us))));
      setHeight(String(round1(us === "imperial" ? p.heightCm / 2.54 : p.heightCm)));
      setGoal(p.goal); setExperience(p.experience); setDays(p.gymDays); setMinutes(p.sessionMinutes);
      setLimitations(p.limitations ?? ""); setConsent(true);
    }).catch(() => {});
  }, [editing]);

  const stepValid = [
    !!age && !!sex,
    !!weight && !!height,
    !!goal && !!experience,
    days.length >= 1 && days.length <= 6,
    consent,
  ][step];

  async function submit() {
    setBusy(true);
    setError(null);
    setFields({});
    const body: ProfileInput = {
      age: Number(age), sex: sex!, weight: Number(weight.replace(",", ".")), height: Number(height.replace(",", ".")), unitSystem: unit,
      goal: goal!, experience: experience!, gymDays: days, sessionMinutes: minutes, limitations: limitations.trim() || undefined, healthConsent: true,
    };
    try {
      await Api.saveProfile(body);
      await refresh();
      if (editing) router.back();
      else router.replace("/onboarding/generating");
    } catch (e) {
      if (e instanceof ApiError && e.fieldErrors) {
        setFields(e.fieldErrors);
        const first = Math.min(...Object.keys(e.fieldErrors).map((k) => FIELD_STEP[k] ?? 4));
        setStep(first);
      } else setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const toggleDay = (d: number) => setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d].sort()));

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen edges={["bottom"]}>
        <View style={{ gap: space(2) }}>
          <Text variant="eyebrow">Step {step + 1} of {STEPS.length}</Text>
          <View style={{ flexDirection: "row", gap: space(1) }}>
            {STEPS.map((_, i) => <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= step ? c.accent : c.surface3 }} />)}
          </View>
          <Text variant="title" style={{ marginTop: space(2) }}>{STEPS[step]}</Text>
        </View>
        <ErrorBanner message={error} />

        {step === 0 && (
          <>
            <Field label="Age" value={age} onChangeText={(t) => setAge(t.replace(/\D/g, ""))} keyboardType="number-pad" maxLength={3} error={fields.age} />
            <Text variant="muted" style={{ fontWeight: "600", color: c.text }}>Sex</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space(2) }}>
              {SEXES.map(([v, l]) => <Chip key={v} label={l} selected={sex === v} onPress={() => setSex(v)} />)}
            </View>
            <Why>Age and sex help set sensible starting volume and recovery. PandaFit is for adults 18+.</Why>
          </>
        )}

        {step === 1 && (
          <>
            <Text variant="muted" style={{ fontWeight: "600", color: c.text }}>Units</Text>
            <View style={{ flexDirection: "row", gap: space(2) }}>
              <Chip label="kg / cm" selected={unit === "metric"} onPress={() => setUnit("metric")} />
              <Chip label="lb / in" selected={unit === "imperial"} onPress={() => setUnit("imperial")} />
            </View>
            <Field label={`Weight (${weightUnit(unit)})`} value={weight} onChangeText={setWeight} keyboardType="decimal-pad" error={fields.weight} />
            <Field label={`Height (${heightUnit(unit)})`} value={height} onChangeText={setHeight} keyboardType="decimal-pad" error={fields.height} />
          </>
        )}

        {step === 2 && (
          <>
            <Text variant="muted" style={{ fontWeight: "600", color: c.text }}>Main goal</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space(2) }}>
              {GOALS.map(([v, l]) => <Chip key={v} label={l} selected={goal === v} onPress={() => setGoal(v)} />)}
            </View>
            <Text variant="muted" style={{ fontWeight: "600", color: c.text, marginTop: space(2) }}>Experience</Text>
            {EXPERIENCE.map(([v, l, d]) => (
              <Card key={v} onPress={() => setExperience(v)} accessibilityLabel={`${l}. ${d}`} style={{ borderColor: experience === v ? c.accent : c.border, borderWidth: experience === v ? 2 : 1, padding: space(4) }}>
                <Text variant="heading">{l}</Text>
                <Text variant="muted">{d}</Text>
              </Card>
            ))}
          </>
        )}

        {step === 3 && (
          <>
            <Text variant="muted" style={{ fontWeight: "600", color: c.text }}>Gym days</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space(2) }}>
              {[1, 2, 3, 4, 5, 6, 0].map((d) => <Chip key={d} label={WEEKDAY_SHORT[d]} selected={days.includes(d)} onPress={() => toggleDay(d)} />)}
            </View>
            {fields.gymDays ? <Text variant="small" style={{ color: c.danger }}>{fields.gymDays}</Text> : <Text variant="small">Pick 1 to 6 days. Leave at least one rest day.</Text>}
            <Text variant="muted" style={{ fontWeight: "600", color: c.text, marginTop: space(2) }}>Workout length</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space(2) }}>
              {LENGTHS.map((m) => <Chip key={m} label={`${m} min`} selected={minutes === m} onPress={() => setMinutes(m)} />)}
            </View>
          </>
        )}

        {step === 4 && (
          <>
            <Field label="Injuries or conditions (optional)" value={limitations} onChangeText={setLimitations} multiline maxLength={500} placeholder="e.g. old left-knee injury, lower-back stiffness" style={{ minHeight: 96, textAlignVertical: "top", paddingTop: space(3) }} />
            <Why>If you share something here, your plan avoids loading that area and uses safer exercise choices. PandaFit isn't a substitute for a doctor or physio. Please get clearance if you have a medical condition, are pregnant, or have been told to limit exercise.</Why>
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: consent }} onPress={() => setConsent(!consent)} style={{ minHeight: 44 }}>
              <Row style={{ alignItems: "flex-start" }}>
                <Ionicons name={consent ? "checkbox" : "square-outline"} size={24} color={consent ? c.accent : c.muted} />
                <Text variant="muted" style={{ flex: 1 }}>I consent to PandaFit using these health and body details to generate and adjust my workout plan. I can withdraw by deleting my profile.</Text>
              </Row>
            </Pressable>
            {fields.healthConsent ? <Text variant="small" style={{ color: c.danger }}>{fields.healthConsent}</Text> : null}
          </>
        )}

        <Row style={{ marginTop: space(4) }}>
          {step > 0 && <Button title="Back" variant="secondary" onPress={() => setStep(step - 1)} style={{ flex: 1 }} />}
          {step < STEPS.length - 1
            ? <Button title="Continue" onPress={() => setStep(step + 1)} disabled={!stepValid} style={{ flex: 2 }} />
            : <Button title={editing ? "Save profile" : "Build my plan"} onPress={submit} loading={busy} disabled={!stepValid} style={{ flex: 2 }} />}
        </Row>
      </Screen>
    </KeyboardAvoidingView>
  );
}
