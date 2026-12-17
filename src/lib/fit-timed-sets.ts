// Separate from legacy strength sets, so no existing workout is retyped.
export type TimedSet = {
 id:string; seconds:number; meters?:number; complete:boolean; note?:string;
};
export type TimedHistory = Record<string,TimedSet[]>;
export type TimedChange =
 | {type:"add";set:TimedSet}
 | {type:"add-many";sets:TimedSet[]}
 | {type:"edit";id:string;seconds:number;meters?:number;expected?:Pick<TimedSet,"seconds"|"meters">}
 | {type:"toggle";id:string}
 | {type:"note";id:string;note:string}
 | {type:"delete";id:string};
type Storage={getItem(key:string):Promise<string|null>;setItem(key:string,value:string):Promise<void>};
export type DistanceUnit="mi"|"km";
const factor:Record<DistanceUnit,number>={mi:1609.344,km:1000};
export const MANUAL_TIMED_DISTANCE_UNIT:DistanceUnit="mi";
export const metersPerDistanceUnit=(unit:DistanceUnit)=>factor[unit];
const DAY=/^\d{4}-\d{2}-\d{2}$/;
const MAX_SECONDS=7*24*60*60;
const MAX_METERS=10_000_000;
const MAX_NOTE=500;
const own=(value:object,key:string)=>Object.prototype.hasOwnProperty.call(value,key);
const queues=new Map<string,Promise<unknown>>();

export function timedScopeKey(scope:string){
 if(scope!=="guest"&&!(scope.startsWith("account:")&&scope.length>8))throw Error("Workout storage scope is unavailable.");
 return 'pulsepilot.timed-sets.v1.'+encodeURIComponent(scope);
}
export function timedSetKey(date:string,exercise:string){
 if(!DAY.test(date)||!exercise.trim()||exercise.length>300)throw Error("Select a workout day and an exercise.");
 return date+"::"+exercise;
}
const validSeconds=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>0&&n<=MAX_SECONDS;
const validMeters=(n:unknown):n is number=>typeof n==="number"&&Number.isFinite(n)&&n>0&&n<=MAX_METERS;
export function readTimedFields(draft:{time:string;distance:string},mode:"distance-time"|"time-only",unit:DistanceUnit){
 const t=draft.time.trim();
 // Plain integers are seconds. The input label must explain this.
 const parts=t.split(":");
 const ns=parts.map(p=>/^\d+$/.test(p)?Number(p):NaN);
 const seconds=ns.length===1?ns[0]:ns.length<=3&&ns.slice(1).every(n=>n<60)?ns.reduce((a,n)=>a*60+n,0):NaN;
 if(!validSeconds(seconds))throw Error("Enter a positive time in seconds, MM:SS, or H:MM:SS.");
 if(mode==="time-only")return {seconds};
 const d=draft.distance.trim();
 const val=/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(d)?Number(d):NaN;
 const meters=Math.round(val*factor[unit]*1000)/1000;
 if(!validMeters(meters))throw Error("Enter a positive distance.");
 return {seconds,meters};
}
export function formatTimedDuration(seconds:number){
 if(!validSeconds(seconds))return "";
 const m=Math.floor(seconds/60);
 const tail=String(seconds%60).padStart(2,"0");
 return m<60?m+":"+tail:Math.floor(m/60)+":"+String(m%60).padStart(2,"0")+":"+tail;
}
export function timedDistance(meters:number|undefined,unit:DistanceUnit){
 if(!validMeters(meters))return "";
 return String(Number((meters/factor[unit]).toFixed(6)));
}
export function validTimedSet(row:unknown):row is TimedSet{
 if(!row||typeof row!=="object")return false;
 const x=row as TimedSet;
 return typeof x.id==="string"&&x.id.length>0&&x.id.length<=200&&typeof x.complete==="boolean"&&
  validSeconds(x.seconds)&&(x.meters===undefined||validMeters(x.meters))&&
  (x.note===undefined||(typeof x.note==="string"&&x.note.length<=MAX_NOTE));
}
export function decodeTimedHistory(raw:string|null):TimedHistory{
 if(raw===null)return {};
 const rawHistory:unknown=JSON.parse(raw);
 if(!rawHistory||typeof rawHistory!=="object"||Array.isArray(rawHistory))throw Error("Workout history could not be read.");
 for(const [key,sets] of Object.entries(rawHistory)){
  const i=key.indexOf("::");
  if(i!==10||timedSetKey(key.slice(0,i),key.slice(i+2))!==key||!Array.isArray(sets)||
   !sets.every(validTimedSet)||new Set(sets.map(x=>x.id)).size!==sets.length)throw Error("Workout history could not be read.");
 }
 return rawHistory as TimedHistory;
}
/** First measured set from the most recent prior workout for this exercise and type. */
export function previousTimedSet(history:TimedHistory,date:string,exercise:string,mode:"distance-time"|"time-only"){
 let latest="";
 let previous:TimedSet|undefined;
 for(const [key,rows] of Object.entries(history)){
  const day=key.slice(0,10);
  if(key.slice(12)!==exercise||day>=date||day<=latest)continue;
  const first=rows.find(set=>set.complete&&(set.meters!==undefined)===(mode==="distance-time"));
  if(first){latest=day;previous=first;}
 }
 return previous;
}

export function applyTimedChange(history:TimedHistory,key:string,change:TimedChange):TimedHistory{
 const i=key.indexOf("::");
 if(i!==10||timedSetKey(key.slice(0,i),key.slice(i+2))!==key)throw Error("Select a workout day and an exercise.");
 const rows=own(history,key)?history[key]:[];
 const next:TimedHistory={...history};
 if(change.type==="add-many"){
  if(!change.sets.length||change.sets.length>300)throw Error("Select up to 300 sets to copy.");
  return change.sets.reduce((h,set)=>applyTimedChange(h,key,{type:"add",set}),history);
 }
 if(change.type==="add"){
  if(!validTimedSet(change.set)||rows.some(s=>s.id===change.set.id))throw Error("Could not add this set.");
  next[key]=[...rows,{...change.set}];
  return next;
 }
 const old=rows.find(s=>s.id===change.id);
 if(!old)throw Error("This set is no longer available.");
 if(change.type==="edit"&&change.expected&&(old.seconds!==change.expected.seconds||old.meters!==change.expected.meters))throw Error("This set changed. Reopen its history before editing.");
 if(change.type==="delete"){
  next[key]=rows.filter(s=>s.id!==change.id);
  if(!next[key].length)delete next[key];
  return next;
 }
 const saved:TimedSet=change.type==="toggle"?{...old,complete:!old.complete}
  :change.type==="note"?{...old,note:change.note.trim()||undefined}
  :{...old,seconds:change.seconds,meters:change.meters};
 if(!validTimedSet(saved)||(old.meters===undefined)!==(saved.meters===undefined))throw Error("Enter valid measurements for this set.");
 next[key]=rows.map(s=>s.id===old.id?saved:s);
 return next;
}
export async function saveTimedChange(storage:Storage,scope:string,key:string,change:TimedChange,beforeWrite?:(prior:TimedHistory)=>Promise<void>):Promise<TimedHistory>{
 const scopeKey=timedScopeKey(scope);
 const mutate=async()=>{
  const prior=decodeTimedHistory(await storage.getItem(scopeKey));
  const result=applyTimedChange(prior,key,change);
  if(beforeWrite)await beforeWrite(prior);
  await storage.setItem(scopeKey,JSON.stringify(result));
  return result;
 };
 const run=(queues.get(scopeKey)??Promise.resolve()).catch(()=>undefined).then(async()=>{
  const locks=typeof navigator==="undefined"?undefined:navigator.locks;
  return locks?await locks.request(scopeKey,mutate):await mutate();
 });
 queues.set(scopeKey,run);
 try{return await run;}finally{if(queues.get(scopeKey)===run)queues.delete(scopeKey);}
}

export type TimedMode="distance-time"|"time-only";
const distanceExercises=new Set(["cycling","rowing-machine","running-outdoor","running-treadmill","stationary-bike","walking","swimming"]);
const timeExercises=new Set(["battle-ropes","stair-climber"]);
export function timedExerciseMode(id?:string,declared?:string):TimedMode|undefined{
 if(declared==="Distance and Time")return "distance-time";
 if(declared==="Time Only")return "time-only";
 if(declared==="Weight and Reps")return undefined;
 return id&&distanceExercises.has(id)?"distance-time":id&&timeExercises.has(id)?"time-only":undefined;
}
