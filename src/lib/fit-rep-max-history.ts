import type {BrowseSet} from "./workout-browse";

type Day={date:string;exercise:{items:readonly BrowseSet[]}};
export type FitRepMaxPoint={date:string;weight:number};

/** Actual per-rep records within the same date range and logged unit. */
export function fitRepMaxHistory(days:readonly Day[],reps:number,unit:"lb"|"kg",after:string,through:string):FitRepMaxPoint[]{
 if(!Number.isSafeInteger(reps)||reps<1)return [];
 const daily=new Map<string,number>();
 for(const day of days) {
  if(day.date<after||day.date>through)continue;
  for(const row of day.exercise.items) {
   if(row.date!==day.date||row.completed!==true||row.historySetKind!=="strength"||!row.historySetId||
     row.source||row.summaryOnly||row.nativeStrengthId!==undefined||row.unit!==unit||row.reps!==reps||
     typeof row.weight!=="number"||!Number.isFinite(row.weight)||row.weight<0)continue;
   const high=daily.get(day.date);
   if(high===undefined||row.weight>high)daily.set(day.date,row.weight);
  }
 }
 let high=-Infinity;
 const changes:FitRepMaxPoint[]=[];
 for(const [date,weight] of [...daily].sort(([a],[b])=>a.localeCompare(b))) {
  if(weight<=high)continue; // a later tie is not an increase
  changes.push({date,weight});high=weight;
 }
 return changes;
}
