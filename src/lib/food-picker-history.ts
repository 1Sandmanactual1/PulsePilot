import { isDiaryDay } from "./diary-meals";
import { portionTotals, readFoodPortion, type FoodPortion } from "./branded-food-label";
import type { FoodNumbers } from "./guest-food";

export type RecentPickerFood = {id:string;name:string;date?:string;amounts:FoodNumbers;portion?:FoodPortion};
export const previousPortionLabel="previously logged portion";
export const foodHistoryOrders=["Most Recent","Most Frequent","A–Z","Z–A"] as const;
export type FoodHistoryOrder=typeof foodHistoryOrders[number];
const labelKey=(s:string)=>s.trim().replace(/\s+/g," ").toLocaleLowerCase("en-US");
const values=(n:FoodNumbers)=>[n.calories,n.protein,n.carbohydrates,n.fat];
const names=new Intl.Collator("en-US",{sensitivity:"base",numeric:true});

export function sortedFoodHistory(rows:readonly RecentPickerFood[],through:string,order:FoodHistoryOrder) {
  if(!isDiaryDay(through,through))return [];
  // Diary writes prepend; retain ledger order for same-day ties rather than inventing times.
  const eligible=rows.flatMap((row,index)=>{
    if(!isDiaryDay(row.date,through)||row.date>through||row.id.startsWith("meal-total:")||
        !row.name.trim()||!portionTotals(row.amounts,"1"))return [];
    return [{row,index,date:row.date,portion:readFoodPortion(row.portion,row.amounts)}];
  }).sort((a,b)=>b.date.localeCompare(a.date)||a.index-b.index).slice(0,120);
  const grouped=new Map<string,{row:RecentPickerFood;portion?:FoodPortion;count:number;rank:number}>();
  eligible.forEach(({row,portion},rank)=>{
    // Portions with the same proven label/base nutrients are one recorded variant.
    // Do not treat legacy nutrient totals as proof of a standardized serving.
    // This exact generic label is made by the app for an earlier unknown-size
    // portion. A USDA label always starts with its numeric serving amount.
    const identity=JSON.stringify([labelKey(row.name),...(portion&&portion.label!==previousPortionLabel
      ?["label",labelKey(portion.label),...values(portion.perPortion)]
      :["legacy",...values(portion?.perPortion??row.amounts)])]);
    const group=grouped.get(identity);
    if(group)group.count++;
    else grouped.set(identity,{row,portion,count:1,rank});
  });
  return [...grouped.values()].sort((a,b)=>{
    const alpha=names.compare(a.row.name,b.row.name);
    return (order==="Most Frequent"?b.count-a.count:order==="A–Z"?alpha:order==="Z–A"?-alpha:0)||a.rank-b.rank;
  }).slice(0,16);
}
