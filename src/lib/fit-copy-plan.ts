import {historyMeasurementKind} from "./fit-history-details";
import type {BrowseSet} from "./workout-browse";

type CopyStrength={kind:"strength";weight:number;unit:"lb"|"kg";reps:number;note?:string;complete:false};
type CopyTimed={kind:"time-only"|"distance-time";seconds:number;meters?:number;note?:string;complete:false};
export type FitCopySet=CopyStrength|CopyTimed;
export type FitCopyExercise={key:string;name:string;category:string;sets:FitCopySet[]};
export type FitCopyPlan = {
 exercises:FitCopyExercise[];
 cannotCopy:{key:string;name:string;reason:"missing-details"|"mixed-exercise-type";count:number}[];
};
const normal=(name:string)=>name.trim().toLocaleLowerCase("en-US");

/** One source date, with original row order and no guessed measurements.
 * Keep distinct repeated sets; don't mistake identical weights or durations for duplicates.
 * Unsupported records remain explicit so the caller never reports a partial copy as the whole workout.
 */
export function makeFitCopyPlan(rows:readonly BrowseSet[],sourceDay:string,selectedKeys?:readonly string[]):FitCopyPlan{
 const selected=selectedKeys?new Set(selectedKeys):undefined;
 const groups=new Map<string,BrowseSet[]>();
 for(const row of rows){
  if(row.date!==sourceDay||row.completed===false||!row.name.trim())continue;
  const key=normal(row.name);
  if(selected&&!selected.has(key))continue;
  const found=groups.get(key);
  if(found)found.push(row);else groups.set(key,[row]);
 }
 const result:FitCopyPlan={exercises:[],cannotCopy:[]};
 for(const [key,group] of groups){
  const name=group[0].name;
  const measured=group.filter(r=>!r.summaryOnly);
  // An old summary of the same exercise is not an additional workout set.
  const actual=measured.length?measured:group;
  const types=actual.map(historyMeasurementKind);
  if(types.includes(null)){
   result.cannotCopy.push({key,name,reason:"missing-details",count:types.filter(t=>t===null).length});continue;
  }
  if(new Set(types).size!==1){
   result.cannotCopy.push({key,name,reason:"mixed-exercise-type",count:actual.length});continue;
  }
  const type=types[0]!;
  const sets=actual.map((row):CopyStrength|CopyTimed=>type==="strength"?
   {kind:type,weight:row.weight!,unit:row.unit!,reps:row.reps!,note:row.detail,complete:false}:
   {kind:type,seconds:row.seconds!,meters:row.meters,note:row.detail,complete:false});
  result.exercises.push({key,name,category:actual[0].category??"Uncategorized",sets});
 }
 return result;
}
