import { exerciseLibrary } from "@/data/exercise-library";
import type { Batch } from "./fitnotes-guest-core.mjs";
import { planFitNotes } from "./fitnotes-guest";
import { GUEST_WORKOUT_KEY, readGuestLedger, type GuestSet } from "./guest-workout";
import { ownerNativeStore, guestNativeStore } from "./fitnotes-native-browser";
import { decodeManualSets, manualSetsKey, splitSessionKey } from "./manual-sets";
import { ownerAppStateKey } from "./owner-app-state-key";
import { appStorage } from "./storage";
import type { BrowseSet } from "./workout-browse";

const catalog = exerciseLibrary.filter((entry) => entry.category !== "Cardio");
const categories = new Map(catalog.map((entry) => [entry.id, entry.category]));
const strengthKey = (owner?: string) => owner ? ownerAppStateKey(owner, "pulsepilot.strength-csv.v1") : GUEST_WORKOUT_KEY;

export async function loadImportedStrength(owner?: string) {
  return readGuestLedger(await appStorage.getItem(strengthKey(owner))).rows;
}

/** Serialize a dated plan check with the same owner-only lock used by CSV imports. */
export async function withAccountStrengthHistory<T>(
 owner:string, check:(rows:GuestSet[])=>Promise<T>
):Promise<T>{
 if(!owner)throw Error("No signed-in workout owner.");
 const run=async()=>check(await loadImportedStrength(owner));
 return typeof navigator!=="undefined"&&navigator.locks?await navigator.locks.request(strengthKey(owner),run):await run();
}

export function importedStrengthBrowse(rows: GuestSet[]): BrowseSet[] {
  return rows.map((row) => ({
    date: row.date, name: row.exerciseName || catalog.find((e) => e.id === row.exerciseId)?.name || row.exerciseId,
    category: categories.get(row.exerciseId), weight: row.weight, unit: row.unit, reps: row.reps,
    completed: row.completed !== false, detail: row.notes, source: "Workout CSV"
  }));
}

const aliases = new Map<string,string>();
const normalized = (name: string) => name.normalize("NFKC").trim().replace(/\s+/g," ").toLowerCase();
for (const entry of catalog) for (const name of [entry.name,...entry.aliases]) {
  const val=normalized(name);
  if (aliases.has(val) && aliases.get(val)!==entry.id) aliases.set(val,"");
  else if (!aliases.has(val)) aliases.set(val,entry.id);
}
const comparable = (date:string,name:string,reps:number,pounds:number) =>
  JSON.stringify([date, aliases.get(normalized(name)) || normalized(name), reps, Math.round(pounds*1000)/1000]);

async function planFor(owner:string|undefined, batch:Batch, old:GuestSet[]) {
  const result=planFitNotes(batch,old,catalog);
  if (result.duplicate) return result;
  const manual=owner ? await appStorage.getItem(manualSetsKey(owner)).then(decodeManualSets) : {};
  const store=owner?ownerNativeStore:guestNativeStore;
  const native=await store.loadOriginal(owner??"guest");
  const exact=new Set<string>();
  for (const [key,sets] of Object.entries(manual)) {
    const [date,exercise]=splitSessionKey(key);
    for (const row of sets) if (row.completed) exact.add(comparable(date,exercise,row.reps,row.weightLb));
  }
  for (const row of native.rows) if (row.kind==="strength" && row.complete) {
    exact.add(comparable(row.date,row.exercise,row.reps,row.storedKg/0.45359237));
  }
  for (const row of old) if (row.completed!==false) {
    const name=row.exerciseName || catalog.find((e)=>e.id===row.exerciseId)?.name;
    if(name)exact.add(comparable(row.date,name,row.reps,row.unit==="kg"?row.weight/0.45359237:row.weight));
  }
  const seen=new Set(result.overlaps);
  return {...result,overlaps:result.candidates.flatMap((r,i)=>seen.has(i)||
    exact.has(comparable(r.date,r.exerciseName??r.exerciseId,r.reps,r.unit==="kg"?r.weight/0.45359237:r.weight))?[i]:[])};
}

export async function previewStrengthImport(owner: string | undefined, batch: Batch) {
  return planFor(owner,batch,await loadImportedStrength(owner));
}

export async function commitStrengthImport(
  owner: string | undefined, batch: Batch, expectedOverlaps: readonly number[], skip: ReadonlySet<number>
) {
  const key = strengthKey(owner);
  if (typeof navigator === "undefined" || !navigator.locks) {
    throw Error("This browser can’t safely lock the history. Nothing was changed.");
  }
  return navigator.locks.request(owner ? key : "pulsepilot.guest-training-write.v2", async () => {
    const old = await loadImportedStrength(owner);
    const plan = await planFor(owner,batch,old);
    if (plan.duplicate) return { status: "duplicate" as const, added: 0 };
    if (JSON.stringify(plan.overlaps) !== JSON.stringify(expectedOverlaps)) {
      throw Error("Your history changed after the preview. Review the file again before saving.");
    }
    const additions = plan.candidates.filter((_, i) => !skip.has(i));
    if (!additions.length) return { status: "skipped" as const, added: 0 };
    const text = JSON.stringify([...old, ...additions]);
    readGuestLedger(text);
    await appStorage.setItem(key, text);
    return { status: "added" as const, added: additions.length };
  });
}
