import { isDiaryDay } from "./diary-meals";
import { readCsvGrid } from "./fitnotes-guest-core.mjs";
import { mappedLocalDate, type DateFormat } from "./mapped-strength-csv";
import { localDiaryDay, ownerAppStateKey } from "./owner-app-state-key";
import { appStorage } from "./storage";
import type { WeightLogEntry } from "../types/domain";

export type WeightUnit = "lb" | "kg";
export type ImportedWeight = { date: string; value: number; unit: WeightUnit; pounds: number };
const keyFor = (owner?: string) => owner ? ownerAppStateKey(owner, "pulsepilot.weight-imports.v1") : "pulsepilot.guest-weight-imports.v1";
const sane = (value: number, unit: WeightUnit) => {
  const lb = unit === "kg" ? value / 0.45359237 : value;
  return Number.isFinite(lb) && lb > 0 && lb <= 1500 ? Math.round(lb*1000)/1000 : null;
};
export function parseWeightsCsv(text: string, format: DateFormat, unit: WeightUnit, today: string): ImportedWeight[] {
  const [header,...rows] = readCsvGrid(text);
  const fields = header?.map((s) => s.trim().toLowerCase());
  if (!fields?.length || fields.length > 100 || new Set(fields).size !== fields.length || !rows.length || rows.length > 20000)
    throw Error("Choose a weight CSV with named columns and no more than 20,000 rows.");
  const dates = fields.flatMap((field, index) => ["date","measurement date"].includes(field) ? [index] : []);
  const weights = fields.flatMap((field, index) => /^(?:body )?weight(?:\s*\((?:kg|lb|lbs|pounds|kilograms)\))?$/.test(field) ? [index] : []);
  if (dates.length !== 1 || weights.length !== 1) throw Error("The file needs one Date and one Weight column.");
  const name = fields[weights[0]];
  if ((/\((?:lb|lbs|pounds)\)$/.test(name) && unit!=="lb") || (/\((?:kg|kilograms)\)$/.test(name) && unit!=="kg"))
    throw Error("The chosen unit doesn’t match the Weight column label.");
  const seen = new Set<string>();
  return rows.map((row,index) => {
    const date = mappedLocalDate(row[dates[0]]?.trim() ?? "", format);
    const raw = row[weights[0]]?.trim() ?? "";
    const value = Number(raw);
    const pounds = /^\d+(?:\.\d{1,3})?$/.test(raw) ? sane(value,unit) : null;
    if (row.length !== fields.length || !isDiaryDay(date,today) || pounds === null)
      throw Error(`Row ${index+1} needs a valid date and positive weight in the selected unit.`);
    const unique = date+":"+pounds;
    if (seen.has(unique)) throw Error(`Row ${index+1} repeats the same date and weight in this file.`);
    seen.add(unique);
    return { date, value, pounds, unit };
  });
}
export async function loadImportedWeights(owner?: string): Promise<ImportedWeight[]> {
  const raw = await appStorage.getItem(keyFor(owner));
  if (raw === null) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed) || parsed.some((row) => !row || !isDiaryDay(row.date,"9999-12-31") ||
    !["lb","kg"].includes(row.unit) || typeof row.value !== "number" || typeof row.pounds !== "number" ||
    sane(row.value,row.unit) !== row.pounds)) throw Error("Couldn’t read the saved weight imports.");
  return parsed;
}
function wallDay(loggedAt: string) {
  const d = new Date(loggedAt);
  return Number.isFinite(+d) ? localDiaryDay(d) : "";
}
export async function readManualWeights(owner?: string): Promise<WeightLogEntry[]> {
  if (!owner) return [];
  const raw = await appStorage.getItem(ownerAppStateKey(owner,"pulsepilot.weight-history"));
  const rows: unknown = raw === null ? [] : JSON.parse(raw);
  if (!Array.isArray(rows) || rows.some((x) => !x || typeof x.loggedAt !== "string" || !Number.isFinite(x.weightLb)))
    throw Error("Couldn’t read your saved weight log.");
  return rows;
}
function toAdd(input: ImportedWeight[], old: ImportedWeight[], manual: WeightLogEntry[]) {
  const existing = new Set(old.map((entry) => entry.date+":"+entry.pounds));
  const manualExact = new Set(manual.map((entry) => wallDay(entry.loggedAt)+":"+(Math.round(entry.weightLb*1000)/1000)));
  return input.filter((row) => !existing.has(row.date+":"+row.pounds) && !manualExact.has(row.date+":"+row.pounds));
}
export async function previewWeightImport(owner: string | undefined,input: ImportedWeight[]) {
  const [old,manual] = await Promise.all([loadImportedWeights(owner),readManualWeights(owner)]);
  return toAdd(input,old,manual);
}
export async function commitWeightImport(owner: string | undefined, input: ImportedWeight[], expected: ImportedWeight[]) {
  const key = keyFor(owner);
  if (typeof navigator === "undefined" || !navigator.locks) throw Error("This browser can’t safely lock history. Nothing changed.");
  return navigator.locks.request(key,async () => {
    const [old,manual] = await Promise.all([loadImportedWeights(owner),readManualWeights(owner)]);
    const add = toAdd(input,old,manual);
    if (JSON.stringify(add)!==JSON.stringify(expected)) throw Error("Weight history changed after preview. Review again.");
    if (add.length) await appStorage.setItem(key, JSON.stringify([...add,...old].sort((a,b)=>b.date.localeCompare(a.date))));
    return add.length;
  });
}
