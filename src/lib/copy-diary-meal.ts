import { readFoodPortion, type FoodPortion } from "./branded-food-label";
import { isDiaryDay, isDiaryMeal, type DiaryMeal } from "./diary-meals";
import type { FoodNumbers } from "./guest-food";
import type { NutritionFoodEntry } from "../types/domain";
import type { FoodEntry } from "./guest-food";

export type CopyMealSlot={date:string;meal:DiaryMeal};
export type CopyMealAnchor={direction:"from"|"to";slot:CopyMealSlot};
export type CopyMealRow={id:string;name:string;date?:string;meal?:DiaryMeal;amounts:FoodNumbers;portion?:FoodPortion};
export type CopyMealReview={source:CopyMealSlot;target:CopyMealSlot;entries:CopyMealRow[];targetEntries:CopyMealRow[]};
export const copyErrors={
  date:"Source and destination must be different dates on or before today.",
  source:"This source meal has an imported total, not verified individual foods.",
  target:"The destination has an imported meal total. Remove it before copying individual foods.",
  empty:"No individual foods are logged for that source date and meal.",
  invalid:"The source meal has invalid food data and cannot be copied.",
  stale:"This meal changed after the preview. Review it again before copying.",
  session:"The diary session changed. Nothing was copied.",
  lock:"This browser cannot safely copy a meal. Nothing was copied."
} as const;
export function isCopyMealError(error:unknown):error is Error {
  return error instanceof Error&&Object.values(copyErrors).some(message=>message===error.message);
}
const forSlot=(rows:readonly CopyMealRow[],slot:CopyMealSlot)=>rows.filter(row=>row.date===slot.date&&row.meal===slot.meal);

function individualCopyRowsValid(entries:readonly CopyMealRow[]) {
  return entries.every(row=>row.id&&typeof row.name==="string"&&row.name.trim()&&
    [row.amounts.calories,row.amounts.protein,row.amounts.carbohydrates,row.amounts.fat].every(
      value=>Number.isFinite(value)&&value>=0&&value<=1_000_000)&&
    (row.portion===undefined||readFoodPortion(row.portion,row.amounts)))&&
    new Set(entries.map(row=>row.id)).size===entries.length;
}

export function canCopyMealTo(entries:readonly CopyMealRow[]) {
  return entries.length>0&&!entries.some(row=>row.id.startsWith("meal-total:"))&&individualCopyRowsValid(entries);
}

export function reviewMatchesMealAnchor(review:CopyMealReview,anchor:CopyMealAnchor) {
  return (anchor.direction==="from"?review.target:review.source)===anchor.slot;
}

export function reviewMealCopy(rows:readonly CopyMealRow[],source:CopyMealSlot,target:CopyMealSlot,today:string):CopyMealReview {
  if(!isDiaryDay(source.date,today)||!isDiaryDay(target.date,today)||source.date===target.date||
    !isDiaryMeal(source.meal)||!isDiaryMeal(target.meal))throw Error(copyErrors.date);
  const entries=forSlot(rows,source),targetEntries=forSlot(rows,target);
  if(entries.some(row=>row.id.startsWith("meal-total:")))throw Error(copyErrors.source);
  if(targetEntries.some(row=>row.id.startsWith("meal-total:")))throw Error(copyErrors.target);
  if(!entries.length)throw Error(copyErrors.empty);
  if(!individualCopyRowsValid(entries))throw Error(copyErrors.invalid);
  return {source,target,entries,targetEntries};
}

export function confirmMealCopy(rows:readonly CopyMealRow[],review:CopyMealReview,today:string,operation:string) {
  let latest:CopyMealReview;
  try {latest=reviewMealCopy(rows,review.source,review.target,today);}
  catch(error) {if(error instanceof Error&&error.message===copyErrors.empty)throw Error(copyErrors.stale);throw error;}
  if(JSON.stringify(latest.entries)!==JSON.stringify(review.entries)||
     JSON.stringify(latest.targetEntries)!==JSON.stringify(review.targetEntries))throw Error(copyErrors.stale);
  const existing=new Set(rows.map(row=>row.id));
  return latest.entries.map((row,index)=>{
    const id=`meal-copy:${operation}:${index}`;
    if(existing.has(id))throw Error(copyErrors.stale);
    return {...row,id,date:latest.target.date,meal:latest.target.meal};
  });
}

export function guestCopyRow(row:FoodEntry):CopyMealRow {
  return {id:row.id,name:row.name,date:row.date,meal:row.meal,portion:row.portion,
    amounts:{calories:row.calories,protein:row.protein,carbohydrates:row.carbohydrates,fat:row.fat}};
}
export function accountCopyRow(row:NutritionFoodEntry):CopyMealRow {
  return {id:row.id,name:row.name,date:row.recordedOn,meal:row.meal,portion:row.portion,
    amounts:{calories:row.calories,protein:row.proteinGrams,carbohydrates:row.carbsGrams,fat:row.fatGrams}};
}
export function copiedGuestFood(row:CopyMealRow):FoodEntry {
  return {id:row.id,name:row.name,date:row.date!,meal:row.meal!,...row.amounts,...(row.portion?{portion:row.portion}:{})};
}
export function copiedAccountFood(row:CopyMealRow):NutritionFoodEntry {
  return {id:row.id,name:row.name,recordedOn:row.date!,meal:row.meal!,calories:row.amounts.calories,
    proteinGrams:row.amounts.protein,carbsGrams:row.amounts.carbohydrates,fatGrams:row.amounts.fat,...(row.portion?{portion:row.portion}:{})};
}
