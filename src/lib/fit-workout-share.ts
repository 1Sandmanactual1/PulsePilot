import type {BrowseSet} from "./workout-browse";
import {historyMeasurementKind} from "./fit-history-details";
export type ShareRow={id:string;index:number;measure:string;volume?:number;unit?:"lb"|"kg"};
export type ShareGroup={id:string;name:string;sets:ShareRow[]};
export type ShareOptions={totalSets:boolean;totalVolume:boolean};
const show=new Intl.NumberFormat("en-US",{maximumFractionDigits:2});
const short=(v:number)=>show.format(v);
export function workoutShareGroups(rows:readonly BrowseSet[],day:string):ShareGroup[]{
 const groups=new Map<string,ShareGroup>();
 for(const row of rows){
  if(row.date!==day||row.completed===false||row.summaryOnly||!row.name.trim())continue;
  const kind=historyMeasurementKind(row);
  if(!kind)continue;
  const name=row.name.trim(),id=name.normalize("NFKC").toLocaleLowerCase("en-US");
  const g=groups.get(id)??{id,name,sets:[]};
  const index=g.sets.length+1;
  let out:ShareRow;
  if(kind==="strength")out={id:JSON.stringify([id,index]),index,measure:`${short(row.weight!)} ${row.unit} × ${row.reps} reps`,volume:row.weight!*row.reps!,unit:row.unit};
  else{
   const mins=Math.floor(row.seconds!/60),secs=String(row.seconds!%60).padStart(2,"0");
   out={id:JSON.stringify([id,index]),index,measure:kind==="distance-time"?`${short(row.meters!/1000)} km · ${mins}:${secs}`:`${mins}:${secs}`};
  }
  g.sets.push(out);groups.set(id,g);
 }
 return [...groups.values()];
}
export function renderWorkoutShare(date:string,groups:readonly ShareGroup[],selected:ReadonlySet<string>,options:ShareOptions){
 let count=0,kg=0,lb=0,hasKg=false,hasLb=false;
 const blocks=groups.flatMap(g=>{
  const sets=g.sets.filter(s=>selected.has(s.id));
  if(!sets.length)return [];
  for(const s of sets){
   count++;
   if(s.unit==="kg"){kg+=s.volume??0;hasKg=true;}
   else if(s.unit==="lb"){lb+=s.volume??0;hasLb=true;}
  }
  return [[g.name,...sets.map(s=>`${s.index}. ${s.measure}`)].join("\n")];
 });
 if(!count)return "";
 if(options.totalSets)blocks.push(`Total sets: ${count}`);
 if(options.totalVolume&&(hasKg||hasLb))blocks.push("Total workout volume: "+[hasLb?`${short(lb)} lb`:null,hasKg?`${short(kg)} kg`:null].filter(Boolean).join(" + "));
 return [date,...blocks].join("\n\n");
}
