import type {LocalStrengthSet} from "./coach-exercise-local";
import { ownerNativeStore, type NativeRow } from "./fitnotes-native-browser";
import { decodeManualSets, manualSetsKey, splitSessionKey } from "./manual-sets";
import { ownerAppStateKey } from "./owner-app-state-key";
import { appStorage } from "./storage";

type Topic = "training" | "nutrition";
type TrainingDay = {local_day:string; completed_sets:number; completed_reps:number|null; reps_sets:number};
type FoodDay = {
  local_day:string; food_entries:number;
  energy_kcal:number|null; energy_entries:number; protein_g:number|null; protein_entries:number;
  carbs_g:number|null; carbs_entries:number; fat_g:number|null; fat_entries:number;
};
const pace=86_400_000;
const iso=(time:number)=>new Date(time).toISOString().slice(0,10);
function calendarDate(value:unknown):value is string {
  return typeof value==="string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && Number.isFinite(Date.parse(value+"T00:00:00Z")) && iso(Date.parse(value+"T00:00:00Z"))===value;
}
function row(map:Map<string,TrainingDay>,day:string,reps:number|undefined){
  const r=map.get(day)??{local_day:day,completed_sets:0,completed_reps:null,reps_sets:0};
  r.completed_sets++;
  if(reps!==undefined) {
    if(!Number.isSafeInteger(reps)||reps<=0||reps>100000) throw Error("invalid_workout_totals");
    r.reps_sets++;
    r.completed_reps=(r.completed_reps??0)+reps;
  }
  if(r.completed_sets>1500||(r.completed_reps??0)>150000)throw Error("workout_totals_out_of_range");
  map.set(day,r);
}
export function summarizeNativeForCoach(rows:readonly NativeRow[], today:string){
  if(!calendarDate(today)||rows.length>50000)throw Error("invalid_workout_history");
  let last=""; let completed=0; let strength=0; let timed=0;
  const dates=new Set<string>(), ids=new Set<number>();
  for(const r of rows){
    if(!r||!calendarDate(r.date)||r.date>"2999-12-31"||!Number.isSafeInteger(r.sourceSetId)||ids.has(r.sourceSetId))
      throw Error("invalid_workout_history");
    ids.add(r.sourceSetId);
    if(r.complete!==true||r.date>today||r.date<"2000-01-01"||(r.kind!=="strength"&&r.kind!=="timed"))continue;
    completed++;r.kind==="strength"?strength++:timed++;dates.add(r.date);
    if(r.date>last)last=r.date;
  }
  if(!last)return null;
  const start=iso(Date.parse(last+"T00:00:00Z")-13*pace), dayRows=new Map<string,TrainingDay>();
  for(const r of rows){
    if(r.complete!==true||r.date<start||r.date>last||(r.kind!=="strength"&&r.kind!=="timed")) continue;
    row(dayRows,r.date,r.kind==="strength"?r.reps:undefined);
  }
  return {lastDay:last,completedSets:completed,strengthSets:strength,timedSets:timed,loggedDays:dates.size,
    recent:[...dayRows.values()].sort((a,b)=>a.local_day.localeCompare(b.local_day))};
}
function summarizeFood(raw:string|null,start:string,end:string):FoodDay[]{
  if(!raw)return [];
  if(raw.length>10_000_000)throw Error("invalid_food_history");
  const entries=JSON.parse(raw);
  if(!Array.isArray(entries)||entries.length>50000)throw Error("invalid_food_history");
  const out=new Map<string,FoodDay>();
  for(const e of entries){
    if(!e||!calendarDate(e.recordedOn)||e.recordedOn<start||e.recordedOn>end)continue;
    const d=e.recordedOn;
    const r=out.get(d)??{local_day:d,food_entries:0,energy_kcal:null,energy_entries:0,
      protein_g:null,protein_entries:0,carbs_g:null,carbs_entries:0,fat_g:null,fat_entries:0};
    if(++r.food_entries>1500)throw Error("food_totals_out_of_range");
    for(const [source,key,num,cap] of [["calories","energy_kcal","energy_entries",30000],["proteinGrams","protein_g","protein_entries",5000],
      ["carbsGrams","carbs_g","carbs_entries",5000],["fatGrams","fat_g","fat_entries",5000]] as const){
      if(e[source]===null||e[source]===undefined)continue;
      const v=e[source]; if(typeof v!=="number"||!Number.isFinite(v)||v<0||v+(r[key]??0)>cap)throw Error("invalid_food_amount");
      r[key]=Math.round((v+(r[key]??0))*1000)/1000;r[num]++;
    }
    out.set(d,r);
  }
  return [...out.values()].sort((a,b)=>a.local_day.localeCompare(b.local_day));
}

export async function loadLocalCoachStrength(owner:string){
 if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(owner))throw Error("invalid_owner");
 const [manual,imported]=await Promise.allSettled([
  appStorage.getItem(manualSetsKey(owner)).then(raw=>{
   if(raw&&raw.length>10000000)throw Error("local_history_limit");
   return decodeManualSets(raw);
  }),
  ownerNativeStore.load(owner)
 ]);
 const rows:LocalStrengthSet[]=[];
 const weight=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)&&v>=0?v:null;
 const reps=(v:unknown)=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0?v:null;
 let unreadable=manual.status!=="fulfilled"||imported.status!=="fulfilled";
 if(manual.status==="fulfilled")for(const [key,sets] of Object.entries(manual.value)){
  const [day,name]=splitSessionKey(key);
  for(const row of sets)if(row.completed)rows.push({name,day,weight:weight(row.weightLb),reps:reps(row.reps),unit:"lb",source:"manual"});
 }
 if(imported.status==="fulfilled"){
  const items=imported.value.rows;
  if(items.length>50000)unreadable=true;
  else for(const row of items)if(row.kind==="strength"&&row.complete===true&&typeof row.exercise==="string"){
   rows.push({name:row.exercise,day:row.date,weight:weight(row.storedKg),reps:reps(row.reps),unit:"kg",source:"import"});
  }
 }
 return {rows,unreadable};
}

export async function loadCoachAccountDiary(owner:string,topic:Topic,now=Date.now()){
  // Do not read any unowned/guest keys, cached notes, non-food profile, or demo values.
  const end=iso(now), start=iso(now-13*pace);
  if(topic==="nutrition")return {recent:summarizeFood(await appStorage.getItem(ownerAppStateKey(owner,"pulsepilot.food-log")),start,end)};
  const [manual,imported]=await Promise.all([
    appStorage.getItem(manualSetsKey(owner)),ownerNativeStore.load(owner)
  ]);
  const sets=new Map<string,TrainingDay>();
  for(const [key,values] of Object.entries(decodeManualSets(manual))){
    const [day]=splitSessionKey(key);
    if(!calendarDate(day)||day<start||day>end)continue;
    for(const v of values) if(v.completed)row(sets,day,v.reps>0?v.reps:undefined);
  }
  return {recent:[...sets.values()].sort((a,b)=>a.local_day.localeCompare(b.local_day)),imported:summarizeNativeForCoach(imported.rows,end)};
}
