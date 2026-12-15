import { readCsvGrid } from "./fitnotes-guest-core.mjs";
import { isDiaryDay } from "./diary-meals";
import { mappedLocalDate, type DateFormat } from "./mapped-strength-csv";
import { historyReportFields as fields, classifyReportCsv } from "./report-archive";
import { ownerAppStateKey } from "./owner-app-state-key";
import { appStorage } from "./storage";

export type ReportActivity = { date:string; sport:string; seconds:number; key:string; ordinal:number };
const baseKey="pulsepilot.exercise-report-history.v1";
const storeKey=(owner?:string)=>owner?ownerAppStateKey(owner,baseKey):baseKey+".guest";
const keyOf=(date:string,sport:string,seconds:number,ordinal:number)=>JSON.stringify([date,sport.toLowerCase().trim().replace(/\s+/g," "),seconds,ordinal]);
export function parseExerciseReport(text:string,format:DateFormat,today:string) {
  if (classifyReportCsv(text).kind!=="exercise") throw Error("This report needs Date, Exercise, and exactly one explicit duration column.");
  const [header,...lines]=readCsvGrid(text);
  if(!lines.length||lines.length>20000)throw Error("Choose up to 20,000 exercise rows.");
  const names=header.map(x=>x.trim().toLowerCase().replace(/\s+/g," "));
  const cols=[fields.date,fields.workout,fields.minutes,fields.seconds].map(group=>names.findIndex(x=>group.includes(x)));
  const [day,sport,mins,secs]=cols;
  const tallies=new Map<string,number>();
  let skipped=0;
  const rows:ReportActivity[]=[];
  for(const line of lines) {
    const date=mappedLocalDate(line[day]?.trim()??"",format);
    const name=line[sport]?.trim()??"";
    const raw=line[mins!==-1?mins:secs]?.trim()??"";
    const duration=Number(raw)*(mins!==-1?60:1);
    if(line.length!==header.length||!isDiaryDay(date,today)||!name||name.length>120||
      /^(?:steps?(?: count)?|total)$/i.test(name)||/\b(?:calorie adjustment|tracker adjustment|daily (?:steps|totals?|calories|calorie burn)|steps)\b/i.test(name)||
      !/^\d+(?:\.\d{1,3})?$/.test(raw)||!Number.isFinite(duration)||duration<1||duration>86_400) {
      skipped++; continue;
    }
    const seconds=Math.round(duration*1000)/1000;
    const group=keyOf(date,name,seconds,0);
    const ordinal=(tallies.get(group)??0)+1;
    tallies.set(group,ordinal);
    rows.push({date,sport:name,seconds,ordinal,key:keyOf(date,name,seconds,ordinal)});
  }
  return {rows,skipped};
}
export async function loadReportActivities(owner?:string):Promise<ReportActivity[]> {
  const raw=await appStorage.getItem(storeKey(owner));
  if(raw===null)return [];
  const rows:unknown=JSON.parse(raw);
  if(!Array.isArray(rows)||rows.some(x=>!x||!isDiaryDay(x.date,"9999-12-31")||typeof x.sport!=="string"||x.sport.length>120||
    !Number.isFinite(x.seconds)||x.seconds<1||x.seconds>86400||!Number.isInteger(x.ordinal)||x.ordinal<1||x.key!==keyOf(x.date,x.sport,x.seconds,x.ordinal))||
    new Set(rows.map(x=>x.key)).size!==rows.length) throw Error("Couldn’t read exercise report history.");
  return rows;
}
export async function previewReportActivities(owner:string|undefined,input:ReportActivity[]) {
  const existing=new Set((await loadReportActivities(owner)).map(x=>x.key));
  return input.filter(x=>!existing.has(x.key));
}
export async function commitReportActivities(owner:string|undefined,input:ReportActivity[],expected:ReportActivity[]) {
  if(typeof navigator==="undefined"||!navigator.locks)throw Error("This browser can’t safely lock history. Nothing changed.");
  const key=storeKey(owner);
  return navigator.locks.request(key,async()=>{
    const old=await loadReportActivities(owner);
    const existing=new Set(old.map(x=>x.key));
    const add=input.filter(x=>!existing.has(x.key));
    if(JSON.stringify(add)!==JSON.stringify(expected))throw Error("Exercise history changed. Preview the file again.");
    if(old.length+add.length>25000)throw Error("This browser’s exercise report history limit was reached.");
    if(add.length)await appStorage.setItem(key,JSON.stringify([...old,...add]));
    return add.length;
  });
}
