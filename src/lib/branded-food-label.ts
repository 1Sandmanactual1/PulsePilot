import type { FoodNumbers, FoodStrings } from "./guest-food";

export type LabelProduct = {
  fdcId: number;
  description: string;
  brand: string;
  barcode: string;
  market: string;
  published: string;
  summary?: {serving: string; calories: number};
};
export type FoodPortion = { label: string; amount: number; perPortion: FoodNumbers };
export function readFoodPortion(value: unknown, totals: FoodNumbers): FoodPortion | undefined {
  if (!value || typeof value !== "object") return;
  const { label, amount, perPortion } = value as FoodPortion;
  if (typeof label !== "string" || !label.trim() || label.length > 160 ||
      typeof amount !== "number" || !perPortion || typeof perPortion !== "object") return;
  const scaled = portionTotals(perPortion, String(amount));
  if (!scaled || (Object.keys(scaled) as (keyof FoodNumbers)[]).some(key => Number(scaled[key]) !== totals[key])) return;
  return { label, amount, perPortion };
}

export type BrandedFoodLabel = LabelProduct & { serving: string; nutrients: FoodNumbers | null };

export function isProduct(value: unknown): value is LabelProduct {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<LabelProduct>;
  return typeof row.fdcId === "number" && Number.isSafeInteger(row.fdcId) && row.fdcId > 0 &&
    typeof row.description === "string" && row.description.trim().length > 0 &&
    [row.brand, row.barcode, row.market, row.published].every((item) => typeof item === "string");
}

export function searchSummary(value: unknown): LabelProduct["summary"] {
  if (!value || typeof value !== "object") return undefined;
  const {serving, calories} = value as NonNullable<LabelProduct["summary"]>;
  return typeof serving === "string" && Boolean(serving.trim()) && typeof calories === "number" &&
    Number.isFinite(calories) && calories >= 0 && calories <= 100000 ? {serving, calories} : undefined;
}

export function isFoodLabel(value: unknown): value is BrandedFoodLabel {
  if (!isProduct(value)) return false;
  const details = value as BrandedFoodLabel;
  return typeof details.serving === "string" &&
    (details.nutrients === null || Boolean(details.serving && portionTotals(details.nutrients, "1")));
}

export function portionTotals(nutrients: FoodNumbers | null, servingsText: string): FoodStrings | null {
  const raw = servingsText.trim();
  if (!nutrients || !/^(?:\d{1,3}(?:\.\d{1,3})?|\.\d{1,3})$/.test(raw)) return null;
  const portions = Number(raw);
  if (portions <= 0 || portions > 100) return null;
  function scale(n: number) {
    if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > 100000 || n * portions > 1_000_000) return null;
    return String(Math.round((n * portions + Number.EPSILON) * 1000) / 1000);
  }
  const calories = scale(nutrients.calories), protein = scale(nutrients.protein);
  const carbohydrates = scale(nutrients.carbohydrates), fat = scale(nutrients.fat);
  return calories === null || protein === null || carbohydrates === null || fat === null
    ? null : { calories, protein, carbohydrates, fat };
}
