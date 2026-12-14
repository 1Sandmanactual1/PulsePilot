import type { Batch } from "./fitnotes-guest-core.mjs";
import type { GuestSet } from "./guest-workout";
const key=(s:string)=>s.normalize("NFKC").trim().replace(/\s+/g," ").toLowerCase();
type Exercise = {id:string;name:string;aliases:string[]};
export function planFitNotes(batch:Batch, rows:readonly GuestSet[], catalog:readonly Exercise[]) {
 const names=new Map<string,string|null>();
 for (const e of catalog) for (const name of [e.name,...e.aliases]) {
  const k=key(name);
  if (!names.has(k)) names.set(k,e.id);
  else if (names.get(k)!==e.id) names.set(k,null);
 }
 const candidates=batch.rows.map((r,i):GuestSet=>({
  id:`fitnotes:${batch.fingerprint}:${i}`,date:r.date,weight:r.weight,unit:r.unit,reps:r.reps,completed:true,
  exerciseId:names.get(key(r.exercise))??`fitnotes-exercise:${encodeURIComponent(key(r.exercise))}`,
  exerciseName:r.exercise,notes:r.notes
 }));
 const signature=(r:GuestSet)=>JSON.stringify([r.date,r.exerciseId,r.weight,r.unit,r.reps]);
 const existing=new Set(rows.map(signature));
 const prefix=`fitnotes:${batch.fingerprint}:`;
 return {duplicate:rows.some(x=>x.id.startsWith(prefix)),
  candidates,overlaps:candidates.flatMap((r,i)=>existing.has(signature(r))?[i]:[])};
}
