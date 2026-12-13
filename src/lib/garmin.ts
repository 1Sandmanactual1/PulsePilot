import type { DailyVitals, VitalHistoryPoint } from "@/types/domain";

function numericReading(value: unknown): number | null {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

export const unavailableVitals: DailyVitals = {
  sleepHours: null, restingHeartRate: null, bodyBattery: null, stressLevel: null,
  pulseOx: null, caloriesBurned: null, steps: null
};

export function readGarminRow(row: Record<string, unknown>): VitalHistoryPoint | null {
  const date = row.metric_date;
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const stress = row.stress_level;
  const result: VitalHistoryPoint = {
    date,
    sleepHours: numericReading(row.sleep_hours),
    restingHeartRate: numericReading(row.resting_heart_rate),
    bodyBattery: numericReading(row.body_battery),
    stressLevel: stress === "low" || stress === "moderate" || stress === "high" ? stress : null,
    pulseOx: numericReading(row.pulse_ox),
    caloriesBurned: numericReading(row.calories_burned),
    steps: numericReading(row.steps),
    source: "recorded"
  };
  return (Object.keys(unavailableVitals) as Array<keyof DailyVitals>).some((key) => result[key] !== null)
    ? result
    : null;
}

function daysAgo(n: number, now: Date) {
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - n);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((v, i) => String(v).padStart(i ? 2 : 4, "0")).join("-");
}

export function isRecentGarminReading(date: string, now = new Date()) {
  return date >= daysAgo(1, now) && date <= daysAgo(0, now);
}

export function getVitalAverages(history: VitalHistoryPoint[], now = new Date()) {
  const recorded = history.filter((point) => point.source === "recorded" && point.date <= daysAgo(0, now));
  if (!recorded.length) return null;
  const recent = recorded.filter((point) => point.date >= daysAgo(6, now));
  const keys = ["restingHeartRate", "bodyBattery", "steps", "sleepHours", "pulseOx", "caloriesBurned"] as const;
  const weekly = Object.fromEntries(keys.map((key) => {
    const known = recent.map((point) => point[key]).filter((v): v is number => v !== null);
    const mean = known.length ? known.reduce((a, b) => a + b, 0) / known.length : null;
    return [key, mean === null ? null : Number(mean.toFixed(key === "sleepHours" ? 1 : 0))];
  })) as Record<typeof keys[number], number | null>;
  return { daily: recent.find((point) => point.date === daysAgo(0, now)) ?? null, weekly };
}

export function formatGarminReading(value: number | null | undefined, unit = "") {
  return value === null || value === undefined ? "No reading" : value.toLocaleString() + unit;
}
