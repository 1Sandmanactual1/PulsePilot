import type {BrowseSet} from "./workout-browse";

type RecordMark="PR"|"Tied PR";
type ActualSet=BrowseSet & {unit:"lb"|"kg";weight:number;reps:number};

function isActualManualSet(row:BrowseSet):row is ActualSet {
 return row.completed===true&&row.historySetKind==="strength"&&!!row.historySetId&&!row.source&&
  !row.summaryOnly&&row.nativeStrengthId===undefined&&(row.unit==="lb"||row.unit==="kg")&&
  typeof row.weight==="number"&&Number.isFinite(row.weight)&&row.weight>=0&&
  typeof row.reps==="number"&&Number.isSafeInteger(row.reps)&&row.reps>0;
}

// Input is the exact selected manual exercise's verified history. Like
// Actual Records, evaluate logged loads per repetition count and unit.
export function historyPersonalRecords(rows:readonly BrowseSet[]):Map<BrowseSet,RecordMark> {
 const units=new Map<ActualSet["unit"],Map<number,{weight:number;sets:ActualSet[]}>>();
 for(const row of rows) {
  if(!isActualManualSet(row))continue;
  const reps=units.get(row.unit)??new Map<number,{weight:number;sets:ActualSet[]}>();
  units.set(row.unit,reps);
  const best=reps.get(row.reps);
  if(!best||row.weight>best.weight)reps.set(row.reps,{weight:row.weight,sets:[row]});
  else if(row.weight===best.weight)best.sets.push(row);
 }
 const marks=new Map<BrowseSet,RecordMark>();
 for(const reps of units.values()) {
  let highestHigherRepWeight=-Infinity;
  for(const [,record] of [...reps].sort(([a],[b])=>b-a)) {
   // An equal/heavier higher-rep set supersedes this lower-rep record.
   // Don't attach a badge to a rep count that wasn't actually logged.
   if(record.weight>highestHigherRepWeight) {
    for(const row of record.sets)marks.set(row,record.sets.length===1?"PR":"Tied PR");
   }
   highestHigherRepWeight=Math.max(highestHigherRepWeight,record.weight);
  }
 }
 return marks;
}
