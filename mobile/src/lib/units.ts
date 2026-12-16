export type UnitSystem = "metric" | "imperial";

export const KG_PER_LB = 0.45359237;

export const fromKg = (kg: number, u: UnitSystem) => (u === "imperial" ? kg / KG_PER_LB : kg);
export const toKg = (v: number, u: UnitSystem) => (u === "imperial" ? v * KG_PER_LB : v);
export const weightUnit = (u: UnitSystem) => (u === "imperial" ? "lb" : "kg");
export const heightUnit = (u: UnitSystem) => (u === "imperial" ? "in" : "cm");

/** One decimal at most, no trailing ".0". */
export const round1 = (n: number) => Math.round(n * 10) / 10;

export function formatWeight(kg: number, u: UnitSystem) {
  return `${round1(fromKg(kg, u))} ${weightUnit(u)}`;
}

export function formatNumber(n: number) {
  return Math.round(n).toLocaleString("en");
}

export function formatClock(totalSec: number) {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (x: number) => String(x).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
}

export function formatMinutes(sec: number) {
  return `${Math.max(1, Math.round(sec / 60))} min`;
}
