import { isDiaryMeal, type DiaryMeal } from "./diary-meals";

import type { FoodPortion } from "./branded-food-label";

export const GUEST_FOOD_KEY = "pulsepilot.guest-food-diary.v1";

export const nutrientFields = [
  { key: "calories", label: "Calories", unit: "kcal" },
  { key: "protein", label: "Protein", unit: "g" },
  { key: "carbohydrates", label: "Carbohydrates", unit: "g" },
  { key: "fat", label: "Fat", unit: "g" }
] as const;
export type Nutrient = typeof nutrientFields[number]["key"];
export type FoodNumbers = Record<Nutrient, number>;
export type FoodTargets = Record<Nutrient, number | null>;
export type FoodStrings = Record<Nutrient, string>;
export type FoodEntry = FoodNumbers & { id: string; name: string; date: string; meal?: DiaryMeal; portion?: FoodPortion };
export type GuestFood = { entries: FoodEntry[]; targets: FoodTargets };

export const EMPTY_FOOD_FIELDS: FoodStrings = { calories: "", protein: "", carbohydrates: "", fat: "" };
const EMPTY_TARGETS: FoodTargets = { calories: null, protein: null, carbohydrates: null, fat: null };
const MAX_VALUE = 1_000_000;

function quantityValid(amount: unknown): amount is number {
  return typeof amount === "number" && Number.isFinite(amount) && amount >= 0 && amount <= MAX_VALUE;
}

export function parseQuantity(raw: string): number | null {
  const value = raw.trim();
  if (!/^(?:\d+(?:\.\d{1,3})?|\.\d{1,3})$/.test(value)) return null;
  const amount = Number(value);
  return quantityValid(amount) ? amount : null;
}

export function parseFoodFields(values: FoodStrings): FoodNumbers | null {
  const parsed: FoodNumbers = { calories: 0, protein: 0, carbohydrates: 0, fat: 0 };
  for (const { key } of nutrientFields) {
    const amount = parseQuantity(values[key]);
    if (amount === null) return null;
    parsed[key] = amount;
  }
  return parsed;
}

export function parseTargetFields(values: FoodStrings): FoodTargets | null {
  const parsed = { ...EMPTY_TARGETS };
  for (const { key } of nutrientFields) {
    if (values[key].trim() === "") continue;
    const amount = parseQuantity(values[key]);
    if (amount === null) return null;
    parsed[key] = amount;
  }
  return parsed;
}

function validDate(day: unknown): boolean {
  if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const date = new Date(`${day}T12:00:00Z`);
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === day;
}

export function readGuestFood(value: string | null): GuestFood {
  if (value === null) return { entries: [], targets: { ...EMPTY_TARGETS } };
  const parsed = JSON.parse(value) as Partial<GuestFood> | null;
  const entries = parsed?.entries;
  const targets = parsed?.targets;
  if (!Array.isArray(entries) || !targets ||
    !nutrientFields.every(({ key }) => targets[key] === null || quantityValid(targets[key])) ||
    !entries.every((entry) => entry && typeof entry.id === "string" && entry.id &&
      typeof entry.name === "string" && entry.name.trim().length > 0 && validDate(entry.date) &&
      (entry.meal === undefined || isDiaryMeal(entry.meal)) &&
      nutrientFields.every(({ key }) => quantityValid(entry[key]))) ||
    new Set(entries.map((entry) => entry.id)).size !== entries.length) throw new Error("Invalid guest food log");
  return parsed as GuestFood;
}

export function foodForDay(entries: readonly FoodEntry[], date: string) {
  const rows = entries.filter((entry) => entry.date === date);
  const total: FoodNumbers = { calories: 0, protein: 0, carbohydrates: 0, fat: 0 };
  for (const row of rows) for (const { key } of nutrientFields) total[key] += row[key];
  return { rows, total };
}
