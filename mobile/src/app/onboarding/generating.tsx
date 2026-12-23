import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { ApiError } from "@/api/client";
import { Api } from "@/api/endpoints";
import { useAuth } from "@/auth/AuthProvider";
import { Button, Row, Screen, Text } from "@/components/ui";
import { radius, space, useColors } from "@/components/theme";

const STAGES = [
  "Reading your goal and experience",
  "Matching exercises to your gym days",
  "Fitting each session to your time",
  "Running safety checks",
  "Saving your plan",
];

export default function Generating() {
  const regenerate = useLocalSearchParams<{ regenerate?: string }>().regenerate === "1";
  const isPro = useAuth().user?.isPro ?? false;
  const c = useColors();
  const [stage, setStage] = useState(0);
  const [status, setStatus] = useState<"running" | "done" | "error" | "limit">("running");
  const [fallbackReason, setFallbackReason] = useState<string | undefined>();
  const [limitMessage, setLimitMessage] = useState("");
  const started = useRef(false);

  const run = useCallback(async () => {
    setStatus("running");
    setStage(0);
    const timer = setInterval(() => setStage((s) => Math.min(s + 1, STAGES.length - 2)), 1800);
    try {
      const r = await Api.generatePlan(regenerate);
      setFallbackReason(r.fallbackReason);
      setStage(STAGES.length - 1);
      setStatus("done");
    } catch (e) {
      if (e instanceof ApiError && e.code === "ai_limit_reached") {
        setLimitMessage(e.message);
        setStatus("limit");
      } else setStatus("error");
    } finally {
      clearInterval(timer);
    }
  }, [regenerate]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void run();
  }, [run]);

  return (
    <Screen scroll={false} edges={["top", "bottom"]}>
      <View style={{ flex: 1, justifyContent: "center", gap: space(5) }} accessibilityLiveRegion="polite">
        <View style={{ width: 56, height: 56, borderRadius: radius.md, backgroundColor: c.accent, alignItems: "center", justifyContent: "center" }}>
          <Ionicons name="sparkles" size={26} color={c.onAccent} />
        </View>
        <Text variant="title">{status === "limit" ? "No AI plans left this month" : status === "error" ? "We hit a snag" : status === "done" ? "Your plan is ready" : regenerate ? "Rebuilding your plan" : "Building your plan"}</Text>
        <Text variant="muted">
          {status === "limit"
            ? limitMessage
            : status === "error"
              ? "We couldn't reach the plan builder. Your answers are saved, so you can try again."
              : fallbackReason === "limit_reached"
                ? "You've used this month's AI plans, so we used our template planner. It follows the same safety rules."
                : fallbackReason
                  ? "We used our template planner this time. It follows the same safety rules, and it didn't use up one of your AI plans."
                  : !isPro
                    ? "We're matching a proven template to your goal, schedule and experience."
                    : "Your AI coach is using your answers to design a week that fits your goal, schedule and experience."}
        </Text>
        {status !== "limit" && <View style={{ gap: space(3) }}>
          {STAGES.map((s, i) => {
            const done = status === "done" || i < stage;
            const active = status === "running" && i === stage;
            return (
              <Row key={s}>
                <Ionicons name={done ? "checkmark-circle" : active ? "ellipse" : "ellipse-outline"} size={20} color={done || active ? c.accent : c.muted} />
                <Text style={{ color: done || active ? c.text : c.muted }}>{s}</Text>
              </Row>
            );
          })}
        </View>}
      </View>
      {status === "error" && <Button title="Try again" onPress={run} />}
      {(status === "done" || status === "limit") && <Button title={status === "limit" ? "Back to my plan" : "See my plan"} onPress={() => router.replace("/plan")} />}
    </Screen>
  );
}
