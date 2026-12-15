import { isDiaryDay, mealLabel, type DiaryMeal } from "./diary-meals";
import { readCsvGrid } from "./fitnotes-guest-core.mjs";
import { GUEST_FOOD_KEY, parseFoodFields, readGuestFood, type FoodEntry, type FoodNumbers } from "./guest-food";
import { mappedLocalDate, type DateFormat } from "./mapped-strength-csv";
import { ownerAppStateKey } from "./owner-app-state-key";
import { appStorage } from "./storage";
import type { NutritionFoodEntry } from "../types/domain";

export type ImportedMealTotal = FoodNumbers & { date: string; meal: DiaryMeal };
export type MealTotalPreview = { rows: ImportedMealTotal[]; skipped: number; state: string };
export const accountFoodKey = "pulsepilot.food-log";

const canon = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
export function readMealTotalsCsv(text: string, format: DateFormat, today: string): ImportedMealTotal[] {
  if (!format) throw Error("Choose the date format used in the file.");
  const [header, ...body] = readCsvGrid(text);
  const names = header?.map(canon);
  if (!names?.length || names.length > 100 || new Set(names).size !== names.length || !body.length || body.length > 20000)
    throw Error("Choose a CSV with a single header row and up to 20,000 meal rows.");
  const required = [
    ["date"], ["meal"], ["calories", "calories (kcal)", "energy (kcal)"],
    ["protein (g)", "protein"], ["carbohydrates (g)", "carbs (g)", "carbohydrates", "carbs"], ["fat (g)", "fat"]
  ];
  const columns = required.map((aliases) => {
    const found = names.flatMap((name, i) => aliases.includes(name) ? [i] : []);
    return found.length === 1 ? found[0] : -1;
  });
  if (columns.includes(-1)) throw Error("This meal CSV needs Date, Meal, Calories (kcal), Protein (g), Carbohydrates (g), and Fat (g) columns.");
  const seen = new Set<string>();
  return body.map((row, index) => {
    if (row.length !== header.length) throw Error(`Row ${index+1} does not match the CSV header.`);
    const [rawDate, rawMeal, calories, protein, carbohydrates, fat] = columns.map((i) => row[i].trim());
    const date = mappedLocalDate(rawDate, format), label = canon(rawMeal);
    const meal: DiaryMeal | null = label === "breakfast" || label === "lunch" || label === "dinner" ? label :
      label === "snack" || label === "snacks" ? "snack" : null;
    const values = parseFoodFields({ calories, protein, carbohydrates, fat });
    if (!isDiaryDay(date, today) || !meal || !values)
      throw Error(`Row ${index+1}: use a valid past or present date, a recognized meal, and all four amounts. Nothing has been added.`);
    const key = date + ":" + meal;
    if (seen.has(key)) throw Error(`Row ${index+1}: more than one total for the same meal and date. Choose a CSV with one total per meal.`);
    seen.add(key);
    return { date, meal, ...values };
  });
}
type Slot = { date?: string; meal?: DiaryMeal };
export function selectMissingMealTotals(incoming: ImportedMealTotal[], ledger: Slot[]) {
  const existing = new Set(ledger.map((row) => row.date + ":" + (row.meal ?? "*")));
  return incoming.filter((row) => !existing.has(row.date + ":" + row.meal) && !existing.has(row.date + ":*"));
}
function ledgerKey(owner: string | undefined) {
  return owner ? ownerAppStateKey(owner, accountFoodKey) : GUEST_FOOD_KEY;
}
function state(owner: string | undefined, raw: string | null) {
  if (owner) {
    const account: unknown = raw === null ? [] : JSON.parse(raw);
    if (!Array.isArray(account) || account.some((r) => !r || typeof r.id !== "string")) throw Error("Couldn’t read your food history.");
    const accountRows = account as NutritionFoodEntry[];
    return { account: accountRows, guest: null, slots: accountRows.map((r) => ({ date: r.recordedOn, meal: r.meal })) };
  }
  const guest = readGuestFood(raw);
  return { account: null, guest, slots: guest.entries };
}
export async function previewMealTotals(owner: string | undefined, incoming: ImportedMealTotal[]): Promise<MealTotalPreview> {
  const raw = await appStorage.getItem(ledgerKey(owner));
  const rows = selectMissingMealTotals(incoming, state(owner, raw).slots);
  // The signature contains only the exact date and selected meal for each potential addition.
  return { rows, skipped: incoming.length - rows.length, state: JSON.stringify(rows.map((r) => [r.date, r.meal])) };
}

export async function commitMealTotals(owner: string | undefined, incoming: ImportedMealTotal[], preview: MealTotalPreview) {
  const key = ledgerKey(owner);
  if (typeof navigator === "undefined" || !navigator.locks) throw Error("This browser can’t safely lock history. Nothing changed.");
  return navigator.locks.request(key, async () => {
    const current = state(owner, await appStorage.getItem(key));
    const rows = selectMissingMealTotals(incoming, current.slots);
    if (JSON.stringify(rows.map((r) => [r.date, r.meal])) !== preview.state) throw Error("The diary changed after preview. Review your file again before saving.");
    if (!rows.length) return { count: 0, account: current.account };
    if (current.account) {
      const added: NutritionFoodEntry[] = rows.map((r) => ({
        id: "meal-total:" + r.date + ":" + r.meal, name: `Imported ${mealLabel(r.meal).toLowerCase()} total`, recordedOn: r.date,
        meal: r.meal, calories: r.calories, proteinGrams: r.protein, carbsGrams: r.carbohydrates, fatGrams: r.fat
      }));
      if (added.some((entry) => current.account?.some((old) => old.id === entry.id))) throw Error("A conflicting imported row already exists.");
      const account = [...added, ...current.account];
      await appStorage.setItem(key, JSON.stringify(account));
      return { count: added.length, account };
    }
    if (!current.guest) throw Error("Couldn’t read guest history.");
    const added: FoodEntry[] = rows.map((r) => ({
      id: "meal-total:" + r.date + ":" + r.meal, name: `Imported ${mealLabel(r.meal).toLowerCase()} total`, ...r
    }));
    const next = JSON.stringify({ ...current.guest, entries: [...added, ...current.guest.entries] });
    readGuestFood(next);
    await appStorage.setItem(key, next);
    return { count: added.length, account: null };
  });
}

export function hasImportedMealTotal(rows: { id: string; meal?: DiaryMeal }[], meal: DiaryMeal | undefined) {
  return rows.some((row) => row.id.startsWith("meal-total:") && (!meal || row.meal === meal));
}
