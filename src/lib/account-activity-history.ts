import {loadReportActivities} from "./exercise-report-import";
import {readGuestApple,guestAppleKey} from "@/lib/guest-apple";
import {readGuestFit,guestFitKey} from "@/lib/guest-fit";
import {decodeGuestTcx,guestTcxKey} from "@/lib/guest-tcx";
import {ownerAppStateKey} from "@/lib/owner-app-state-key";
import {appStorage} from "@/lib/storage";
import {validWorkoutDate} from "@/lib/account-training-days";

type Source="Apple Health"|"FIT"|"TCX"|"Exercise CSV";
type Activity={key:string;date:string;sport:string;seconds:number;meters:number|null;source:Source;timeBasis:string};

export function activityStorageKey(ownerId:string|undefined,guestKey:string){
  return ownerId===undefined?guestKey:ownerAppStateKey(ownerId,guestKey);
}

function formatFitOffset(m:number|null){
  if(m===null)return "UTC date (file had no local offset)";
  return "File date (UTC"+(m<0?"−":"+")+String(Math.floor(Math.abs(m)/60)).padStart(2,"0")+":"+String(Math.abs(m)%60).padStart(2,"0")+")";
}

export async function loadAccountActivities(ownerId:string):Promise<{rows:Activity[];incomplete:boolean}>{
  if(!ownerId)throw new Error("Missing workout history owner");
  return loadActivities(ownerId);
}

export async function loadGuestActivities(){return loadActivities(undefined);}

async function loadActivities(ownerId:string|undefined):Promise<{rows:Activity[];incomplete:boolean}>{
  const result=await Promise.allSettled([
    appStorage.getItem(activityStorageKey(ownerId,guestAppleKey)).then(readGuestApple).then(rows=>rows.map(r=>({...r,source:"Apple Health" as const,timeBasis:"File date (UTC"+r.sourceOffset+")"}))),
    appStorage.getItem(activityStorageKey(ownerId,guestFitKey)).then(readGuestFit).then(rows=>rows.map(r=>({...r,source:"FIT" as const,timeBasis:formatFitOffset(r.offsetMinutes)}))),
    appStorage.getItem(activityStorageKey(ownerId,guestTcxKey)).then(decodeGuestTcx).then(rows=>rows.map(r=>({...r,source:"TCX" as const,timeBasis:r.sourceOffset==="Z"?"UTC date":"File date (UTC"+r.sourceOffset+")"}))),
    loadReportActivities(ownerId).then(rows=>rows.map(r=>({...r,meters:null,source:"Exercise CSV" as const,timeBasis:"Date in the report"})))
  ]);
  return {
    incomplete:result.some(x=>x.status==="rejected"),
    rows:result.flatMap(x=>x.status==="fulfilled"?x.value.filter(r=>validWorkoutDate(r.date)).map(({key,date,sport,seconds,meters,source,timeBasis})=>({key:source+":"+key,date,sport,seconds,meters,source,timeBasis})):[])
  };
}

const number=new Intl.NumberFormat(undefined,{maximumFractionDigits:2});
export function activityDescription(row:Activity){
  const sport=row.sport.replace(/([a-z])([A-Z])/g,"$1 $2").replace(/_/g," ");
  const clock=row.source==="FIT"?"timer time":row.source==="TCX"?"lap time":"reported duration";
  return `${sport} · ${number.format(row.seconds/60)} min ${clock} · ${row.meters===null?"Distance not reported":number.format(row.meters/1000)+" km"} · ${row.timeBasis}`;
}
