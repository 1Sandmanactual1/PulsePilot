import {civilDate,exerciseKey,indexWorkouts,type BrowseDay,type BrowseSet} from "./workout-browse";

export type ManualHistoryIdentity={id:string;name:string;matches:(row:BrowseSet)=>boolean};
export function manualStrengthEvidence(row:BrowseSet){
 return row.historySetKind==="strength"&&!!row.historySetId&&row.completed===true&&
  !row.source&&!row.summaryOnly&&row.nativeStrengthId===undefined;
}

export function splitManualHistory(rows:readonly BrowseSet[],scope:ManualHistoryIdentity){
 const key=exerciseKey(scope.name);
 const verified:BrowseSet[]=[];
 const unmatched=new Map<string,BrowseSet[]>();
 let otherCount=0;
 for(const row of rows){
  if(!civilDate(row.date)||exerciseKey(row.name)!==key||row.completed===false)continue;
  if(manualStrengthEvidence(row)&&scope.matches(row)){
   verified.push(row);continue;
  }
  if(!unmatched.has(row.date))unmatched.set(row.date,[]);
  unmatched.get(row.date)!.push(row);otherCount++;
 }
 const other:BrowseDay[]=Array.from(unmatched,([date,items])=>({date,exercises:[{
  key,name:scope.name,category:"Unverified exercise identity",items
 }]})).sort((a,b)=>b.date.localeCompare(a.date));
 return {verified:indexWorkouts(verified),other,otherCount};
}

export function unmatchedHistorySource(row:BrowseSet){
 const source=(row.source==="Imported backup"?"Imported workout":row.source)??(row.summaryOnly?"Workout summary":row.exerciseIdentity?"Manual exercise record":"Older or unverified record");
 return row.category?source+" · "+row.category:source;
}
