import type { NutritionFoodEntry, SavedFood, SavedMealTemplate, SavedRecipe } from "@/types/domain";

export type FoodLedger = {
  foodLog: NutritionFoodEntry[];
  savedFoods: SavedFood[];
  savedMeals: SavedMealTemplate[];
  recipes: SavedRecipe[];
};

export const emptyFoodLedger: FoodLedger = { foodLog: [], savedFoods: [], savedMeals: [], recipes: [] };

export function foodLedgerKey(accountId: string) {
  return `pulsepilot.food-ledger.v1.${encodeURIComponent(accountId)}`;
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function meal(value: unknown) {
  return value === "breakfast" || value === "lunch" || value === "dinner" || value === "snack";
}

function foodFields(value: unknown): value is Record<string, unknown> {
  return record(value) && typeof value.id === "string" && Boolean(value.id) && typeof value.name === "string" && Boolean(value.name.trim());
}

function amounts(value: Record<string, unknown>) {
  return ["calories", "proteinGrams", "carbsGrams", "fatGrams"].every((key) => (
    typeof value[key] === "number" && Number.isFinite(value[key]) && (value[key] as number) >= 0
  ));
}

function isEntry(value: unknown) {
  return foodFields(value) && meal(value.meal) && amounts(value) &&
    (value.loggedOn === undefined || (typeof value.loggedOn === "string" && isCalendarDay(value.loggedOn)));
}

function isFavorite(value: unknown) {
  return foodFields(value) && meal(value.defaultMeal) && amounts(value);
}

function isSavedMeal(value: unknown) {
  return foodFields(value) && meal(value.meal) && Array.isArray(value.items) && value.items.every(isEntry);
}

function isRecipe(value: unknown) {
  return foodFields(value) && typeof value.servings === "number" && Number.isFinite(value.servings) && value.servings >= 1 &&
    Array.isArray(value.items) && value.items.every(isEntry);
}

function validList(value: unknown, check: (item: unknown) => boolean) {
  return Array.isArray(value) && value.every(check) && new Set(value.map((item) => item.id)).size === value.length;
}

export function decodeFoodLedger(raw: string | null): FoodLedger {
  if (raw === null) return emptyFoodLedger;
  const value: unknown = JSON.parse(raw);
  if (!record(value) || !validList(value.foodLog, isEntry) || !validList(value.savedFoods, isFavorite) ||
    !validList(value.savedMeals, isSavedMeal) || !validList(value.recipes, isRecipe)) {
    throw new Error("Unrecognized food history");
  }
  return value as FoodLedger;
}

function isCalendarDay(day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const parsed = new Date(`${day}T12:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === day;
}

export function localFoodDay(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part, index) => String(part).padStart(index ? 2 : 4, "0"))
    .join("-");
}

export function foodDayRefreshDelay(now = new Date()) {
  const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  // The upper bound also catches clock or time-zone changes during an open screen.
  return Math.max(1, Math.min(60000, nextMidnight.getTime() - now.getTime()));
}

export function partitionFoodDiary(entries: NutritionFoodEntry[], today: string) {
  const current: NutritionFoodEntry[] = [];
  const undated: NutritionFoodEntry[] = [];
  const otherDates = new Map<string, NutritionFoodEntry[]>();
  for (const entry of entries) {
    if (!entry.loggedOn) {
      undated.push(entry);
    } else if (entry.loggedOn === today) {
      current.push(entry);
    } else {
      const group = otherDates.get(entry.loggedOn);
      if (group) group.push(entry);
      else otherDates.set(entry.loggedOn, [entry]);
    }
  }
  return {
    current,
    undated,
    otherDays: Array.from(otherDates, ([date, foods]) => ({ date, foods }))
      .sort((a, b) => b.date.localeCompare(a.date)),
  };
}

export function summarizeFoodLog(foodLog: NutritionFoodEntry[]) {
  return foodLog.reduce((totals, item) => ({
    caloriesConsumed: totals.caloriesConsumed + item.calories,
    proteinGrams: totals.proteinGrams + item.proteinGrams,
    carbsGrams: totals.carbsGrams + item.carbsGrams,
    fatGrams: totals.fatGrams + item.fatGrams
  }), { caloriesConsumed: 0, proteinGrams: 0, carbsGrams: 0, fatGrams: 0 });
}

interface FoodStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

const writes = new Map<string, Promise<unknown>>();

export async function updateFoodLedger(storage: FoodStorage, accountId: string, transform: (old: FoodLedger) => FoodLedger) {
  const key = foodLedgerKey(accountId);
  const previous = writes.get(key) ?? Promise.resolve();
  const mutate = async () => {
    const next = transform(decodeFoodLedger(await storage.getItem(key)));
    const serialized = JSON.stringify(next);
    decodeFoodLedger(serialized);
    await storage.setItem(key, serialized);
    return next;
  };
  const pending = previous.catch(() => undefined).then(async () => {
    const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
    return locks ? await locks.request(key, mutate) : await mutate();
  });
  writes.set(key, pending);
  try {
    return await pending;
  } finally {
    if (writes.get(key) === pending) writes.delete(key);
  }
}
