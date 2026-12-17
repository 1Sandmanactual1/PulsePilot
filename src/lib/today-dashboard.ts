import { defaultPreferences, mockProfile } from "@/data/mock-data";
import { dateWorkoutKey, readDatedJournal, validWorkoutDate, type DatedExercise } from "@/lib/account-training-days";
import { formatTimedDuration } from "@/lib/fit-timed-sets";
import { localDay } from "@/lib/guest-workout";
import { ownerAppStateKey } from "@/lib/owner-app-state-key";
import { appStorage } from "@/lib/storage";
import { getAccountClient } from "@/lib/supabase";
import { decodeWeeklyMealPlan, savedWeeklyMeal, weeklyMealPlanStorageKey } from "@/lib/weekly-meal-plan";
import type { FitnessGoal } from "@/types/domain";

const goals = ["strength", "hypertrophy", "endurance", "fatloss", "flexibility", "general-health"] as const;
const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const normalize = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();
const isGoal = (value: unknown): value is FitnessGoal =>
  typeof value === "string" && goals.some(goal => goal === value);
const obj = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
function parse(raw: string | null): unknown {
  if (raw === null) return null;
  if (raw.length > 2_000_000) throw new Error("Dashboard record too large.");
  return JSON.parse(raw);
}
function finite(value: unknown, min = 0, max = 100_000) {
  const n = typeof value === "number" ? value
    : typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value) ? Number(value)
    : NaN;
  return Number.isFinite(n) && n >= min && n <= max ? n : undefined;
}
export function dashboardWeekStart(day: string) {
  if (!validWorkoutDate(day)) throw new Error("Invalid dashboard date.");
  const date = new Date(day + "T12:00:00");
  date.setDate(date.getDate() - 6);
  return localDay(date);
}
export function dashboardDayLabel(day: string) {
  return new Date(day + "T12:00:00").toLocaleDateString(undefined, {
    weekday: "long", month: "short", day: "numeric"
  });
}
const unique = (names: readonly string[]) =>
  names.filter((name, i) => names.findIndex(other => normalize(other) === normalize(name)) === i);

export function scheduledDetail(exercise: DatedExercise) {
  // Match Training’s precedence. Never consult summary fields, fallback measurements, or completed logs.
  const plans = exercise.timedMode ? [] : exercise.routineSets ?? exercise.copiedSets ?? [];
  const intervals = exercise.timedMode ? exercise.copiedTimed ?? [] : [];
  const total = plans.length || intervals.length;
  if (!total) return undefined;
  const reps = plans.flatMap(set =>
    !("durationSeconds" in set && typeof set.durationSeconds === "number") &&
    typeof set.reps === "number" && set.reps > 0 ? [set.reps] : []);
  const durations = plans.flatMap(set =>
    "durationSeconds" in set && typeof set.durationSeconds === "number" && !!formatTimedDuration(set.durationSeconds) ? [set.durationSeconds] : [])
    .concat(intervals.flatMap(set => set.seconds > 0 ? [set.seconds] : []));
  const describe = (items: readonly number[], named: string, formatter: (n: number) => string) => {
    if (!items.length) return "";
    const lo = Math.min(...items), hi = Math.max(...items);
    const shown = lo === hi ? formatter(lo) : formatter(lo) + "–" + formatter(hi);
    return shown + (lo === hi ? named : named + " range") +
      (items.length < total ? " (" + items.length + " of " + total + " specified)" : "");
  };
  const unit = intervals.length || (durations.length === total && !reps.length) ? "interval" : "set";
  return [total + " scheduled " + unit + (total === 1 ? "" : "s"),
    describe(reps, " planned reps", String),
    describe(durations, " planned time", formatTimedDuration)
  ].filter(Boolean).join(" · ");
}

type Vital = {
  date: string;
  heart?: number;
  sleep?: number;
  battery?: number;
  stress?: string;
  oxygen?: number;
  calories?: number;
  steps?: number;
};
type FetchState<T> = { ok: true; value: T } | { ok: false };
function readResult<T>(result: PromiseSettledResult<T>): FetchState<T> {
  return result.status === "fulfilled" ? { ok: true, value: result.value } : { ok: false };
}
function value<T>(result: FetchState<T>) {
  return result.ok ? result.value : undefined;
}
type QueryResult = { data: unknown; error: unknown };
async function oneForOwner(query: PromiseLike<QueryResult>, key: string, owner: string) {
  const { data, error } = await query;
  if (error) throw new Error("Dashboard source unavailable.");
  if (data === null) return null;
  if (!obj(data) || data[key] !== owner) throw new Error("Dashboard owner mismatch.");
  return data;
}
export type TodaySnapshot = Awaited<ReturnType<typeof loadTodayDashboard>>;
export async function loadTodayDashboard(owner: string, day: string) {
  if (!validWorkoutDate(day)) throw new Error("Invalid dashboard date.");
  const client = getAccountClient();
  if (!client) throw new Error("Dashboard account unavailable.");
  const weekday = weekdays[new Date(day + "T12:00:00").getDay()];
  const key = (suffix: string) => ownerAppStateKey(owner, 'pulsepilot.' + suffix);
  const stored = async (name: string) => parse(await appStorage.getItem(key(name)));

  const localWorkout = async () => {
    const journal = readDatedJournal(await appStorage.getItem(dateWorkoutKey(owner)));
    return (journal[day] ?? []).map(item => ({ name: item.exerciseName, detail: scheduledDetail(item) }));
  };
  const localRest = async () => {
    const plan = await stored("weekly-plan");
    if (plan === null) return false;
    if (!Array.isArray(plan)) throw new Error("Invalid weekly plan.");
    // There is no exact-day rest flag in Training. A saved weekday row must explicitly say rest.
    const rows = plan.filter(entry => obj(entry) && entry.dayLabel === weekday);
    return rows.length === 1 && typeof rows[0].focus === "string" &&
      /^(?:rest|rest day)$/i.test(rows[0].focus.trim()) &&
      Array.isArray(rows[0].exercises) && rows[0].exercises.length === 0;
  };
  const localMeals = async () => {
    const plan = decodeWeeklyMealPlan(await appStorage.getItem(weeklyMealPlanStorageKey(owner)));
    const row = plan?.find(item => item.dayLabel === weekday);
    if (!row) return [];
    return unique(row.meals.filter(savedWeeklyMeal));
  };
  const goal = async () => {
    const account = await oneForOwner(client.from("user_profiles").select("id,goal").eq("id", owner).maybeSingle(), "id", owner);
    if (!isGoal(account?.goal)) return undefined;
    // Starter accounts are inserted with this goal. Require a local saved profile to confirm it.
    if (account.goal === mockProfile.goal) {
      const profile = await stored("profile");
      if (!obj(profile) || profile.goal !== account.goal) return undefined;
    }
    return account.goal;
  };
  const water = async () => {
    const row = await oneForOwner(client.from("nutrition_daily_snapshots").select("user_id,snapshot_date,water_oz")
      .eq("user_id", owner).eq("snapshot_date", day).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    "user_id", owner);
    return row?.snapshot_date === day ? finite(row.water_oz, 0, 2000) : undefined;
  };
  const waterTarget = async () => {
    const prefs = await oneForOwner(client.from("user_preferences").select("user_id,hydration_target_oz")
      .eq("user_id", owner).maybeSingle(), "user_id", owner);
    const target = finite(prefs?.hydration_target_oz, 1, 2000);
    if (target === defaultPreferences.hydration.targetOz) {
      // A missing preference row is seeded with this value by the existing app.
      const local = await stored("preferences");
      if (!obj(local) || !obj(local.hydration) || finite(local.hydration.targetOz, 1, 2000) !== target) return undefined;
    }
    return target;
  };
  const vitals = async () => {
    // Read fields directly. The app-wide normalizer substitutes demo values into missing fields.
    const { data, error } = await client.from("garmin_daily_metrics")
      .select("user_id,metric_date,resting_heart_rate,sleep_hours,body_battery,stress_level,pulse_ox,calories_burned,steps")
      .eq("user_id", owner).lte("metric_date", day).order("metric_date", { ascending: false })
      .order("created_at", { ascending: false }).limit(64);
    if (error || !Array.isArray(data)) throw new Error("Device data unavailable.");
    const seen = new Set<string>();
    const results: Vital[] = [];
    for (const row of data) {
      if (!obj(row) || row.user_id !== owner || !validWorkoutDate(row.metric_date) || row.metric_date > day || seen.has(row.metric_date)) continue;
      seen.add(row.metric_date);
      const values: Vital = {
        date: row.metric_date,
        heart: finite(row.resting_heart_rate, 1, 500),
        sleep: finite(row.sleep_hours, 0, 24),
        battery: finite(row.body_battery, 0, 100),
        stress: typeof row.stress_level === "string" && /^(low|moderate|high)$/i.test(row.stress_level) ? row.stress_level : undefined,
        oxygen: finite(row.pulse_ox, 1, 100),
        calories: finite(row.calories_burned),
        steps: finite(row.steps)
      };
      if (Object.entries(values).some(([key, reading]) => key !== "date" && reading !== undefined)) results.push(values);
    }
    return results;
  };
  const current = localDay();
  const result = await Promise.allSettled([localWorkout(), localRest(), localMeals(), goal(),
    day <= current ? water() : Promise.resolve(undefined),
    day === current ? waterTarget() : Promise.resolve(undefined),
    day <= current ? vitals() : Promise.resolve([])]);
  const workout = readResult(result[0]), rest = readResult(result[1]), meals = readResult(result[2]);
  const profileGoal = readResult(result[3]), loggedWater = readResult(result[4]),
    target = readResult(result[5]), device = readResult(result[6]);
  const recorded = value(device) ?? [];
  const weekly = recorded.filter(row => row.date >= dashboardWeekStart(day));
  const average = (metric: "heart" | "sleep" | "steps") => {
    const values = weekly.flatMap(row => row[metric] !== undefined ? [row[metric]!] : []);
    return values.length ? { average: values.reduce((a, b) => a + b, 0) / values.length, days: values.length } : undefined;
  };
  return {
    day, owner, workout: value(workout), plannedRest: value(rest), meals: value(meals), goal: value(profileGoal),
    goalUnavailable: !profileGoal.ok,
    water: value(loggedWater), waterUnavailable: !loggedWater.ok,
    waterTarget: value(target), targetUnavailable: !target.ok,
    latest: recorded[0], deviceUnavailable: !device.ok,
    daily: weekly.find(row => row.date === day), weeklyHeart: average("heart"),
    weeklySleep: average("sleep"), weeklySteps: average("steps")
  };
}
