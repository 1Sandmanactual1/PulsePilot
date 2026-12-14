import {fingerprintWorkoutRows,readCsvGrid,type ImportedSet} from "./fitnotes-guest-core.mjs";
export const MAPPED_CSV_LIMIT=3_000_000;
export type DateFormat=""|"iso"|"offset"|"mdy"|"dmy";
export type WeightMode=""|"kg"|"lb"|"column";
export type Field="date"|"exercise"|"reps"|"weight"|"unit"|"note"|"category"|"status";
export type MapFields=Partial<Record<Field,number>>;
export type Mapping={fields:MapFields;dateFormat:DateFormat;weightMode:WeightMode;actual:boolean};
export type Grid={headers:string[];body:string[][];suggestions:MapFields};
const key=(s:string)=>s.normalize("NFKC").trim().toLowerCase().replace(/\s+/g," ");
const day=(v:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const known:Record<Field,string[]>={
 date:["date","workout date"],exercise:["exercise","exercise name"],reps:["reps","rep count"],
 weight:["weight","weight (kg)","weight (kgs)","weight (lb)","weight (lbs)"],unit:["weight unit"],
 note:["notes","note","comment"],category:["category"],status:["status","completed","completion status","set status"]
};
export function getStrengthGrid(value:string):Grid {
 if(value.length>MAPPED_CSV_LIMIT)throw Error("Choose a strength CSV up to 3 MB.");
 const [headers,...body]=readCsvGrid(value);
 if(!headers||!headers.length||headers.length>60||!body.length||body.length>25000||headers.some(h=>!h.trim()||h.length>120)||new Set(headers.map(key)).size!==headers.length)
  throw Error("Use a CSV with 1–60 unique named columns and no more than 25,000 data rows.");
 if(body.some(r=>r.length!==headers.length))throw Error("Every data row must have the same number of columns as the header.");
 const suggestions:MapFields={};
 for(const field of Object.keys(known) as Field[]){
  const found=headers.flatMap((h,i)=>known[field].includes(key(h))?[i]:[]);
  if(found.length===1)suggestions[field]=found[0];
 }
 return {headers,body,suggestions};
}
export function mappedLocalDate(value:string,format:DateFormat) {
 if(format==="iso")return day(value)?value:null;
 if(format==="offset"){
  const m=value.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(Z|[+-](\d{2}):(\d{2}))$/);
  return m&&day(m[1])&&+m[2]<24&&+m[3]<60&&+m[4]<60&&m[5]!=="-00:00"&&(m[5]==="Z"||(+m[6]<=14&&+m[7]<60&&(+m[6]!==14||+m[7]===0)))?m[1]:null;
 }
 if(format==="mdy"||format==="dmy"){
  const m=value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if(!m)return null;
  const date=[m[3],m[format==="mdy"?1:2].padStart(2,"0"),m[format==="mdy"?2:1].padStart(2,"0")].join("-");
  return day(date)?date:null;
 }
 return null;
}
const defined=(value:number|undefined):value is number=>value!==undefined;
const allowedUnit=(v:string)=>/^(kg|kgs|kilogram|kilograms)$/.test(key(v))?"kg":
 /^(lb|lbs|pound|pounds)$/.test(key(v))?"lb":null;
const inferredUnit=(name:string)=>/\b(?:kg|kgs|kilograms?)\b/i.test(name.replace(/_/g," "))?"kg":
 /\b(?:lb|lbs|pounds?)\b/i.test(name.replace(/_/g," "))?"lb":null;
export async function previewMappedStrength(grid:Grid,map:Mapping,today:string) {
 const f=map.fields;
 if(!map.actual)throw Error("Confirm this CSV contains completed sets, not a routine or plan.");
 if(!defined(f.date)||!defined(f.exercise)||!defined(f.reps)||!map.dateFormat||!map.weightMode)
  throw Error("Map the date, exercise and reps columns, and choose the date format and weight handling.");
 if(!defined(f.weight)||(map.weightMode==="column"&&!defined(f.unit)))
  throw Error("Map the weight and unit columns required by your selection.");
 const statusColumns=grid.headers.flatMap((h,i)=>known.status.includes(key(h))?[i]:[]);
 if(statusColumns.length>1)throw Error("More than one possible completion column is present. Keep only the verified status column in your export.");
 if(statusColumns.length===1&&f.status!==statusColumns[0])throw Error("The file has a recognizable completion column. Map it before importing completed sets.");
 const used=[f.date,f.exercise,f.reps,f.note,f.category,f.status,
  f.weight,...(map.weightMode==="column"?[f.unit]:[])].filter(defined);
 if(used.some(i=>!Number.isInteger(i)||i<0||i>=grid.headers.length)||new Set(used).size!==used.length)
  throw Error("Select a different valid CSV column for each mapped field.");
 const headerUnit=defined(f.weight)?inferredUnit(grid.headers[f.weight]):null;
 const rows=grid.body.map((row,i):ImportedSet=>{
  const get=(j:number|undefined)=>defined(j)?row[j].trim():"";
  const fail=(msg:string):never=>{throw Error(`Data row ${i+1}: ${msg}`);};
  const date=mappedLocalDate(get(f.date),map.dateFormat);
  if(!date||date>today) return fail("Use a valid past or present date matching the chosen format.");
  const exercise=get(f.exercise),repsRaw=get(f.reps),reps=Number(repsRaw),notes=get(f.note).replace(/\r\n?/g,"\n");
  if(!exercise||exercise.length>300||!/^\d+$/.test(repsRaw)||!Number.isSafeInteger(reps)||reps<1||reps>100000||notes.length>10000)
   return fail("Exercise and positive whole reps are required; notes must be at most 10,000 characters.");
  if(defined(f.status)&&!["completed","complete","done","true","yes","1"].includes(key(get(f.status))))
   return fail("Completion is not explicit. Remove planned/incomplete rows or export completed sets only.");
  const category=get(f.category);
  const raw=get(f.weight),weight=Number(raw);
  const unit=map.weightMode==="column"?allowedUnit(get(f.unit)):map.weightMode;
  if(!/^\d+(?:\.\d+)?$/.test(raw)||!Number.isFinite(weight)||weight<0||weight>100000||!(unit==="kg"||unit==="lb"))
   return fail("Weight needs a nonnegative number and an explicit kg or lb unit.");
  if(headerUnit&&headerUnit!==unit)return fail("The selected weighing unit conflicts with the column label.");
  return {date,exercise,category,weight,unit,reps,notes};
 });
 return fingerprintWorkoutRows(rows);
}
