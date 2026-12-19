import type { FoodEntry, Nutrient } from "./guest-food";
import type { NutritionFoodEntry } from "../types/domain";

export const reportMetrics = [
  { key: "calories", label: "Calories", unit: "kcal" },
  { key: "protein", label: "Protein", unit: "g" },
  { key: "carbohydrates", label: "Carbs", unit: "g" },
  { key: "fat", label: "Fat", unit: "g" }
] as const;

export const FIRST_REPORT_DAY = "1900-01-01";
export const REPORT_PERIODS = [{days:1,label:"Day"},{days:7,label:"7 days"},{days:30,label:"30 days"},{days:90,label:"90 days"}] as const;
export type NutritionReportDays = typeof REPORT_PERIODS[number]["days"];
type DatedAmounts = { date: string; amount: number | null; meals: number; missing: number };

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
export function buildNutritionReport(rows: readonly LogRow[], ending: string, length: NutritionReportDays, metric: Nutrient) {
  if (!isReportDay(ending) || ending < FIRST_REPORT_DAY || !REPORT_PERIODS.some(p => p.days === length)) {
    throw new Error("Invalid nutrition report period");
  }
  const days = Array.from({ length }, (_, i) => moveReportDay(ending, i + 1 - length))
    .filter(date => date >= FIRST_REPORT_DAY)
    .map<DatedAmounts>(date => ({ date, amount: null, meals: 0, missing: 0 }));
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
  const daysWithAmounts = days.filter(day => day.amount !== null).length;
  const daysWithEntries = days.filter(day => day.meals > 0).length;
  return { days, ranked, total, undated, missing, importedTotals, daysWithAmounts, daysWithEntries, hasEntries: daysWithEntries > 0 };
}

/** Keep week-size groups aligned with the end of the selected period, not the current week. */
export function reportChartPeriods(days: readonly DatedAmounts[], groupSize: 1 | 7) {
  const periods: Array<{ start: string; end: string; length: number; amount: number | null; withAmounts: number; withEntries: number }> = [];
  for (let offset = 0; offset < days.length;) {
    const count = offset === 0 ? days.length % groupSize || groupSize : groupSize;
    const group = days.slice(offset, offset + count);
    const amount = group.reduce<number | null>((sum, day) => day.amount === null ? sum : (sum ?? 0) + day.amount, null);
    periods.push({
      start: group[0].date, end: group[group.length - 1].date, length: group.length, amount,
      withAmounts: group.filter(day => day.amount !== null).length,
      withEntries: group.filter(day => day.meals > 0).length
    });
    offset += count;
  }
  return periods;
}
