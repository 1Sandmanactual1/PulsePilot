import { civilDate, type BrowseSet } from "./workout-browse";

export type FitSelectableMax = { date:string; unit:"lb"|"kg"; weight:number; reps:number };

/** Read-only actual personal records, separated by exact reps and logged unit. */
export function fitSelectableMax(rows:readonly BrowseSet[], exercise:{id:string;name:string}, through:string):FitSelectableMax[] {
  if (!exercise.id||!civilDate(through)) return [];
  const best=new Map<string,FitSelectableMax>();
  for (const row of rows) {
    const {date,weight,reps,unit}=row;
    if (row.exerciseIdentity!==exercise.id||row.name!==exercise.name||!civilDate(date)||date>through||
        row.completed!==true||row.historySetKind!=="strength"||!row.historySetId||row.source||row.summaryOnly||
        row.historySetId.startsWith("fitnotes:")||row.nativeStrengthId!==undefined||row.seconds!==undefined||row.meters!==undefined||row.category==="Cardio"||
        (unit!=="lb"&&unit!=="kg")||typeof weight!=="number"||!Number.isFinite(weight)||weight<=0||weight>100000||
        !/^\d{1,6}(?:\.\d{1,3})?$/.test(String(weight))||typeof reps!=="number"||!Number.isSafeInteger(reps)||reps<1) continue;
    const key=unit+":"+reps, prior=best.get(key);
    if (!prior||weight>prior.weight||(weight===prior.weight&&date<prior.date)) best.set(key,{date,weight,reps,unit});
  }
  return [...best.values()].sort((a,b)=>a.reps-b.reps||a.unit.localeCompare(b.unit));
}
