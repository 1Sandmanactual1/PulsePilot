export const guestAppleKey="pulsepilot.apple-workouts.v1.guest";
export const appleBytes=12_000_000;
export type AppleWorkout={key:string;sport:string;date:string;sourceTime:string;sourceOffset:string;seconds:number;meters:number|null};
function cleanDocument(raw:string){
 if(raw.length>appleBytes||/<!\s*ENTITY\b|<\?xml-stylesheet|<!\[\s*INCLUDE|<!\[\s*IGNORE/i.test(raw)) throw Error("Unsupported Apple XML or size.");
 const start=/<!DOCTYPE\b/i.exec(raw);
 if(!start)return raw;
 const prefix=raw.slice(0,start.index);
 if(!/^\s*(?:<\?xml[^?]*\?>\s*)?$/.test(prefix))throw Error("Unexpected Apple XML declaration.");
 const tail=raw.slice(start.index);
 const match=/^<!DOCTYPE\s+HealthData\s*\[([\s\S]*?)\]\s*>/.exec(tail);
 if(!match||match[1].length>200000||/[%&]|\b(?:SYSTEM|PUBLIC|ENTITY|NOTATION)\b/i.test(match[1]))throw Error("External or expandable XML declarations are not supported.");
 const declarations=match[1].replace(/<!--[\s\S]*?-->/g,"").trim();
 if(!/^(?:\s*<!(?:ELEMENT|ATTLIST)\s+[A-Za-z0-9_.,()|?*+\s#'":-]+>)*\s*$/.test(declarations))throw Error("Unsupported XML declaration.");
 const rest=tail.slice(match[0].length);
 if(/<!DOCTYPE\b/i.test(rest))throw Error("Multiple document declarations are not supported.");
 return prefix+rest;
}
function timestamp(v:string){
 const m=/^(\d{4}-\d{2}-\d{2}) (\d{2}):(\d{2}):(\d{2}) ([+-])(\d{2})(\d{2})$/.exec(v);
 if(!m||+m[2]>23||+m[3]>59||+m[4]>59||+m[6]>14||+m[7]>59||(+m[6]===14&&+m[7]>0)||(m[5]==="-"&&m[6]==="00"&&m[7]==="00"))throw Error("Workout timestamps require an explicit, valid source offset.");
 const dt=Date.parse(m[1]+"T00:00:00Z"),offset=m[5]+m[6]+":"+m[7];
 if(!Number.isFinite(dt)||new Date(dt).toISOString().slice(0,10)!==m[1])throw Error("Invalid Apple workout day.");
 const iso=m[1]+"T"+m[2]+":"+m[3]+":"+m[4]+offset;
 return {sourceTime:iso,sourceOffset:offset,date:m[1],epoch:Date.parse(iso)};
}
function numeric(v:string,max:number){
 if(!/^\d+(?:\.\d+)?$/.test(v)||!Number.isFinite(+v)||+v>max) throw Error("Invalid Apple workout summary value.");
 return +v;
}
function distance(v:string,unit:string){
 const factors:Record<string,number>={m:1,km:1000,mi:1609.344,yd:0.9144,ft:0.3048};
 if(!Object.prototype.hasOwnProperty.call(factors,unit))throw Error("Unsupported Apple workout distance unit.");
 return numeric(v,100_000_000)*factors[unit];
}
const statsForSport:Record<string,string>={
 Running:"DistanceWalkingRunning",Walking:"DistanceWalkingRunning",Hiking:"DistanceWalkingRunning",
 Cycling:"DistanceCycling",Swimming:"DistanceSwimming",WheelchairWalkPace:"DistanceWheelchair",WheelchairRunPace:"DistanceWheelchair"
};
export function parseGuestApple(raw:string,now=Date.now()):AppleWorkout[]{
 const xml=cleanDocument(raw);
 if(/<\?(?!xml\s)/i.test(xml))throw Error("Unsupported XML processing instruction.");
 const doc=new DOMParser().parseFromString(xml,"application/xml");
 if(doc.doctype||doc.documentElement?.localName!=="HealthData"||doc.documentElement.namespaceURI||doc.getElementsByTagName("parsererror").length||doc.getElementsByTagName("*").length>200000)
  throw Error("Choose valid Apple Health export.xml.");
 const workout=Array.from(doc.documentElement.children).filter(e=>e.localName==="Workout"&&!e.namespaceURI);
 if(!workout.length||workout.length>25000)throw Error("No completed Apple workouts found, or too many workout rows.");
 return workout.map(e=>{
  const get=(n:string)=>e.getAttribute(n)??"";
  const match=/^HKWorkoutActivityType([A-Za-z][A-Za-z0-9]{0,70})$/.exec(get("workoutActivityType"));
  if(!match)throw Error("Invalid Apple workout activity type.");
  const sport=match[1],a=timestamp(get("startDate")),b=timestamp(get("endDate"));
  const scale=new Map([["s",1],["sec",1],["min",60],["hr",3600],["h",3600]]).get(get("durationUnit"));
  if(!scale)throw Error("Unsupported Apple workout duration unit.");
  const seconds=numeric(get("duration"),604800)*scale;
  if(b.epoch>now||b.epoch<=a.epoch||seconds<=0||seconds>604800||seconds>(b.epoch-a.epoch)/1000+2)throw Error("Workout end time and reported duration are inconsistent or not completed.");
  const legacy=e.hasAttribute("totalDistance")||e.hasAttribute("totalDistanceUnit")?distance(get("totalDistance"),get("totalDistanceUnit")):null;
  const statName=statsForSport[sport];
  const stat=Array.from(e.children).filter(c=>statName&&!c.namespaceURI&&c.localName==="WorkoutStatistics"&&c.getAttribute("type")==="HKQuantityTypeIdentifier"+statName&&c.hasAttribute("sum"));
  if(stat.length>1)throw Error("Ambiguous duplicate Apple workout distance statistics.");
  const reported=stat.length?distance(stat[0].getAttribute("sum")??"",stat[0].getAttribute("unit")??""):null;
  if(legacy!==null&&reported!==null&&Math.abs(legacy-reported)>1)throw Error("Apple workout distance summaries conflict.");
  const meters=legacy??reported;
  return {key:sport+":"+new Date(a.epoch).toISOString(),sport,date:a.date,sourceTime:a.sourceTime,sourceOffset:a.sourceOffset,seconds,meters};
 });
}
export function readGuestApple(raw:string|null):AppleWorkout[]{
 if(raw===null)return [];
 const rows=JSON.parse(raw);
 if(!Array.isArray(rows)||!rows.every(a=>a&&typeof a.key==="string"&&typeof a.sport==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(a.date)&&typeof a.sourceTime==="string"&&typeof a.sourceOffset==="string"&&Number.isFinite(a.seconds)&&a.seconds>0&&(a.meters===null||Number.isFinite(a.meters)&&a.meters>=0))||new Set(rows.map(r=>r.key)).size!==rows.length)throw Error("Apple workout history could not be read.");
 return rows.map(({key,sport,date,sourceTime,sourceOffset,seconds,meters})=>({key,sport,date,sourceTime,sourceOffset,seconds,meters}));
}
export function planGuestApple(rows:AppleWorkout[],prior:AppleWorkout[]){
 const seen=new Map(prior.map(r=>[r.key,r]));const added:AppleWorkout[]=[];let repeats=0,conflicts=0;
 for(const r of rows){const before=seen.get(r.key);
  if(!before){added.push(r);seen.set(r.key,r);}
  else if(before.seconds===r.seconds&&before.meters===r.meters)repeats++;
  else conflicts++;
 }
 return {added,repeats,conflicts};
}
