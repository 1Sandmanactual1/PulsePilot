import type {DistanceUnit} from "./fit-timed-sets";
import type {BrowseSet} from "./workout-browse";

type Metric = {label:string;value:number;unit:string};
const positive=(value:number|undefined):value is number=>typeof value==="number"&&Number.isFinite(value)&&value>0;
const weight=(value:number|undefined):value is number=>value===0||positive(value);
const durationMetric=(value:number):Metric=>({label:"Duration",value,unit:"s"});
type DistanceDisplay={unit:DistanceUnit;metersPerUnit:number};
const metricDistance:DistanceDisplay={unit:"km",metersPerUnit:1000};
const distanceMetric=(value:number,{unit,metersPerUnit}:DistanceDisplay):Metric=>({label:"Distance",value:value/metersPerUnit,unit});

export function singleSetDetails(set:BrowseSet,display:DistanceDisplay=metricDistance):Metric[]{
 if(set.summaryOnly)return [];
 const stats:Metric[]=[];
 if(weight(set.weight)&&set.unit&&positive(set.reps)){
  const unit=set.unit;
  stats.push({label:"Set Volume",value:set.weight*set.reps,unit});
  if(set.weight>0&&set.reps<=12)
   stats.unshift({label:"Estimated 1RM",value:set.reps===1?set.weight:set.weight*36/(37-set.reps),unit});
 }
 if(positive(set.meters)&&positive(set.seconds)){
  stats.push({label:"Speed",value:(set.meters/display.metersPerUnit)/(set.seconds/3600),unit:display.unit==="mi"?"mph":"km/h"});
  stats.push({label:"Pace",value:set.seconds/(set.meters/display.metersPerUnit),unit:"s/"+display.unit});
 }else if(positive(set.seconds))stats.push(durationMetric(set.seconds));
 else if(positive(set.meters))stats.push(distanceMetric(set.meters,display));
 return stats;
}

export function workoutSetDetails(rows:readonly BrowseSet[],display:DistanceDisplay=metricDistance):Metric[]{
 const completed=rows.filter(row=>!row.summaryOnly&&row.completed!==false);
 const values=(field:"reps"|"meters"|"seconds")=>completed.flatMap(row=>positive(row[field])?[row[field]]:[]);
 const sum=(values:number[])=>values.reduce((a,b)=>a+b,0);
 const stats:Metric[]=[];
 // Keep units separate for mixed exercise records; don't combine lb and kg as plain magnitudes.
 for(const unit of ["lb","kg"] as const){
  const volumes=completed.flatMap(row=>row.unit===unit&&weight(row.weight)&&positive(row.reps)?[row.weight*row.reps]:[]);
  if(volumes.length)stats.push({label:"Total Volume",value:sum(volumes),unit});
 }
 const reps=values("reps"),distance=values("meters"),duration=values("seconds");
 if(reps.length)stats.push({label:"Total Reps",value:sum(reps),unit:"reps"});
 if(distance.length)stats.push({...distanceMetric(sum(distance),display),label:"Total Distance"});
 if(duration.length)stats.push({...durationMetric(sum(duration)),label:"Total Duration"});
 return stats;
}

export function historyMeasurementKind(row:BrowseSet){
 if(row.summaryOnly||row.completed===false)return null;
 if(weight(row.weight)&&row.weight<=100000&&row.unit&&Number.isSafeInteger(row.reps)&&positive(row.reps)&&row.reps<=100000)return "strength" as const;
 // Do not convert an unverified imported distance (or an omitted distance for a distance-based workout) to zero.
 if(positive(row.seconds)&&Number.isSafeInteger(row.seconds)&&row.seconds<=604800){
  if(positive(row.meters)&&row.meters<=10000000)return "distance-time" as const;
  if(row.meters===undefined&&!row.detail?.includes("Distance not verified"))return "time-only" as const;
 }
 return null;
}
