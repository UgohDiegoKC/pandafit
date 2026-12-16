export const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const WEEKDAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const isoDate = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Picks the plan day to show on the Today screen: today's workout if it isn't done yet,
 * otherwise the next one in the week. Mirrors the web dashboard.
 */
export function nextPlanDay<T extends { weekday: number }>(days: T[], now: Date, todayDone: boolean): { day: T; isToday: boolean } | null {
  if (!days.length) return null;
  const wd = now.getDay();
  const ordered = [...days].sort((a, b) => ((a.weekday - wd + 7) % 7) - ((b.weekday - wd + 7) % 7));
  const day = ordered.find((d) => !(d.weekday === wd && todayDone)) ?? ordered[0];
  return { day, isToday: day.weekday === wd && !todayDone };
}
