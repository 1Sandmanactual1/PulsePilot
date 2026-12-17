import {historyMeasurementKind} from "./fit-history-details";
import {civilDate,type BrowseSet} from "./workout-browse";
import type {TimedSet,TimedMode} from "./fit-timed-sets";
type CopyMode=TimedMode|"strength";

export function plausibleHistoryCopy(row:BrowseSet,targetDate:string,mode:CopyMode){
 return civilDate(row.date)&&row.date!==targetDate&&row.completed===true&&
  !!row.historySetId&&!row.source&&row.nativeStrengthId===undefined&&
  row.historySetKind===(mode==="strength"?"strength":"timed")&&historyMeasurementKind(row)===mode;
}
export function matchesTimedCopy(set:TimedSet|undefined,row:BrowseSet){
 return !!set&&set.complete&&set.id===row.historySetId&&set.seconds===row.seconds&&set.meters===row.meters&&set.note===row.detail;
}
export function validHistoryCopyBatch(rows:readonly BrowseSet[],eligible:(r:BrowseSet)=>boolean){
 return rows.length>0&&rows.length<=300&&rows.every(r=>r.date===rows[0].date&&eligible(r))&&
  new Set(rows.map(r=>r.historySetId)).size===rows.length;
}

// Existing layout writers already hold this lock on web. Hold it while the
// existing ledger writer rechecks source/destination and appends the batch.
export async function withHistoryCopyLayoutFence<T>(key:string,run:()=>Promise<T>):Promise<T>{
 const locks=typeof navigator==="undefined"?undefined:navigator.locks;
 return await (locks?locks.request(key,run):run());
}
