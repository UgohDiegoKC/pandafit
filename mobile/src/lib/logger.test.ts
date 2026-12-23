import { test } from "node:test";
import assert from "node:assert/strict";
import { addSet, completeSet, progress, removeSet, toPayload, updateSet, type LogExercise } from "./logger.ts";
import { nextPlanDay } from "./schedule.ts";
import { formatClock, fromKg, heightFromCm, heightFromFeet, toKg, totalInches } from "./units.ts";

const ex = (): LogExercise[] => [
  { slug: "squat", name: "Squat", timed: false, restSec: 120, sets: [1, 2, 3].map((n) => ({ setNumber: n, weightKg: 60, reps: 5, completed: false })) },
  { slug: "plank", name: "Plank", timed: true, restSec: 60, sets: [{ setNumber: 1, weightKg: 0, reps: 30, completed: false }] },
];

test("completing a set carries its numbers to the untouched sets after it", () => {
  let s = updateSet(ex(), 0, 0, { weightKg: 70, reps: 6 });
  s = completeSet(s, 0, 0);
  assert.equal(s[0].sets[0].completed, true);
  assert.deepEqual(s[0].sets.slice(1).map((x) => [x.weightKg, x.reps]), [[70, 6], [70, 6]]);
  assert.equal(s[1].sets[0].reps, 30, "other exercises untouched");
});

test("unticking a set doesn't overwrite the following sets", () => {
  let s = completeSet(ex(), 0, 0);
  s = updateSet(s, 0, 1, { weightKg: 80 });
  s = completeSet(s, 0, 0);
  assert.equal(s[0].sets[0].completed, false);
  assert.equal(s[0].sets[1].weightKg, 80);
});

test("add and remove sets keep at least one and at most 20", () => {
  let s = ex();
  s = removeSet(s, 1);
  assert.equal(s[1].sets.length, 1);
  for (let i = 0; i < 30; i++) s = addSet(s, 0);
  assert.equal(s[0].sets.length, 20);
});

test("payload renumbers sets and clamps values", () => {
  const s = updateSet(ex(), 0, 2, { reps: 4.6, weightKg: -5 });
  const p = toPayload(s, true, 99999);
  assert.equal(p.durationSec, 6 * 3600);
  assert.deepEqual(p.sets.map((x) => x.setNumber), [1, 2, 3, 1]);
  assert.equal(p.sets[2].reps, 5);
  assert.equal(p.sets[2].weightKg, 0);
  assert.deepEqual(progress(completeSet(s, 0, 0)), { done: 1, total: 4 });
});

test("today's workout first, then the next day once it's done", () => {
  const days = [{ weekday: 1, t: "Mon" }, { weekday: 3, t: "Wed" }, { weekday: 5, t: "Fri" }];
  const wed = new Date("2026-12-16T10:00:00"); // a Wednesday
  assert.deepEqual(nextPlanDay(days, wed, false), { day: days[1], isToday: true });
  assert.deepEqual(nextPlanDay(days, wed, true), { day: days[2], isToday: false });
  const sat = new Date("2026-12-19T10:00:00");
  assert.equal(nextPlanDay(days, sat, false)?.day.t, "Mon");
  assert.equal(nextPlanDay([], wed, false), null);
});

test("unit conversions round-trip", () => {
  assert.ok(Math.abs(toKg(fromKg(100, "imperial"), "imperial") - 100) < 1e-9);
  assert.equal(formatClock(65), "01:05");
  assert.equal(formatClock(3725), "1:02:05");
});

test("height splits into feet and inches and combines back", () => {
  assert.deepEqual(heightFromCm(180.34), { cm: "180.3", ft: "5", inch: "11" });
  assert.equal(totalInches("5", "10,5"), 70.5, "decimal comma keyboards");
  assert.equal(heightFromFeet("5", "").cm, "", "half-filled height is missing");
});
