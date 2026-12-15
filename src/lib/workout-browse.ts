import type { NativeRow } from "./fitnotes-native-browser";
export type BrowseSet = {
  date: string; name: string; exerciseIdentity?:string; category?: string; completed?: boolean;
  weight?: number; unit?: "lb" | "kg"; reps?: number; seconds?: number; meters?: number;
  nativeStrengthId?: number; historySetId?: string; historySetKind?: "strength" | "timed"; source?: string; detail?: string; summaryOnly?: boolean; summaryCount?: number;
};
export type BrowseExercise = {key:string;name:string;category:string;items:BrowseSet[]};
export type BrowseDay = {date:string;exercises:BrowseExercise[]};
export type BrowseMetric = "weight" | "reps" | "volume" | "estimated" | "duration" | "distance";
export const metricLabel:Record<BrowseMetric,string> = {
  weight:"Max weight",reps:"Total reps",volume:"Workout volume",estimated:"Estimated 1RM",duration:"Total duration",distance:"Total distance"
};
export const exerciseKey=(s:string)=>s.trim().toLocaleLowerCase("en-US");
export function civilDate(s:string){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
  const d=new Date(s+"T12:00:00Z");
  return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===s;
}
export function indexWorkouts(rows:readonly BrowseSet[]):BrowseDay[]{
  const byDate=new Map<string,Map<string,BrowseExercise>>();
  for(const row of rows){
    if(!civilDate(row.date)||!row.name.trim()||row.completed===false)continue;
    const key=exerciseKey(row.name);
    const exercises=byDate.get(row.date)??new Map<string,BrowseExercise>();
    const existing=exercises.get(key)??{key,name:row.name.trim(),category:row.category?.trim()||"Uncategorized",items:[]};
    if(existing.category==="Uncategorized"&&row.category?.trim())existing.category=row.category.trim();
    existing.items.push(row);
    exercises.set(key,existing);
    byDate.set(row.date,exercises);
  }
  return [...byDate].sort(([a],[b])=>b.localeCompare(a)).map(([date,values])=>({
    date,exercises:[...values.values()].map(x=>({...x,items:x.items.some(r=>!r.summaryOnly)?x.items.filter(r=>!r.summaryOnly):x.items}))
  }));
}
export function filterWorkouts(days:readonly BrowseDay[],categories:readonly string[],matchAll:boolean,query:string){
  const q=exerciseKey(query);
  return days.filter(day=>{
    const matches=(category:string)=>day.exercises.some(x=>x.category===category);
    return (!categories.length||(matchAll?categories.every(matches):categories.some(matches))) &&
      (!q||day.exercises.some(x=>x.key.includes(q)));
  });
}
export function exerciseDays(days:readonly BrowseDay[],key:string){
  return days.flatMap(day=>{
    const exercise=day.exercises.find(x=>x.key===key);
    return exercise?[{date:day.date,exercise}]:[];
  });
}
export function metricValue(items:readonly BrowseSet[],metric:BrowseMetric,unit:"lb"|"kg"):number|null{
  const valid=(n:number|undefined):n is number=>n!==undefined&&Number.isFinite(n)&&n>=0;
  const vals=items.filter(s=>s.completed!==false&&!s.summaryOnly).flatMap(s=>{
    if(metric==="reps")return valid(s.reps)?[s.reps]:[];
    if(metric==="duration")return valid(s.seconds)?[s.seconds/60]:[];
    if(metric==="distance")return valid(s.meters)?[s.meters/1000]:[];
    if(s.unit!==unit||!valid(s.weight))return [];
    if(metric==="weight")return [s.weight];
    if(!valid(s.reps)||s.reps<1)return [];
    if(metric==="volume")return [s.weight*s.reps];
    if(s.reps>12)return [];
    return [s.reps===1?s.weight:s.weight*36/(37-s.reps)];
  });
  if(!vals.length)return null;
  return metric==="weight"||metric==="estimated"?Math.max(...vals):vals.reduce((a,b)=>a+b,0);
}
export function metricUnit(metric:BrowseMetric,unit:"lb"|"kg"){
  return metric==="reps"?"reps":metric==="duration"?"min":metric==="distance"?"km":metric==="volume"?unit+" × reps":unit;
}
export function monthStep(month:string,offset:number){
  const d=new Date(month+"-01T12:00:00Z");d.setUTCMonth(d.getUTCMonth()+offset);return d.toISOString().slice(0,7);
}
export function firstDateForMonths(upper:string,months:number){
  const d=new Date(upper+"T12:00:00Z");
  const originalDay=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()-months);
  const endOfTarget=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();
  d.setUTCDate(Math.min(originalDay,endOfTarget));
  return d.toISOString().slice(0,10);
}
export function monthCells(month:string){
  const first=new Date(month+"-01T12:00:00Z");
  return Array.from({length:42},(_,i)=>{
    const d=new Date(first);d.setUTCDate(i-first.getUTCDay()+1);return d.toISOString().slice(0,10);
  });
}

export function nativeBrowseRows(rows:readonly NativeRow[]):BrowseSet[]{
  return rows.map(r=>{
    const base={date:r.date,name:r.exercise,category:r.category??undefined,completed:r.complete,source:"Imported backup",detail:r.notes.join(" · ")||undefined};
    if(r.kind==="strength")return {...base,nativeStrengthId:r.sourceSetId,weight:r.storedKg,unit:"kg",reps:r.reps};
    if(r.kind==="timed"||r.kind==="distance-time-review")return {...base,seconds:r.durationSeconds,
      detail:[base.detail,r.kind==="distance-time-review"?"Distance not verified":null].filter(Boolean).join(" · ")||undefined};
    return {...base,summaryOnly:true,detail:base.detail??"Entry needs review"};
  });
}
