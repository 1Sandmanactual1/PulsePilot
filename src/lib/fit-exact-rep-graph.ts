import { manualStrengthEvidence, type ManualHistoryIdentity } from "./fit-manual-history-view";
import { civilDate, type BrowseSet } from "./workout-browse";

type Day={date:string;exercise:{items:BrowseSet[]}};

/** Only the exact owner-ledger proof may supply data to this metric. */
export function verifiedRepGraphDays(days:Day[],proof:ManualHistoryIdentity,through:string):Day[] {
  return days.flatMap(day=>{
    if(!civilDate(day.date)||day.date>through)return [];
    const items=day.exercise.items.filter(row=>row.date===day.date&&row.name===proof.name&&row.exerciseIdentity===proof.id&&
      manualStrengthEvidence(row)&&!row.historySetId?.startsWith("fitnotes:")&&
      row.category!=="Cardio"&&row.seconds===undefined&&row.meters===undefined&&
      (row.unit==="lb"||row.unit==="kg")&&typeof row.weight==="number"&&Number.isFinite(row.weight)&&row.weight>=0&&
      typeof row.reps==="number"&&Number.isSafeInteger(row.reps)&&row.reps>=1);
    return items.length?[{...day,exercise:{...day.exercise,items}}]:[];
  });
}

export function exactRepGraphWeight(rows:BrowseSet[],unit:"lb"|"kg",reps:number|null) {
  let highest:number|null=null;
  if(reps===null)return highest;
  for(const row of rows)if(row.unit===unit&&row.reps===reps&&typeof row.weight==="number"&&
    (highest===null||row.weight>highest))highest=row.weight;
  return highest;
}
