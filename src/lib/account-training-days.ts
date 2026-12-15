import {validRoutineSets,type RoutineSet} from "./training-routines";
import type { WorkoutExercise } from "@/types/domain";
import {validTimedSet,type TimedMode,type TimedSet} from "./fit-timed-sets";
import type { NativeRow } from "./fitnotes-native-browser";
import { manualSetsKey, decodeManualSets, splitSessionKey, type LoggedSetHistory } from "./manual-sets";

type Store = {getItem(key:string):Promise<string|null>;setItem(key:string,value:string):Promise<void>};
export type PlanSet = {weightLb:number;reps:number;durationSeconds?:number;note?:string;weight?:number;unit?:"lb"|"kg"};
export type DatedExercise = WorkoutExercise & { copiedSets?: PlanSet[]; routineSets?:RoutineSet[]; timedMode?:TimedMode; copiedTimed?:TimedSet[] };
export type Journal = Record<string,DatedExercise[]>;
export const validWorkoutDate=(s:unknown):s is string=> {
 if(typeof s!=="string" || !/^\d{4}-\d{2}-\d{2}$/.test(s) || s<"1900-01-01" || s>"2099-12-31")return false;
 const t=Date.parse(s+"T12:00:00Z");
 return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s;
};
const stableNumber=(x:unknown,max=10_000_000):x is number=>typeof x==="number"&&Number.isFinite(x)&&x>=0&&x<=max;
const safeText=(x:unknown,n:number):x is string=>typeof x==="string"&&x.trim().length>0&&x.length<=n;
const sameName=(name:string)=>name.trim().toLocaleLowerCase("en-US");
export const dateWorkoutKey=(ownerId:string)=>{
 if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(ownerId))throw Error("Sign in again to use your workout history.");
 return "pulsepilot.training-days.v1."+ownerId;
};
export function makeDatedExercise(name:string,category:string,fields:Partial<DatedExercise>={}):DatedExercise{
 const id=globalThis.crypto?.randomUUID?.()??`dated-${Date.now()}-${Math.random().toString(36).slice(2)}`;
 const {sets=0,reps="Not set",weightLb=0,copiedSets,routineSets,exerciseId,timedMode,copiedTimed} = fields;
 return {id,exerciseName:name,category,sets,reps,weightLb,...(exerciseId?{exerciseId}:{}),...(timedMode?{timedMode}:{}),...(copiedTimed?{copiedTimed}:{}),...(copiedSets?{copiedSets}: {}),...(routineSets?{routineSets}: {})};
}
function validExercise(x:unknown):x is DatedExercise{
 if(!x||typeof x!=="object")return false;
 const e=x as DatedExercise;
 return safeText(e.id,150)&&safeText(e.exerciseName,250)&&safeText(e.category,90)&&safeText(e.reps,100)&&
  Number.isSafeInteger(e.sets)&&stableNumber(e.sets,1500)&&stableNumber(e.weightLb)&&
  (e.exerciseId===undefined||safeText(e.exerciseId,150))&&
  (e.timedMode===undefined||e.timedMode==="time-only"||e.timedMode==="distance-time")&&
  (e.routineSets===undefined||validRoutineSets(e.routineSets))&&
  (e.copiedTimed===undefined||(!!e.timedMode&&Array.isArray(e.copiedTimed)&&e.copiedTimed.length<=1500&&e.copiedTimed.every(r=>validTimedSet(r)&&(r.meters!==undefined)===(e.timedMode==="distance-time"))&&new Set(e.copiedTimed.map(r=>r.id)).size===e.copiedTimed.length))&&
  (e.copiedSets===undefined||(Array.isArray(e.copiedSets)&&e.copiedSets.length<=1500&&e.copiedSets.every(s=>
   !!s&&stableNumber(s.weightLb)&&Number.isSafeInteger(s.reps)&&stableNumber(s.reps,100000)&&
   (s.durationSeconds===undefined||stableNumber(s.durationSeconds,86400))&&(s.note===undefined||typeof s.note==="string"&&s.note.length<=500)&&
   (s.weight===undefined||stableNumber(s.weight))&&(s.unit===undefined||s.unit==="lb"||s.unit==="kg"))));
}
export function readDatedJournal(raw:string|null):Journal{
 if(raw===null)return {};
 if(raw.length>10_000_000)throw Error("Workout history is too large to load on this device.");
 const j=JSON.parse(raw);
 if(!j||typeof j!=="object"||Array.isArray(j)||Object.keys(j).length>10000||
  Object.entries(j).some(([d,r])=>!validWorkoutDate(d)||!Array.isArray(r)||r.length>300||!r.every(validExercise)
   ||new Set((r as DatedExercise[]).map(e=>sameName(e.exerciseName))).size!==r.length
   ||new Set((r as DatedExercise[]).map(e=>e.id)).size!==r.length))
   throw Error("Couldn’t read your dated workouts. Nothing was changed.");
 return j as Journal;
}
export function datedExercises(day:string,journal:Journal,manual:LoggedSetHistory){
 const rows=[...(journal[day]??[])];
 const seen=new Set(rows.map(e=>sameName(e.exerciseName)));
 for(const [key,sets] of Object.entries(manual)){
   const [date,name]=splitSessionKey(key);
   if(date!==day||!sets.length||!name||seen.has(sameName(name)))continue;
   seen.add(sameName(name));
   rows.push({id:"logged:"+name,exerciseName:name,category:"Custom",weightLb:0,reps:"Not set",sets:0});
 }
 return rows;
}
export function exactCompletedNative(rows:readonly NativeRow[],day:string){
 return validWorkoutDate(day)?rows.filter(row=>row.date===day && row.complete &&
  (row.kind==="strength"||row.kind==="timed"||row.kind==="distance-time-review")):[];
}
export function copyDayPlan(day:string,journal:Journal,manual:LoggedSetHistory,native:readonly NativeRow[]):DatedExercise[]{
 const logged=datedExercises(day,journal,manual);
 const mapped=logged.map((e)=>{
   const sets=Object.entries(manual).find(([key])=>{const [date,name]=splitSessionKey(key);return date===day&&sameName(name)===sameName(e.exerciseName);})?.[1];
   const performed=sets?.filter(s=>s.completed).map(({weightLb,reps})=>({weightLb,reps}))??[];
   const copiedSets=performed.length?performed:e.copiedSets;
   return makeDatedExercise(e.exerciseName,e.category,{...e,copiedSets,sets:copiedSets?.length??e.sets});
 });
 const seen=new Set(mapped.map(e=>sameName(e.exerciseName)));
 const grouped=new Map<string,{name:string;category:string;sets:PlanSet[]}>();
 for(const row of exactCompletedNative(native,day)){
   const k=sameName(row.exercise);
   if(seen.has(k))continue; // imported and local copies of the same activity cannot duplicate
   const entry=grouped.get(k)??{name:row.exercise,category:row.category??"Custom",sets:[]};
   if(row.kind==="strength")entry.sets.push({weightLb:row.storedKg/0.45359237,reps:row.reps});
   else if(row.kind==="timed")entry.sets.push({weightLb:0,reps:0,durationSeconds:row.durationSeconds});
   grouped.set(k,entry);
 }
 for(const e of grouped.values()){
   mapped.push(makeDatedExercise(e.name,e.category,{sets:e.sets.length,reps:e.sets[0]?.reps?String(e.sets[0].reps):"Not set",
     weightLb:e.sets[0]?.weightLb??0,copiedSets:e.sets}));
 }
 return mapped;
}
const writes=new Map<string,Promise<unknown>>();
export async function saveDatedWorkout(store:Store,owner:string,day:string,change:(rows:DatedExercise[],manual:LoggedSetHistory)=>DatedExercise[]){
 if(!validWorkoutDate(day))throw Error("Choose a valid workout date.");
 const key=dateWorkoutKey(owner);
 const write=async()=>{
   const j=readDatedJournal(await store.getItem(key));
   const manual=decodeManualSets(await store.getItem(manualSetsKey(owner)));
   const rows=change([...(j[day]??[])],manual);
   const next={...j};
   if(rows.length)next[day]=rows;else delete next[day];
   const encoded=JSON.stringify(next);readDatedJournal(encoded);
   await store.setItem(key,encoded);
   return next;
 };
 const earlier=writes.get(key)??Promise.resolve();
 const pending=earlier.catch(()=>{}).then(async()=>typeof navigator!=="undefined"&&navigator.locks?await navigator.locks.request(key,write):await write());
 writes.set(key,pending);
 try{return await pending;}finally{if(writes.get(key)===pending)writes.delete(key);}
}
