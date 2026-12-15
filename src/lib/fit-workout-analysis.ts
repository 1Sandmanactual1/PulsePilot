import type {BrowseSet} from "./workout-browse";
/** Report recorded workout days and measured sets; plans and summary receipts are not performed sets. */
export type AnalysisFilter={category?:string;exercise?:string};
export type AnalysisBucket={period:string;workouts:number;sets:number;strengthSets:number;timedSets:number;volumeLb:number;volumeKg:number};
export type AnalysisPeriod="year"|"month"|"week";
type Group=AnalysisBucket&{days:Set<string>};
const key=(s:string)=>s.trim().normalize("NFKC").toLowerCase();
const dayRe=/^\d{4}-\d{2}-\d{2}$/;
function periodKey(day:string,period:AnalysisPeriod){
 if(period==="month")return day.slice(0,7);
 if(period==="year")return day.slice(0,4);
 const d=new Date(day+"T12:00:00Z");d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));
 return d.toISOString().slice(0,10); // Monday, stable across locale, timezone, and DST.
}
function measure(r:BrowseSet){
 if(r.unit&&(r.unit==="lb"||r.unit==="kg")&&typeof r.weight==="number"&&Number.isFinite(r.weight)&&r.weight>=0&&
  typeof r.reps==="number"&&Number.isSafeInteger(r.reps)&&r.reps>0)return {type:"strength" as const,total:r.weight*r.reps,unit:r.unit};
 if(typeof r.seconds==="number"&&Number.isFinite(r.seconds)&&r.seconds>0)return {type:"time" as const};
 return null;
}
export function buildWorkoutAnalysis(rows:readonly BrowseSet[],period:AnalysisPeriod,filter:AnalysisFilter={}):AnalysisBucket[]{
 const groups=new Map<string,Group>(),seen=new Set<string>();
 for(const r of rows){
  if(r.completed===false||!dayRe.test(r.date)||!Number.isFinite(Date.parse(r.date+"T12:00:00Z"))||
    new Date(r.date+"T12:00:00Z").toISOString().slice(0,10)!==r.date||!r.name.trim()||
    filter.category&&key(r.category??"Uncategorized")!==key(filter.category)||
    filter.exercise&&key(r.name)!==key(filter.exercise))continue;
  const id=r.nativeStrengthId!==undefined?"native:"+r.nativeStrengthId:r.historySetId!==undefined?r.historySetKind+":"+r.historySetId:null;
  // Only deduplicate an exact stable source identity, never two similar-looking intentional sets.
  if(id&&!r.summaryOnly){
   const tag=r.date+"\u001f"+key(r.name)+"\u001f"+id;
   if(seen.has(tag))continue;seen.add(tag);
  }
  const at=periodKey(r.date,period);
  const group=groups.get(at)??{period:at,days:new Set<string>(),workouts:0,sets:0,strengthSets:0,timedSets:0,volumeLb:0,volumeKg:0};
  group.days.add(r.date);
  const m=r.summaryOnly?null:measure(r);
  if(m?.type==="strength"){
    group.sets++;group.strengthSets++;
    if(m.unit==="lb")group.volumeLb+=m.total;else group.volumeKg+=m.total;
  }else if(m?.type==="time"){
    group.sets++;group.timedSets++;
  }
  groups.set(at,group);
 }
 return [...groups.values()].map(({days,...r})=>({...r,workouts:days.size})).sort((a,b)=>a.period.localeCompare(b.period));
}
export const volumeIn=(r:AnalysisBucket,unit:"kg"|"lb")=>unit==="kg"?r.volumeKg+r.volumeLb*.45359237:r.volumeLb+r.volumeKg/.45359237;
