import {civilDate,exerciseKey,type BrowseSet} from "./workout-browse";

export type CalendarExerciseFilter={
 identity:string;
 minWeight?:{amount:number;unit:"lb"|"kg"};
 minReps?:number;
};
export type CalendarExerciseChoice={identity:string;name:string;category:string;strength:boolean;lastDate:string};
const knownIdentity=(id:string|undefined):id is string=>typeof id==="string"&&/^[\w-]{1,120}$/.test(id);
const inRange=(n:number|undefined,max=100000):n is number=>n!==undefined&&Number.isFinite(n)&&n>=0&&n<=max;
const validReps=(n:number|undefined):n is number=>inRange(n)&&Number.isSafeInteger(n)&&n>0;
const measuredStrength=(row:BrowseSet)=>row.historySetKind==="strength"&&row.category?.trim().toLowerCase()!=="cardio"&&
 row.seconds===undefined&&row.meters===undefined&&(row.unit==="lb"||row.unit==="kg")&&inRange(row.weight)&&validReps(row.reps);
const verifiedEntry=(row:BrowseSet)=>row.completed===true&&!row.summaryOnly&&knownIdentity(row.exerciseIdentity)&&civilDate(row.date)&&
 !!row.name.trim()&&(measuredStrength(row)||(row.historySetKind==="timed"&&inRange(row.seconds,8_000_000)));

export function calendarExerciseChoices(rows:readonly BrowseSet[]):CalendarExerciseChoice[]{
 const choices=new Map<string,CalendarExerciseChoice>();
 for(const row of rows){
  if(!verifiedEntry(row))continue;
  const id=row.exerciseIdentity!;
  const prior=choices.get(id);
  if(prior){prior.strength ||= measuredStrength(row);if(row.date>prior.lastDate)prior.lastDate=row.date;continue;}
  choices.set(id,{identity:id,name:row.name.trim(),category:row.category?.trim()||"Uncategorized",strength:measuredStrength(row),lastDate:row.date});
 }
 return [...choices.values()].sort((a,b)=>a.name.localeCompare(b.name)||a.category.localeCompare(b.category)||a.identity.localeCompare(b.identity));
}

export function calendarExactExerciseDays(rows:readonly BrowseSet[],filter:CalendarExerciseFilter){
 const hits=new Set<string>();
 const kg=(amount:number,unit:"lb"|"kg")=>unit==="lb"?amount*0.45359237:amount;
 for(const row of rows){
  if(row.exerciseIdentity!==filter.identity||!verifiedEntry(row))continue;
  if(filter.minWeight!==undefined||filter.minReps!==undefined){
   if(!measuredStrength(row))continue;
   if(filter.minReps!==undefined&&row.reps!<filter.minReps)continue;
   if(filter.minWeight){
    const actual=kg(row.weight!,row.unit!),target=kg(filter.minWeight.amount,filter.minWeight.unit);
    // Only allow a machine-precision difference at an otherwise equal boundary.
    if(actual+4*Number.EPSILON*Math.max(Math.abs(actual),Math.abs(target))<target)continue;
   }
  }
  hits.add(row.date);
 }
 return hits;
}

export function parseCalendarExerciseFilter(choice:CalendarExerciseChoice|undefined,weight:string,unit:"lb"|"kg",reps:string):CalendarExerciseFilter|null{
 if(!choice)return null;
 const w=weight.trim(),r=reps.trim();
 if(!choice.strength&&(w||r))return null;
 const amount=w?Number(w):undefined,minReps=r?Number(r):undefined;
 if(w&&(!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(w)||!inRange(amount)))return null;
 if(r&&(!/^\d+$/.test(r)||!validReps(minReps)))return null;
 return {identity:choice.identity,...(amount!==undefined?{minWeight:{amount,unit}}:{}),...(minReps!==undefined?{minReps}:{})};
}

export const exactCalendarChoiceSearch=(choice:CalendarExerciseChoice,query:string)=>
 exerciseKey(choice.name+" "+choice.category).includes(exerciseKey(query));
