export type UnitSystem = "metric" | "imperial";

export const KG_PER_LB = 0.45359237;
export const CM_PER_IN = 2.54;

export const toKg = (v: number, u: UnitSystem) => (u === "imperial" ? v * KG_PER_LB : v);
export const toCm = (v: number, u: UnitSystem) => (u === "imperial" ? v * CM_PER_IN : v);
export const fromKg = (kg: number, u: UnitSystem) => (u === "imperial" ? kg / KG_PER_LB : kg);
export const fromCm = (cm: number, u: UnitSystem) => (u === "imperial" ? cm / CM_PER_IN : cm);

export const weightUnit = (u: UnitSystem) => (u === "imperial" ? "lb" : "kg");

export function formatWeight(kg: number, u: UnitSystem, digits = 1) {
  const v = fromKg(kg, u);
  return `${Number.isInteger(v) ? v : v.toFixed(digits)} ${weightUnit(u)}`;
}

export function formatDuration(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  return h ? `${h}h ${m}m` : `${m}m`;
}

export function formatNumber(n: number) {
  return new Intl.NumberFormat("en", { maximumFractionDigits: 0 }).format(n);
}

const parse = (v: string) => (v.trim() === "" ? NaN : Number(v.replace(",", ".")));
const show = (n: number) => String(Math.round(n * 10) / 10);

/** What the height boxes hold. The unit the user typed in is kept as typed; the other is converted. */
export interface HeightFields { cm: string; ft: string; inch: string }

/** Feet and inches as one number of inches, or null until both boxes are filled in. */
export function totalInches(ft: string, inch: string) {
  const total = parse(ft) * 12 + parse(inch);
  return Number.isFinite(total) ? total : null;
}

/** From the cm box (as typed) or a saved height (rounded for display). */
export function heightFromCm(input: string | number = ""): HeightFields {
  const cm = typeof input === "number" ? show(input) : input;
  const value = parse(String(input));
  if (!Number.isFinite(value)) return { cm, ft: "", inch: "" };
  const total = Math.round((value / CM_PER_IN) * 10) / 10; // round before splitting, so 5 ft 12 in can't appear
  const ft = Math.floor(total / 12);
  return { cm, ft: String(ft), inch: show(total - ft * 12) };
}

export function heightFromFeet(ft: string, inch: string): HeightFields {
  const total = totalInches(ft, inch);
  return { cm: total === null ? "" : show(total * CM_PER_IN), ft, inch };
}

/** A saved weight, rounded for display in either unit. */
export const weightFromKg = (kg?: number) => (kg === undefined ? { kg: "", lb: "" } : { kg: show(kg), lb: show(kg / KG_PER_LB) });

/** What the weight box holds in each unit, given what was typed in one of them. */
export function weightFields(typed: string, unit: UnitSystem) {
  const value = parse(typed);
  const other = Number.isFinite(value) ? show(unit === "imperial" ? value * KG_PER_LB : value / KG_PER_LB) : "";
  return unit === "imperial" ? { kg: other, lb: typed } : { kg: typed, lb: other };
}
