import { mockDailyMealPlan } from "@/data/mock-data";
import { validWorkoutDate } from "@/lib/account-training-days";
import { buildDailyMealPlan } from "@/lib/coaching";
import { localDay } from "@/lib/guest-workout";
import { ownerAppStateKey } from "@/lib/owner-app-state-key";
import { appStorage } from "@/lib/storage";
import type { NutritionDayPlan } from "@/types/domain";

const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const goals = ["strength", "hypertrophy", "endurance", "fatloss", "flexibility", "general-health"] as const;
const normalize = (text: string) => text.trim().replace(/\s+/g, " ").toLowerCase();
const templates = new Set(
  [...mockDailyMealPlan, ...goals.flatMap(buildDailyMealPlan)].flatMap(row => row.meals.map(normalize))
);
export const savedWeeklyMeal = (name: string) => !templates.has(normalize(name));
export const weeklyMealPlanStorageKey = (owner: string) => ownerAppStateKey(owner, "pulsepilot.daily-meal-plan");
export const weeklyMealDayLabel = (day: string) => weekdays[new Date(day + "T12:00:00").getDay()];

export function decodeWeeklyMealPlan(raw: string | null): NutritionDayPlan[] | null {
  if (raw === null) return null;
  if (raw.length > 2_000_000) throw new Error("Saved meal plan is too large to edit.");
  const value: unknown = JSON.parse(raw);
  if (!Array.isArray(value) || value.length > 7 || value.some(row =>
    !row || typeof row !== "object" || Array.isArray(row) ||
    !weekdays.includes(row.dayLabel) || typeof row.focus !== "string" ||
    !Array.isArray(row.meals) || row.meals.length > 100 ||
    row.meals.some((meal: unknown) => typeof meal !== "string" || !meal.trim() || meal.length > 500)) ||
    new Set(value.map(row => row.dayLabel)).size !== value.length) {
    throw new Error("This meal plan could not be verified. Nothing was changed.");
  }
  // Do not strip or rewrite any legacy fields or untouched weekdays.
  return value as NutritionDayPlan[];
}

export type WeeklyMealSnapshot = {
  owner: string;
  day: string;
  weekday: string;
  raw: string;
  entries: { index: number; text: string }[];
};
export type WeeklyMealOperation = { kind: "add"; text: string } | { kind: "remove"; index: number; text: string };
export type WeeklyMealEdit = { snapshot: WeeklyMealSnapshot; operation: WeeklyMealOperation };

export async function loadWeeklyMealSnapshot(owner: string, day: string): Promise<WeeklyMealSnapshot> {
  if (!validWorkoutDate(day) || localDay() !== day) throw new Error("The day changed. Reopen the meal planner.");
  const weekday = weeklyMealDayLabel(day);
  const raw = await appStorage.getItem(weeklyMealPlanStorageKey(owner));
  const row = decodeWeeklyMealPlan(raw)?.find(item => item.dayLabel === weekday);
  // A saved empty row can be intentionally edited again after the final manual entry was removed.
  // If it consists solely of known generated strings, ambiguity remains and the editor stays closed.
  const entries = row?.meals.flatMap((text, index) => savedWeeklyMeal(text) ? [{ text, index }] : []);
  if (raw === null || !row || !entries || (row.meals.length > 0 && !entries.length)) {
    throw new Error("There’s no confirmed saved plan for this weekday to edit.");
  }
  return { owner, day, weekday, raw, entries };
}

export function previewWeeklyMeal({ snapshot, operation }: WeeklyMealEdit): NutritionDayPlan[] {
  const plan = decodeWeeklyMealPlan(snapshot.raw);
  const row = plan?.find(item => item.dayLabel === snapshot.weekday);
  if (!plan || !row || weeklyMealDayLabel(snapshot.day) !== snapshot.weekday) throw new Error("The saved weekday changed. Reopen it first.");
  if (row.meals.length && !row.meals.some(savedWeeklyMeal)) throw new Error("This weekday’s existing items are unverified template meals.");
  const { text } = operation;
  if (operation.kind === "add") {
    if (!text.trim() || text.length > 240 || /[\r\n\p{Cc}]/u.test(text) || !savedWeeklyMeal(text)) {
      throw new Error("Enter one meal name that isn’t a built-in template.");
    }
    if (row.meals.length >= 100 || row.meals.some(meal => normalize(meal) === normalize(text))) {
      throw new Error("That meal is already planned, or this day is full.");
    }
  } else if (!Number.isInteger(operation.index) || row.meals[operation.index] !== text || !savedWeeklyMeal(text)) {
    throw new Error("That exact saved meal couldn’t be verified.");
  }
  const meals = operation.kind === "add" ? [...row.meals, text.trim()] : row.meals.filter((_, index) => index !== operation.index);
  return plan.map(item => item === row ? { ...item, meals } : item);
}

export async function writeWeeklyMealPlan(edit: WeeklyMealEdit, fence: {
  isCurrent: () => boolean;
  verifyOwner: () => Promise<boolean>;
}) {
  const { snapshot } = edit;
  const key = weeklyMealPlanStorageKey(snapshot.owner);
  const isCurrent = () => fence.isCurrent() && localDay() === snapshot.day;
  if (typeof window === "undefined" || typeof navigator === "undefined" || !navigator.locks) {
    throw new Error("This browser can’t safely edit the weekly meal plan.");
  }
  if (!isCurrent()) throw new Error("The account or day changed. Reopen the meal planner.");
  return navigator.locks.request(key, { ifAvailable: true }, async lock => {
    if (!lock) throw new Error("Your meal plan is being edited elsewhere. Reopen it before saving.");
    if (!isCurrent() || !(await fence.verifyOwner()) || !isCurrent()) {
      throw new Error("Couldn’t verify the same signed-in account and day.");
    }
    const next = previewWeeklyMeal(edit);
    const encoded = JSON.stringify(next);
    // localStorage operations are synchronous. Under the one app writer’s browser lock,
    // compare and commit in one uninterrupted JS step instead of yielding across a read/write pair.
    if (!isCurrent() || window.localStorage.getItem(key) !== snapshot.raw) {
      throw new Error("The stored meal plan changed. Reopen the preview before saving.");
    }
    window.localStorage.setItem(key, encoded);
    if (window.localStorage.getItem(key) !== encoded) {
      throw new Error("Couldn’t verify the save. Reopen your meal plan before retrying.");
    }
    return next;
  });
}
