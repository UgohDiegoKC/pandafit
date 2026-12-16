/** Pure state helpers for the workout logger (kept out of the screen so they can be unit-tested). */

export interface LogSet { setNumber: number; weightKg: number; reps: number; completed: boolean }
export interface LogExercise { slug: string; name: string; timed: boolean; restSec: number | null; sets: LogSet[] }

export function updateSet<E extends LogExercise>(exs: E[], ei: number, si: number, patch: Partial<LogSet>): E[] {
  return exs.map((e, i) => (i !== ei ? e : { ...e, sets: e.sets.map((s, j) => (j === si ? { ...s, ...patch } : s)) }));
}

export function addSet<E extends LogExercise>(exs: E[], ei: number): E[] {
  return exs.map((e, i) => {
    if (i !== ei || e.sets.length >= 20) return e;
    const prev = e.sets[e.sets.length - 1];
    return { ...e, sets: [...e.sets, { setNumber: e.sets.length + 1, weightKg: prev?.weightKg ?? 0, reps: prev?.reps ?? 8, completed: false }] };
  });
}

export function removeSet<E extends LogExercise>(exs: E[], ei: number): E[] {
  return exs.map((e, i) => (i !== ei || e.sets.length <= 1 ? e : { ...e, sets: e.sets.slice(0, -1) }));
}

/** When a set is ticked, the next untouched sets of that exercise inherit its weight and reps. */
export function completeSet<E extends LogExercise>(exs: E[], ei: number, si: number): E[] {
  const done = exs[ei].sets[si];
  return exs.map((e, i) => {
    if (i !== ei) return e;
    return {
      ...e,
      sets: e.sets.map((s, j) => {
        if (j === si) return { ...s, completed: !s.completed };
        if (j > si && !s.completed && !done.completed) return { ...s, weightKg: done.weightKg, reps: done.reps };
        return s;
      }),
    };
  });
}

/** The payload for PUT /api/v1/sessions/:id. */
export function toPayload(exs: LogExercise[], complete: boolean, durationSec: number) {
  return {
    complete,
    durationSec: Math.min(Math.max(0, Math.round(durationSec)), 6 * 3600),
    sets: exs.flatMap((e) => e.sets.map((s, i) => ({ exerciseSlug: e.slug, setNumber: i + 1, weightKg: Math.max(0, s.weightKg), reps: Math.max(0, Math.round(s.reps)), completed: s.completed }))),
  };
}

export function progress(exs: LogExercise[]) {
  const all = exs.flatMap((e) => e.sets);
  return { done: all.filter((s) => s.completed).length, total: all.length };
}
