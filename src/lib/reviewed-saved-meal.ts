import type { NutritionFoodEntry, SavedMealTemplate } from "../types/domain";
import { readFoodPortion } from "./branded-food-label";
import type { DiaryDestination } from "./diary-meals";

export const savedMealChanged="This saved meal changed after review. Open it again before logging.";
export const savedMealUnsafeBrowser="This browser cannot safely log a reviewed meal. Nothing was changed.";

export function savedMealAmounts(item:NutritionFoodEntry) {
  return {calories:item.calories,protein:item.proteinGrams,carbohydrates:item.carbsGrams,fat:item.fatGrams};
}

export function reviewableSavedMeal(meal:SavedMealTemplate) {
  return !!meal?.id&&typeof meal.name==="string"&&!!meal.name.trim()&&Array.isArray(meal.items)&&meal.items.length>0&&
    meal.items.every(item=>!!item&&typeof item.id==="string"&&!item.id.startsWith("meal-total:")&&
      typeof item.name==="string"&&!!item.name.trim()&&Object.values(savedMealAmounts(item)).every(
        n=>typeof n==="number"&&Number.isFinite(n)&&n>=0&&n<=1_000_000))&&
    new Set(meal.items.map(item=>item.id)).size===meal.items.length;
}

export function savedMealEntries(meal:SavedMealTemplate,destination?:DiaryDestination) {
  return meal.items.map(item=>{
    const portion=readFoodPortion(item.portion,savedMealAmounts(item));
    return {name:item.name,meal:destination?.meal??meal.meal,recordedOn:destination?.recordedOn,
      calories:item.calories,proteinGrams:item.proteinGrams,carbsGrams:item.carbsGrams,fatGrams:item.fatGrams,
      ...(portion?{portion}:{})};
  });
}
