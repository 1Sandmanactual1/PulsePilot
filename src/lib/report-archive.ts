import { readCsvGrid } from "./fitnotes-guest-core.mjs";
import { readHistoryZipCsvs } from "./report-history-zip.mjs";
type Kind = "meals" | "weight" | "exercise";
export type ReportMember = { name: string; kind: Kind | null; file: File; omitted: string[] };
const key = (s: string) => s.trim().toLowerCase().replace(/\s+/g," ");
const fields = {
  date: ["date"], meal: ["meal"], kcal: ["calories","calories (kcal)","energy (kcal)"],
  protein: ["protein","protein (g)"], carbs: ["carbs","carbs (g)","carbohydrates","carbohydrates (g)"], fat: ["fat","fat (g)"],
  workout: ["exercise","exercise name","activity","activity name"],
  minutes: ["exercise minutes","duration (min)","duration (minutes)"],
  seconds: ["exercise seconds","duration (s)","duration (seconds)"]
};
const weight = /^(?:body )?weight(?:\s*\((?:kg|lb|lbs|pounds|kilograms)\))?$/;

export function classifyReportCsv(text: string): { kind: Kind | null; omitted: string[] } {
  let headers: string[];
  try { [headers] = readCsvGrid(text); } catch { return {kind:null,omitted:[]}; }
  if (!headers?.length || headers.length>100 || headers.some((x)=>!x.trim()||x.length>120)) return {kind:null,omitted:[]};
  const labels = headers.map(key);
  if (new Set(labels).size!==labels.length) return {kind:null,omitted:[]};
  const contains = (need:string[]) => labels.filter((v)=>need.includes(v)).length===1;
  if (!contains(fields.date)) return {kind:null,omitted:[]};
  let use:string[]=[];
  let kind:Kind|null=null;
  if (contains(fields.meal)&&contains(fields.kcal)&&contains(fields.protein)&&contains(fields.carbs)&&contains(fields.fat)) {
    kind="meals"; use=[...fields.date,...fields.meal,...fields.kcal,...fields.protein,...fields.carbs,...fields.fat];
  } else if (!contains(fields.workout)&&labels.filter((x)=>weight.test(x)).length===1) {
    kind="weight"; use=labels.filter((x)=>fields.date.includes(x)||weight.test(x));
  } else if (contains(fields.workout)&&contains([...fields.minutes,...fields.seconds])) {
    kind="exercise"; use=[...fields.date,...fields.workout,...fields.minutes,...fields.seconds];
  }
  return {kind,omitted:kind?headers.filter((header)=>!use.includes(key(header))):[]};
}
export async function readReportArchive(blob:Blob):Promise<ReportMember[]> {
  const files=await readHistoryZipCsvs(blob);
  return files.map(({name,text})=>{
    const {kind,omitted}=classifyReportCsv(text);
    return {name,kind,omitted,file:new File([text],name.split("/").at(-1)??"report.csv",{type:"text/csv"})};
  });
}
export { fields as historyReportFields };
