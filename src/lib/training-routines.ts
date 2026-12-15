/** Routine templates are separate from performed sets. Empty fields mean use history if known. */
export type RoutineSet = { weightLb?: number; reps?: number };
export type RoutineExercise = { id: string; name: string; category: string; sets: RoutineSet[] };
export type RoutineDay = { id: string; name: string; exercises: RoutineExercise[] };
export type Routine = { id: string; name: string; notes?:string; days: RoutineDay[] };
type Storage={getItem(key:string):Promise<string|null>;setItem(key:string,value:string):Promise<void>};
const nameKey=(s:string)=>s.normalize("NFKC").trim().toLowerCase();
const text=(x:unknown,max=100):x is string=>typeof x==="string"&&x.trim().length>0&&x.length<=max;
const unique=(items:string[])=>new Set(items).size===items.length;
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==="object"&&!Array.isArray(x);
export function validRoutineSets(sets:unknown):sets is RoutineSet[]{
 return Array.isArray(sets)&&sets.length<=40&&sets.every(s=>obj(s)&&
  Object.keys(s).every(k=>k==="weightLb"||k==="reps")&&
  (s.weightLb===undefined||(typeof s.weightLb==="number"&&Number.isFinite(s.weightLb)&&s.weightLb>=0&&s.weightLb<=100000))&&
  (s.reps===undefined||(typeof s.reps==="number"&&Number.isSafeInteger(s.reps)&&s.reps>0&&s.reps<=100000)));
}
export const routineStorageKey=(scope:string)=>{
 if(scope!=="guest"&&!/^account:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(scope))throw Error("No valid workout storage scope.");
 return `pulsepilot.training-routines.v1.${scope}`;
};
export function readRoutineBook(raw:string|null):Routine[]{
 if(raw===null)return [];
 const records:unknown=JSON.parse(raw);
 if(!Array.isArray(records)||records.length>100||!records.every(r=>obj(r)&&text(r.id)&&text(r.name,90)&&(r.notes===undefined||(typeof r.notes==="string"&&r.notes.length<=1500))&&
   Array.isArray(r.days)&&r.days.length>0&&r.days.length<=30&&r.days.every(d=>obj(d)&&text(d.id)&&text(d.name,90)&&
     Array.isArray(d.exercises)&&d.exercises.length<=60&&d.exercises.every(e=>obj(e)&&text(e.id,200)&&text(e.name,250)&&text(e.category,100)&&validRoutineSets(e.sets))&&
     unique(d.exercises.map(e=>nameKey(e.name)))&&unique(d.exercises.map(e=>e.id)))&&unique(r.days.map(x=>x.id))&&unique(r.days.map(x=>nameKey(x.name))))||
   !unique(records.map(x=>x.id))||!unique(records.map(x=>nameKey(x.name))))throw Error("Routine data is invalid or has duplicate names. Nothing was changed.");
 return records as Routine[];
}
const writes=new Map<string,Promise<Routine[]>>();
export async function saveRoutine(storage:Storage,scope:string,replacement:Routine,expected:Routine|null){
 const key=routineStorageKey(scope);
 const write=async()=>{
   const current=readRoutineBook(await storage.getItem(key));
   const found=current.find(x=>x.id===replacement.id);
   if(JSON.stringify(found??null)!==JSON.stringify(expected))throw Error("This routine changed in another tab. Reopen it before saving.");
   const next=found?current.map(x=>x.id===replacement.id?replacement:x):[...current,replacement];
   const json=JSON.stringify(next);readRoutineBook(json);
   await storage.setItem(key,json);return next;
 };
 const pending=(writes.get(key)??Promise.resolve()).catch(()=>undefined).then(async()=>typeof navigator!=="undefined"&&navigator.locks?await navigator.locks.request(key,write):await write());
 writes.set(key,pending);
 try{return await pending}finally{if(writes.get(key)===pending)writes.delete(key);}
}
export function templateInput(weight:string,reps:string):RoutineSet|null{
 const w=weight.trim(),r=reps.trim();
 if((w&&!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(w))||(r&&!/^\d+$/.test(r)))return null;
 const set:RoutineSet={...(w?{weightLb:Number(w)}:{}),...(r?{reps:Number(r)}:{})};
 return validRoutineSets([set])?set:null;
}
