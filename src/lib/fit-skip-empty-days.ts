import {useCallback,useState} from "react";
import {useFocusEffect} from "expo-router";
import {workoutClockKey,readWorkoutClock,workoutTimeSeconds} from "./fit-workout-timer";
import {appStorage} from "./storage";
import {ownerAppStateKey} from "./owner-app-state-key";
import {civilDate} from "./workout-browse";
const empty:string[]=[];
type Snapshot={scope:string;state:"ready"|"incomplete";dates:string[]};
export function occupiedTrainingDates(dates:Iterable<string>){
 return [...new Set([...dates].filter(civilDate))].sort();
}
export function nearestOccupiedDate(dates:readonly string[],current:string,direction:-1|1,upper?:string){
 if(direction<0){
  for(let i=dates.length-1;i>=0;i--)if(dates[i]<current&&(!upper||dates[i]<=upper))return dates[i];
 }else for(const date of dates)if(date>current&&(!upper||date<=upper))return date;
 return undefined;
}
export function datedSetKeys<T>(entries:Record<string,readonly T[]>):string[]{
 return Object.entries(entries).flatMap(([key,sets])=>sets.length&&key.slice(10,12)==="::"?[key.slice(0,10)]:[]);
}
export function verifiedLegacyWorkoutDates(raw:string|null){
 if(raw===null)return [];
 const data=JSON.parse(raw);
 if(!Number.isSafeInteger(data?.totalSessions)||data.totalSessions<0||!Array.isArray(data.recentSessions))
  throw Error("Legacy workout dates could not be verified.");
 const dates=data.recentSessions.map((entry:{date?:unknown;exercises?:unknown})=>
  typeof entry?.date==="string"&&Array.isArray(entry.exercises)&&entry.exercises.some(exercise=>
   Number.isSafeInteger(exercise?.setCount)&&exercise.setCount>0)?entry.date:"");
 if(dates.some((date:string)=>!civilDate(date))||new Set(dates).size!==data.totalSessions||dates.length!==data.totalSessions)
  throw Error("This legacy summary does not identify every workout date.");
 return dates as string[];
}
/** Read date evidence only from the same two keys Training already uses for
 * timed workouts and signed-in legacy summaries, never an unowned fallback. */
export function useSkipEmptyExtraDates(scope:string,enabled:boolean){
 const [snapshot,setSnapshot]=useState<Snapshot|null>(null);
 useFocusEffect(useCallback(()=>{
  if(!enabled)return;
  const clockKey=workoutClockKey(scope);
  const summaryKey=scope==="guest"?null:ownerAppStateKey(scope.slice("account:".length),"pulsepilot.fitnotes-summary");
  let active=true,generation=0;
  const read=()=>{
   const request=++generation;setSnapshot(null);
   void Promise.all([
    appStorage.getItem(clockKey).then(readWorkoutClock),
    summaryKey?appStorage.getItem(summaryKey).then(verifiedLegacyWorkoutDates):Promise.resolve([]),
   ]).then(([clock,legacy])=>{
    if(active&&request===generation)setSnapshot({scope,state:"ready",dates:[...Object.entries(clock.entries)
      .flatMap(([date,time])=>workoutTimeSeconds(time)>0?[date]:[]),...legacy]});
   }).catch(()=>{if(active&&request===generation)setSnapshot({scope,state:"incomplete",dates:[]});});
  };
  const storage=(event:StorageEvent)=>{if(event.key===clockKey||(summaryKey&&event.key===summaryKey))read();};
  const clock=(event:Event)=>{if((event as CustomEvent).detail===clockKey)read();};
  read();
  if(typeof window!=="undefined"){window.addEventListener("storage",storage);window.addEventListener("pulsepilot-workout-clock",clock);}
  return()=>{
   active=false;
   if(typeof window!=="undefined"){window.removeEventListener("storage",storage);window.removeEventListener("pulsepilot-workout-clock",clock);}
  };
 },[scope,enabled]));
 const current=enabled&&snapshot?.scope===scope?snapshot:null;
 return {state:current?.state??"loading",dates:current?.dates??empty};
}
export function skipDayNotice(status:"loading"|"incomplete"|"ready",previous:string|undefined,next:string|undefined){
 if(status==="loading")return "Checking workout dates. You can still choose a date from Calendar.";
 if(status==="incomplete")return "Some workout dates couldn’t be verified. Use Calendar or turn off Skip empty dates.";
 if(!previous&&!next)return "No other workout dates found. Use Calendar to choose any date.";
 if(!previous)return "No earlier workout dates. Use Calendar to choose any date.";
 if(!next)return "No later workout dates. Use Calendar to choose any date.";
 return null;
}
