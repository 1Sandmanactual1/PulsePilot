import type { NutritionFoodEntry } from "../types/domain";
import { isReportDay } from "./nutrition-report";

export const diaryMeals = [
  { value: "breakfast", label: "Breakfast" },
  { value: "lunch", label: "Lunch" },
  { value: "dinner", label: "Dinner" },
  { value: "snack", label: "Snack" }
] as const;
export type DiaryMeal = NutritionFoodEntry["meal"];
export type DiaryDestination = { recordedOn: string; meal?: DiaryMeal };
export const firstDiaryDay = "1900-01-01";

export function mealLabel(meal?: DiaryMeal) {
  return diaryMeals.find((option) => option.value === meal)?.label ?? "No meal selected";
}

export function isDiaryDay(value: unknown, today: string): value is string {
  return isReportDay(value) && value >= firstDiaryDay && value <= today;
}

export function isDiaryMeal(value: unknown): value is DiaryMeal {
  return diaryMeals.some((option) => option.value === value);
}

export function accountFoodsForDay<T extends { recordedOn?: string }>(rows: readonly T[], day: string) {
  return rows.filter((entry) => entry.recordedOn === day);
}
