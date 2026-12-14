export const GARMIN_TCX_V2="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2";
export const TCX_BYTES=4_000_000;
export const guestTcxKey="pulsepilot.tcx-activities.v1.guest";
export type TcxActivity={key:string;sport:"Running"|"Biking"|"Other";date:string;sourceTime:string;sourceOffset:string;seconds:number;meters:number|null;laps:number};
const date=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
function timestamp(raw:string) {
 const m=raw.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|[+-]\d{2}:\d{2})$/);
 if(!m||!date(m[1])||Number(m[2])>23||Number(m[3])>59||Number(m[4])>59)throw Error("Activities need a valid timestamp with UTC or an explicit offset.");
 const offset=m[6];
 if(offset!=="Z"&&(offset==="-00:00"||+offset.slice(1,3)>14||+offset.slice(4)>59||(+offset.slice(1,3)===14&&+offset.slice(4)>0)))throw Error("The activity timezone offset is missing or invalid.");
 const epoch=Date.parse(raw);
 if(!Number.isFinite(epoch))throw Error("Invalid activity timestamp.");
 return {date:m[1],sourceTime:raw,sourceOffset:offset,epoch};
}
function names(s:Element,local:string) {return Array.from(s.children).filter(e=>e.namespaceURI===GARMIN_TCX_V2&&e.localName===local);}
function text(e:Element,k:string,optional=false) {
 const nodes=names(e,k);
 if(!nodes.length&&optional)return null;
 if(nodes.length!==1||nodes[0].children.length)throw Error("Activity has a missing or ambiguous "+k+".");
 const v=nodes[0].textContent?.trim();
 if(!v||v.length>100)throw Error("Invalid "+k+" value.");
 return v;
}
function number(raw:string,min:number,max:number) {
 if(!/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d{1,3})?$/.test(raw))throw Error("Invalid reported lap summary.");
 const n=Number(raw);
 if(!Number.isFinite(n)||n<min||n>max)throw Error("Reported lap summary is out of bounds.");
 return n;
}
export function parseGuestTcx(xml:string,now=Date.now()):TcxActivity[] {
 if(!xml||xml.length>TCX_BYTES||/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(xml)||/<\?(?!xml\s)/i.test(xml))throw Error("This TCX is too large or contains unsupported XML markup.");
 if(typeof DOMParser==="undefined")throw Error("Open this import in a browser.");
 const doc=new DOMParser().parseFromString(xml,"application/xml");
 const root=doc.documentElement;
 if(root?.localName!=="TrainingCenterDatabase"||root.namespaceURI!==GARMIN_TCX_V2||doc.doctype||doc.getElementsByTagName("parsererror").length||doc.getElementsByTagName("*").length>100000)
  throw Error("Choose a valid Garmin TCX v2 activity export.");
 if(names(root,"Workouts").some(e=>e.children.length)||names(root,"Courses").some(e=>e.children.length))
  throw Error("Planned workouts, courses and mixed plan files aren’t supported. Export completed activities only.");
 const bags=names(root,"Activities");
 const activities=bags.length===1?names(bags[0],"Activity"):[];
 if(!activities.length||activities.length>200||bags[0].children.length!==activities.length)throw Error("Choose an activity-only TCX export with 1–200 completed activities.");
 return activities.map(a=>{
  const sport=a.getAttribute("Sport");
  if(sport!=="Running"&&sport!=="Biking"&&sport!=="Other")throw Error("Unsupported TCX activity sport.");
  const start=timestamp(text(a,"Id")!);
  const laps=names(a,"Lap");
  if(!laps.length||laps.length>500)throw Error("A recorded activity needs lap summaries; planned workouts aren’t supported.");
  let seconds=0,meters=0,knownDistance=true;
  for(const lap of laps){
   const lapStart=timestamp(lap.getAttribute("StartTime")??"");
   const duration=number(text(lap,"TotalTimeSeconds")!,0,604800);
   if(lapStart.epoch+duration*1000>now)throw Error("This activity has a future lap or hasn’t finished yet.");
   seconds+=duration;
   const distance=text(lap,"DistanceMeters",true);
   if(distance===null)knownDistance=false;
   else meters+=number(distance,0,10_000_000);
  }
  if(start.epoch>now||seconds<=0||seconds>604800||meters>100_000_000)throw Error("A completed activity needs positive reported lap time and a past date.");
  return {key:sport+":"+new Date(start.epoch).toISOString(),sport,date:start.date,sourceTime:start.sourceTime,sourceOffset:start.sourceOffset,seconds,meters:knownDistance?meters:null,laps:laps.length};
 });
}
export function decodeGuestTcx(value:string|null):TcxActivity[]{
 if(value===null)return [];
 const x=JSON.parse(value);
 if(!Array.isArray(x)||!x.every(a=>a&&["Running","Biking","Other"].includes(a.sport)&&typeof a.key==="string"&&date(a.date)&&typeof a.sourceTime==="string"&&typeof a.sourceOffset==="string"&&Number.isFinite(a.seconds)&&a.seconds>0&&(a.meters===null||Number.isFinite(a.meters)&&a.meters>=0)&&Number.isInteger(a.laps)&&a.laps>0)||new Set(x.map(a=>a.key)).size!==x.length)
  throw Error("Existing TCX history could not be read. No data was changed.");
 return x.map(({key,sport,date,sourceTime,sourceOffset,seconds,meters,laps})=>({key,sport,date,sourceTime,sourceOffset,seconds,meters,laps}));
}
export function planGuestTcx(incoming:TcxActivity[],existing:TcxActivity[]){
 const prior=new Map(existing.map(a=>[a.key,a]));
 const adds:TcxActivity[]=[];let repeats=0,conflicts=0;
 for(const a of incoming){
  const old=prior.get(a.key);
  if(!old){adds.push(a);prior.set(a.key,a);}
  else if(old.seconds===a.seconds&&old.meters===a.meters&&old.laps===a.laps)repeats++;
  else conflicts++;
 }
 return {adds,repeats,conflicts};
}
