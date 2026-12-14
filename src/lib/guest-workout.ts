export const GUEST_WORKOUT_KEY = "pulsepilot.guest-workouts.v1";

export type GuestSet = {
  id: string;
  exerciseId: string;
  date: string;
  weight: number;
  unit: "lb" | "kg";
  reps: number;
  completed?: boolean;
  exerciseName?: string;
  notes?: string;
};

export function localDay(date = new Date()) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function stepGuestDay(day: string, amount: -1 | 1) {
  // This is calendar arithmetic on a date-only key, not elapsed hours locally.
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

export function labelGuestDay(day: string) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC"
  }).format(new Date(`${day}T12:00:00Z`));
}

export function guestRowsForDay(rows: GuestSet[], day: string) {
  return rows.filter((row) => row.date === day);
}

export function guestSetValues(weightText: string, repsText: string) {
  const weight = /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(weightText.trim()) ? Number(weightText) : NaN;
  const reps = /^\d+$/.test(repsText.trim()) ? Number(repsText) : NaN;
  if (!Number.isFinite(weight) || weight > 100_000 || !Number.isInteger(reps) || reps < 1 || reps > 100_000) {
    return null;
  }
  return { weight, reps };
}

export function readGuestLedger(raw: string | null): {rows:GuestSet[]} {
  if (raw === null) return {rows:[]};
  const stored = JSON.parse(raw);
  const decoded: unknown = Array.isArray(stored) ? stored : stored?.rows;
  if (!Array.isArray(decoded) || !decoded.every((row) =>
    row !== null && typeof row === "object" && typeof row.id === "string" &&
    typeof row.exerciseId === "string" && /^\d{4}-\d{2}-\d{2}$/.test(row.date) &&
    (row.unit === "lb" || row.unit === "kg") && typeof row.weight === "number" &&
    Number.isFinite(row.weight) && row.weight >= 0 && row.weight <= 100_000 &&
    (row.completed === undefined || typeof row.completed === "boolean") &&
    (row.exerciseName === undefined || typeof row.exerciseName === "string") &&
    (row.notes === undefined || typeof row.notes === "string") &&
    Number.isInteger(row.reps) && row.reps >= 1 && row.reps <= 100_000
  ) || new Set(decoded.map((row) => row.id)).size !== decoded.length) {
    throw new Error("Invalid guest workout ledger");
  }
  return { rows:decoded as GuestSet[] };
}

export function readGuestSets(raw: string | null): GuestSet[] {
  return readGuestLedger(raw).rows;
}

export function stepGuestDraft(input: string, field: "weight" | "reps", step: -1 | 1): string | null {
  const raw = input.trim();
  if (raw === "") return step > 0 ? "1" : null;
  const valid = field === "weight" ? /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(raw) : /^\d+$/.test(raw);
  const current = Number(raw);
  const min = field === "weight" ? 0 : 1;
  if (!valid || !Number.isFinite(current) || current < min || current > 100_000) return null;
  const adjusted = current + step;
  if (adjusted < min || adjusted > 100_000) return null;
  const precision = field === "weight" ? raw.split(".")[1]?.length ?? 0 : 0;
  // Never silently round a draft with more precision than this input is designed for.
  if (precision > 16) return null;
  return adjusted.toFixed(precision);
}
