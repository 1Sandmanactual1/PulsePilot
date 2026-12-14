export const MAX_FIT_BYTES=4_000_000;
const epoch=Date.UTC(1989,11,31);
const past=(v,now)=>Number.isInteger(v)&&v>=0x10000000&&v<=0xfffffffe&&epoch+v*1000<=now;
const positive=(n,max)=>Number.isFinite(n)&&n>0&&n<=max;
export function checkStandaloneHeader(buffer){
 if(!(buffer instanceof ArrayBuffer)||buffer.byteLength<14||buffer.byteLength>MAX_FIT_BYTES)throw Error("Choose a Garmin activity FIT file up to 4 MB.");
 const dv=new DataView(buffer),size=dv.getUint8(0);
 if((size!==12&&size!==14)||dv.getUint32(8,false)!==0x2e464954||dv.getUint32(4,true)<1||
 size+dv.getUint32(4,true)+2!==buffer.byteLength)throw Error("This is not one complete standalone FIT file.");
}
export function summarizeFitActivity(messages,now=Date.now()){
 const ids=messages?.fileIdMesgs, ending=messages?.activityMesgs,sessions=messages?.sessionMesgs;
 if(ids?.length!==1||ids[0].type!=="activity"||ending?.length!==1||!sessions?.length||sessions.length>32)
  throw Error("This is not a completed FIT Activity. Course, workout-plan and incomplete files aren’t supported.");
 const last=ending[0];
 if(last.type!=="manual"&&last.type!=="autoMultiSport"&&last.type!==undefined)throw Error("Unsupported FIT activity type.");
 if(!past(last.timestamp,now)||last.numSessions!==sessions.length||!positive(last.totalTimerTime,604800)||
  (last.event!==undefined&&last.event!=="activity")||(last.eventType!==undefined&&last.eventType!=="stop"))
  throw Error("Completed FIT activity summary is missing or inconsistent.");
 let offsetMinutes=null;
 if(last.localTimestamp!==undefined){
  const diff=last.localTimestamp-last.timestamp;
  if(Number.isInteger(last.localTimestamp)&&Number.isInteger(diff/60)&&Math.abs(diff)<=14*3600)offsetMinutes=diff/60;
 }
 const summaries=sessions.map(s=>{
  if(typeof s.sport!=="string"||!/^[A-Za-z][A-Za-z0-9_]{0,47}$/.test(s.sport)||!past(s.startTime,now)||!past(s.timestamp,now)||
     s.timestamp<=s.startTime||s.timestamp>last.timestamp||!positive(s.totalTimerTime,604800)||
     s.totalTimerTime>s.timestamp-s.startTime+2||(s.totalDistance!==undefined&&(!Number.isFinite(s.totalDistance)||s.totalDistance<0||s.totalDistance>100000000))||
     (s.event!==undefined&&s.event!=="session")||(s.eventType!==undefined&&s.eventType!=="stop"))
   throw Error("FIT session has no usable recorded sport, end time or timer summary.");
  const utcStart=new Date(epoch+s.startTime*1000).toISOString();
  const sourceDate=new Date(epoch+s.startTime*1000+(offsetMinutes??0)*60000).toISOString().slice(0,10);
  return {key:s.sport+":"+utcStart,sport:s.sport,utcStart,date:sourceDate,offsetMinutes,seconds:s.totalTimerTime,meters:s.totalDistance??null};
 });
 if(new Set(summaries.map(s=>s.key)).size!==summaries.length)throw Error("FIT contains ambiguous duplicate session start times.");
 return summaries;
}
