import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getWorkoutDetail } from "@/lib/services/workouts";
import { Logger, type LoggerExercise } from "./logger";

export const metadata = { title: "Workout" };

export default async function WorkoutPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const user = await requireUser();
  const { sessionId } = await params;
  const detail = await getWorkoutDetail(user.id, sessionId);
  if (!detail) notFound();
  if (detail.session.completedAt) redirect(`/app/workout/${detail.session.id}/summary`);
  if (!detail.session.inActivePlan) notFound();

  const exercises: LoggerExercise[] = detail.exercises.map((e) => ({
    slug: e.slug, name: e.name, timed: e.timed, targetSets: e.targetSets,
    repsMin: e.repsMin ?? 0, repsMax: e.repsMax ?? 0, restSec: e.restSec ?? 0, guidance: e.guidance ?? "",
    last: e.last, monthBest: e.monthBest, prWeightKg: e.prWeightKg,
    sets: e.sets.map((s) => ({ weightKg: s.weightKg, reps: s.reps, completed: s.completed })),
  }));

  return <Logger sessionId={detail.session.id} title={detail.session.title} startedAt={detail.session.startedAt.getTime()} unit={user.unitSystem} exercises={exercises} />;
}
