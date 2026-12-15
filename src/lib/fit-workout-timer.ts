/** A held timer and its saved workout times belong to one owner and one civil workout date. */
export type WorkoutTime={kind:"timer";startMs:number;endMs:number}|{kind:"manual";start:string;end:string;nextDay:boolean};
export type WorkoutClock={active:{day:string;startMs:number}|null;entries:Record<string,WorkoutTime>;autoStart?:boolean};
type Store={getItem(key:string):Promise<string|null>;setItem(key:string,value:string):Promise<void>};
type Change={type:"preference";enabled:boolean}|{type:"auto";now:number;today:()=>string}|{type:"start";now:number}|{type:"stop";now:number;expectedStart:number}|{type:"manual";start:string;end:string;nextDay:boolean;expected:WorkoutTime|null};
const writes=new Map<string,Promise<unknown>>();
const dayFormat=/^\d{4}-\d{2}-\d{2}$/;
function validDay(day:unknown):day is string{
 if(typeof day!=="string"||!dayFormat.test(day))return false;
 const t=Date.parse(day+"T12:00:00Z");
 return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===day;
}
const moment=(t:unknown):t is number=>typeof t==="number"&&Number.isSafeInteger(t)&&t>0&&t<=8_640_000_000_000_000;
const clockText=/^([01]\d|2[0-3]):[0-5]\d$/;
function minutes(value:string){const [h,m]=value.split(":").map(Number);return h*60+m;}
export function manualWorkoutSeconds(start:string,end:string,nextDay:boolean):number{
 if(!clockText.test(start)||!clockText.test(end)||typeof nextDay!=="boolean")throw Error("Enter valid start and end times in HH:MM format.");
 const diff=minutes(end)-minutes(start)+(nextDay?1440:0);
 if(diff<=0||diff>1440)throw Error("The end time must follow the start time and be within 24 hours. Choose Next day for a workout that crosses midnight.");
 return diff*60;
}
export function workoutTimeSeconds(time:WorkoutTime){
 return time.kind==="timer"?Math.floor((time.endMs-time.startMs)/1000):manualWorkoutSeconds(time.start,time.end,time.nextDay);
}
export function formatWorkoutTime(seconds:number){
 const n=Math.max(0,Math.floor(seconds));
 return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(x=>String(x).padStart(2,"0")).join(":");
}
export function workoutClockKey(scope:string){
 if(scope!=="guest"&&!/^account:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(scope))
   throw Error("Sign in again to access workout times.");
 return "pulsepilot.workout-clock.v1."+scope;
}
export function readWorkoutClock(raw:string|null):WorkoutClock{
 if(raw===null)return {active:null,entries:{}};
 if(raw.length>2_000_000)throw Error("Workout times could not be read.");
 const w=JSON.parse(raw);
 if(!w||Array.isArray(w)||!w.entries||typeof w.entries!=="object"||Array.isArray(w.entries)||
   w.active!==null&&(!w.active||!validDay(w.active.day)||!moment(w.active.startMs)))throw Error("Workout times could not be read.");
 if(w.autoStart!==undefined&&typeof w.autoStart!=="boolean")throw Error("Workout times could not be read.");
 for(const [day,v] of Object.entries(w.entries)){
   const t=v as WorkoutTime;
   if(!validDay(day)||!t||t.kind!=="timer"&&t.kind!=="manual")throw Error("Workout times could not be read.");
   if(t.kind==="timer"&&(!moment(t.startMs)||!moment(t.endMs)||t.endMs<=t.startMs))throw Error("Workout times could not be read.");
   if(t.kind==="manual")manualWorkoutSeconds(t.start,t.end,t.nextDay);
 }
 return w as WorkoutClock;
}
export function applyWorkoutClock(w:WorkoutClock,day:string,c:Change):WorkoutClock{
 if(!validDay(day))throw Error("Choose a workout date.");
 if(c.type==="preference")return {...w,autoStart:c.enabled};
 if(c.type==="auto")return day!==c.today()||!w.autoStart||w.active||w.entries[day]?w:applyWorkoutClock(w,day,{type:"start",now:c.now});
 if(c.type==="start"){
  if(w.active)throw Error(w.active.day===day?"A timer is already running for this workout.":"Stop the timer on the other workout date before starting another.");
  if(w.entries[day])throw Error("This workout already has a saved duration. Edit its times instead.");
  if(!moment(c.now))throw Error("Device time is unavailable.");
  return {...w,active:{day,startMs:c.now}};
 }
 if(c.type==="stop"){
  if(!w.active||w.active.day!==day||w.active.startMs!==c.expectedStart)throw Error("The active timer changed. Reopen it before stopping.");
  if(!moment(c.now)||c.now<=w.active.startMs)throw Error("The device clock moved backwards. The timer was not changed.");
  return {...w,active:null,entries:{...w.entries,[day]:{kind:"timer",startMs:w.active.startMs,endMs:c.now}}};
 }
 if(w.active?.day===day)throw Error("Stop the active timer before changing its times.");
 if(JSON.stringify(w.entries[day]??null)!==JSON.stringify(c.expected))throw Error("The workout time changed in another view. Reopen it before editing.");
 manualWorkoutSeconds(c.start,c.end,c.nextDay);
 return {...w,entries:{...w.entries,[day]:{kind:"manual",start:c.start,end:c.end,nextDay:c.nextDay}}};
}
export async function saveWorkoutClock(store:Store,scope:string,day:string,change:Change){
 const key=workoutClockKey(scope);
 const write=async()=>{
  const previous=readWorkoutClock(await store.getItem(key));
  const result=applyWorkoutClock(previous,day,change);
  if(result===previous)return result;
  const raw=JSON.stringify(result);readWorkoutClock(raw);await store.setItem(key,raw);
  if(typeof window!=="undefined")window.dispatchEvent(new CustomEvent("pulsepilot-workout-clock",{detail:key}));
  return result;
 };
 const next=(writes.get(key)??Promise.resolve()).catch(()=>{}).then(async()=>typeof navigator!=="undefined"&&navigator.locks?await navigator.locks.request(key,write):await write());
 writes.set(key,next);
 try{return await next;}finally{if(writes.get(key)===next)writes.delete(key);}
}

export async function autoStartWorkoutClock(store:Store,scope:string,day:string,today:()=>string,now=Date.now()){
 if(day!==today())return;
 // Preference, active timer, and already-saved duration are rechecked inside the clock lock.
 await saveWorkoutClock(store,scope,day,{type:"auto",now,today});
}
