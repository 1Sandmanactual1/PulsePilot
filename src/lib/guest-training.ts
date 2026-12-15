import {validTimedSet,type TimedMode,type TimedSet} from "./fit-timed-sets";
import type {FitPlanSet} from "./fit-plan-slots";
import {validRoutineSets,type RoutineSet} from "./training-routines";
import type { GuestSet } from "./guest-workout";

export const GUEST_TRAINING_KEY = "pulsepilot.guest-training-layout.v1";
export type GuestRoutine = { id: string; name: string; exercises: string[] };
export type GuestSuperset = { id: string; exerciseIds: string[] };
export type GuestCopyExercise={name:string;category:string;mode?:TimedMode;sets?:FitPlanSet[];timed?:TimedSet[]};
export type GuestTraining = {
  copied?:Record<string,Record<string,GuestCopyExercise>>;
  days: Record<string, string[]>;
  routines: GuestRoutine[];
  supersets?: Record<string, GuestSuperset[]>;
  routinePlans?: Record<string,Record<string,RoutineSet[]>>;
};
export const emptyGuestTraining: GuestTraining = { days: {}, routines: [] };

function dayCheck(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const d = new Date(`${date}T12:00:00Z`);
  return Number.isFinite(+d) && d.toISOString().slice(0, 10) === date;
}

function ids(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((id) => typeof id === "string" && id.length > 0)
    && new Set(value).size === value.length;
}

function validSupersets(value: unknown) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  return Object.entries(value).every(([day, groups]) => {
    if (!dayCheck(day) || !Array.isArray(groups)) return false;
    const groupIds = new Set<string>();
    const membership = new Set<string>();
    return groups.every((group) => {
      if (!group || typeof group.id !== "string" || !group.id || groupIds.has(group.id) ||
        !ids(group.exerciseIds) || group.exerciseIds.length < 2 ||
        group.exerciseIds.some((id: string) => membership.has(id))) return false;
      groupIds.add(group.id);
      group.exerciseIds.forEach((id: string) => membership.add(id));
      return true;
    });
  });
}

export function addGuestSuperset(config: GuestTraining, day: string, group: GuestSuperset,
  eligible: readonly string[], today: string): GuestTraining | null {
  const current = config.supersets?.[day] ?? [];
  const unavailable = new Set(current.flatMap((entry) => entry.exerciseIds));
  if (!dayCheck(day) || day > today || !group.id || current.some((entry) => entry.id === group.id) ||
    !ids(group.exerciseIds) || group.exerciseIds.length < 2 ||
    group.exerciseIds.some((e) => unavailable.has(e) || !eligible.includes(e))) return null;
  // Capture the existing day order as exercise placeholders, including older
  // exercises known only from their logged sets. Ungrouping never removes one.
  return {
    ...config,
    days: { ...config.days, [day]: [...new Set(eligible)] },
    supersets: { ...config.supersets, [day]: [...current, group] }
  };
}

export function removeGuestSuperset(config: GuestTraining, day: string, id: string): GuestTraining | null {
  const current = config.supersets?.[day] ?? [];
  if (!current.some((group) => group.id === id)) return null;
  return { ...config, supersets: { ...config.supersets, [day]: current.filter((group) => group.id !== id) } };
}

function validCopy(value:unknown,days:GuestTraining["days"]){
 if(!value||typeof value!=="object"||Array.isArray(value))return false;
 return Object.entries(value).every(([date,entries])=>dayCheck(date)&&entries&&typeof entries==="object"&&!Array.isArray(entries)&&
  Object.entries(entries).every(([id,e])=>{
    if(!days[date]?.includes(id)||!e||typeof e!=="object")return false;
    const row=e as GuestCopyExercise;
    if(typeof row.name!=="string"||!row.name.trim()||row.name.length>250||typeof row.category!=="string"||row.category.length>90)return false;
    if(row.mode!==undefined)return (row.mode==="time-only"||row.mode==="distance-time")&&Array.isArray(row.timed)&&row.timed.length<=1500&&
      row.timed.every(r=>validTimedSet(r)&&(r.meters!==undefined)===(row.mode==="distance-time"))&&new Set(row.timed.map(r=>r.id)).size===row.timed.length;
    return Array.isArray(row.sets)&&row.sets.length<=1500&&row.sets.every(r=>r&&typeof r.weight==="number"&&Number.isFinite(r.weight)&&r.weight>=0&&r.weight<=100000&&
      (r.unit==="kg"||r.unit==="lb")&&Number.isSafeInteger(r.reps)&&r.reps!>=1&&r.reps!<=100000&&
      (r.note===undefined||typeof r.note==="string"&&r.note.length<=500));
  }));
}

export function readGuestTraining(text: string | null): GuestTraining {
  if (text === null) return emptyGuestTraining;
  const data = JSON.parse(text) as Partial<GuestTraining> | null;
  if (!data || !data.days || Array.isArray(data.days) || typeof data.days !== "object" ||
    !Object.entries(data.days).every(([date, entries]) => dayCheck(date) && ids(entries)) ||
    !Array.isArray(data.routines) || !data.routines.every((r: GuestRoutine | null) => r &&
      typeof r.id === "string" && typeof r.name === "string" && r.name.trim() !== "" && ids(r.exercises)) ||
    new Set(data.routines.map((r) => r.id)).size !== data.routines.length ||
    (data.supersets !== undefined && !validSupersets(data.supersets)) ||
    (data.copied!==undefined&&!validCopy(data.copied,data.days)) ||
    (data.routinePlans!==undefined&&(!data.routinePlans||typeof data.routinePlans!=="object"||Array.isArray(data.routinePlans)||
      !Object.entries(data.routinePlans).every(([date,plans])=>dayCheck(date)&&plans&&typeof plans==="object"&&!Array.isArray(plans)&&
        Object.entries(plans).every(([id,sets])=>data.days?.[date]?.includes(id)&&validRoutineSets(sets)))))) {
    throw new Error("Invalid guest training layout");
  }
  return data as GuestTraining;
}

export function guestExerciseOrder(config: GuestTraining, date: string, rows: GuestSet[]) {
  return [...new Set([...(config.days[date] ?? []), ...rows.filter((r) => r.date === date).map((r) => r.exerciseId),
    ...(config.supersets?.[date] ?? []).flatMap((group) => group.exerciseIds)])];
}

export function addToGuestDay(config: GuestTraining, date: string, exerciseIds: string[], today: string) {
  if (!dayCheck(date) || date > today) return null;
  return { ...config, days: { ...config.days, [date]: [...new Set([...(config.days[date] ?? []), ...exerciseIds])] } };
}

export function guestExerciseHistory(rows: GuestSet[], exerciseId: string) {
  const grouped = new Map<string, GuestSet[]>();
  for (const row of rows) if (row.exerciseId === exerciseId) {
    grouped.set(row.date, [...(grouped.get(row.date) ?? []), row]);
  }
  return [...grouped.entries()].sort(([a], [b]) => b.localeCompare(a)).map(([date, sets]) => ({ date, sets }));
}

export type GuestGraphMetric = "weight" | "reps" | "set-volume";
type GuestHistoryDay = ReturnType<typeof guestExerciseHistory>[number];

export function guestGraphUnits(history: readonly GuestHistoryDay[]): GuestSet["unit"][] {
  const units = new Set<GuestSet["unit"]>();
  for (const day of history) for (const set of day.sets) {
    if (set.completed !== false) units.add(set.unit);
  }
  return [...units];
}

export function guestGraphPoints(history: readonly GuestHistoryDay[], metric: GuestGraphMetric, unit: GuestSet["unit"]) {
  const points: { date: string; value: number }[] = [];
  for (const day of history) {
    let max: number | null = null;
    for (const set of day.sets) {
      if (set.completed === false || (metric !== "reps" && set.unit !== unit)) continue;
      const value = metric === "reps" ? set.reps : metric === "weight" ? set.weight : set.weight * set.reps;
      max = max === null ? value : Math.max(max, value);
    }
    // Never put a synthetic zero on an unobserved day. A real zero stays visible.
    if (max !== null) points.push({ date: day.date, value: max });
  }
  return points.sort((a, b) => a.date.localeCompare(b.date));
}

export function guestCalendar(month: string) {
  const first = new Date(`${month}-01T12:00:00Z`);
  const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const leading: (string | null)[] = Array(first.getUTCDay()).fill(null);
  return [...leading, ...Array.from({ length: days }, (_, index) => `${month}-${String(index + 1).padStart(2, "0")}`)];
}

export function stepGuestMonth(month: string, amount: -1 | 1) {
  const next = new Date(`${month}-01T12:00:00Z`);
  next.setUTCMonth(next.getUTCMonth() + amount);
  return next.toISOString().slice(0, 7);
}
