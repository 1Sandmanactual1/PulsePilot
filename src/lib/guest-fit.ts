export const guestFitKey="pulsepilot.fit-activities.v1.guest";
const bytes=4_000_000;
export type FitActivity={key:string;sport:string;utcStart:string;date:string;offsetMinutes:number|null;seconds:number;meters:number|null};
const valid=(a:FitActivity)=>a&&typeof a.key==="string"&&typeof a.sport==="string"&&/^[A-Za-z][A-Za-z0-9_]{0,47}$/.test(a.sport)&&typeof a.utcStart==="string"&&typeof a.date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(a.date)&&(a.offsetMinutes===null||Number.isInteger(a.offsetMinutes)&&Math.abs(a.offsetMinutes)<=840)&&Number.isFinite(a.seconds)&&a.seconds>0&&(a.meters===null||Number.isFinite(a.meters)&&a.meters>=0);
const whitelist=({key,sport,utcStart,date,offsetMinutes,seconds,meters}:FitActivity):FitActivity=>({key,sport,utcStart,date,offsetMinutes,seconds,meters});
export async function previewGuestFit(file:File):Promise<FitActivity[]>{
 if(!/\.fit$/i.test(file.name)||!file.size||file.size>bytes)throw Error("Choose a completed .fit activity up to 4 MB.");
 const buffer=await file.arrayBuffer();
 const worker=new Worker("/fit-activity-v1/fit-worker.mjs",{type:"module"});
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>finish(undefined,"FIT preview timed out. Nothing was saved."),10000);
  function finish(rows?:FitActivity[],msg?:string){clearTimeout(timer);worker.terminate();rows?resolve(rows):reject(Error(msg||"FIT could not be read."));}
  worker.onmessage=({data})=>data?.ok===true&&Array.isArray(data.rows)&&data.rows.length>0&&data.rows.length<=32&&data.rows.every(valid)?finish(data.rows.map(whitelist)):finish(undefined,data?.message);
  worker.onerror=()=>finish(undefined,"The local FIT reader could not start.");
  worker.onmessageerror=()=>finish(undefined,"The local FIT preview could not be read.");
  worker.postMessage({buffer},[buffer]);
 });
}
export function readGuestFit(raw:string|null):FitActivity[]{
 if(raw===null)return [];
 const rows=JSON.parse(raw);
 if(!Array.isArray(rows)||!rows.every(valid)||new Set(rows.map(x=>x.key)).size!==rows.length)throw Error("FIT history could not be read.");
 return rows.map(whitelist);
}
export function planGuestFit(rows:FitActivity[],prior:FitActivity[]){
 const old=new Map(prior.map(r=>[r.key,r]));
 const added:FitActivity[]=[];let repeats=0,conflicts=0;
 for(const row of rows){
  const seen=old.get(row.key);
  if(!seen){added.push(row);old.set(row.key,row);}
  else if(seen.seconds===row.seconds&&seen.meters===row.meters)repeats++;
  else conflicts++;
 }
 return{added,repeats,conflicts};
}
