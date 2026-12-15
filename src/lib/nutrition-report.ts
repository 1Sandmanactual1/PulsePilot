import type { FoodEntry, Nutrient } from "./guest-food";
import type { NutritionFoodEntry } from "../types/domain";

export const reportMetrics = [
  { key: "calories", label: "Calories", unit: "kcal" },
  { key: "protein", label: "Protein", unit: "g" },
  { key: "carbohydrates", label: "Carbs", unit: "g" },
  { key: "fat", label: "Fat", unit: "g" }
] as const;

type LogRow = { id: string; name: string; date?: string; meal?: string; values: Record<Nutrient, unknown> };
const validAmount = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1_000_000;

export const guestReportRows = (rows: readonly FoodEntry[]): LogRow[] => rows.map((r) => ({
  id: r.id, name: r.name, date: r.date, meal: r.meal,
  values: { calories: r.calories, protein: r.protein, carbohydrates: r.carbohydrates, fat: r.fat }
}));

export const accountReportRows = (rows: readonly NutritionFoodEntry[]): LogRow[] => rows.map((r) => ({
  id: r.id, name: r.name, date: r.recordedOn, meal: r.meal,
  values: { calories: r.calories, protein: r.proteinGrams, carbohydrates: r.carbsGrams, fat: r.fatGrams }
}));

export function isReportDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + "T12:00:00Z");
  return Number.isFinite(+d) && d.toISOString().slice(0,10) === value;
}
export function moveReportDay(value: string, days: number): string {
  if (!isReportDay(value)) throw new Error("Invalid nutrition report date");
  const d = new Date(value + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0,10);
}
export function buildNutritionReport(rows: readonly LogRow[], ending: string, length: 1 | 7, metric: Nutrient) {
  const days = Array.from({ length }, (_, i) => ({
    date: moveReportDay(ending, i + 1 - length), amount: null as number | null, meals: 0, missing: 0
  }));
  const byDate = new Map(days.map((day) => [day.date, day]));
  const foods = new Map<string, { key: string; name: string; amount: number; entries: Array<{ id: string; date: string; amount: number; meal?: string }> }>();
  let undated = 0;
  let importedTotals = 0;
  for (const row of rows) {
    if (!isReportDay(row.date)) { undated++; continue; }
    const day = byDate.get(row.date);
    if (!day) continue;
    day.meals++;
    const amount = row.values[metric];
    if (!validAmount(amount)) { day.missing++; continue; }
    day.amount = (day.amount ?? 0) + amount;
    if (row.id.startsWith("meal-total:")) { importedTotals++; continue; }
    if (amount === 0) continue;
    const name = typeof row.name === "string" ? row.name.trim().replace(/\s+/g," ") || "Unnamed entry" : "Unnamed entry";
    const key = name.toLocaleLowerCase();
    const item = foods.get(key) ?? { key, name, amount: 0, entries: [] };
    item.amount += amount;
    item.entries.push({ id: row.id, date: row.date, amount, meal: row.meal });
    foods.set(key,item);
  }
  const ranked = [...foods.values()].sort((a,b) => b.amount - a.amount || a.name.localeCompare(b.name));
  const total = days.reduce<number | null>((sum,day) => day.amount === null ? sum : (sum ?? 0) + day.amount, null);
  const missing = days.reduce((sum,day)=>sum+day.missing,0);
  return { days, ranked, total, undated, missing, importedTotals, hasEntries: days.some((day) => day.meals > 0) };
}
