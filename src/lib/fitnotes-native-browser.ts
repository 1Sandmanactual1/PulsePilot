import {appStorage} from "./storage";
export type NativeRow={
 sourceSetId:number;sourceExerciseId:number;date:string;exercise:string;category:string|null;complete:boolean;notes:string[];
}&(
 |{kind:"strength";reps:number;storedKg:number}
 |{kind:"timed";durationSeconds:number}
 |{kind:"distance-time-review";durationSeconds:number;unverifiedDistance:{raw:number;unitCode:number}}
 |{kind:"requires-review"});
export type NativeHistory={format:"fitnotes-android-v22";counts:{dates:number;sets:number;strength:number;timed:number;incomplete:number;"distance-time-review":number;"requires-review":number};rows:NativeRow[];workoutNotes:{date:string;comment:string}[]};
export type NativePreview={fingerprint:string;result:NativeHistory};
export const nativeAssets="/fitnotes-native-v22/";
export async function previewNativeBackup(file:File):Promise<NativePreview>{
 if(!/\.fitnotes$/i.test(file.name)||file.size<512||file.size>32*1024*1024)throw Error("Choose an Android .fitnotes backup up to 32 MB.");
 const bytes=await file.arrayBuffer();
 const worker=new Worker(nativeAssets+"native-worker.mjs",{type:"module"});
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>finish(undefined,"Backup preview timed out. Nothing was saved."),12000);
  function finish(value?:NativePreview,message?:string){clearTimeout(timer);worker.terminate();value?resolve(value):reject(new Error(message??"Backup preview could not be read."));}
  worker.onmessage=({data})=>{
   if(data?.ok!==true||!/^[0-9a-f]{64}$/.test(data.fingerprint)||data.result?.format!=="fitnotes-android-v22"||!Array.isArray(data.result.rows)||data.result.rows.length>50000||!Array.isArray(data.result.workoutNotes)) {
    finish(undefined,"The backup could not be read as a supported standalone Android FitNotes backup.");return;
   }
   // WorkoutTime, which has no verified conversion, is deliberately not persisted.
   const {rows,counts,format,workoutNotes}=data.result;
   finish({fingerprint:data.fingerprint,result:{rows,counts,format,workoutNotes}});
  };
  worker.onerror=()=>finish(undefined,"The browser's local backup reader could not start.");
  worker.onmessageerror=()=>finish(undefined,"The backup preview could not be decoded.");
  worker.postMessage({bytes},[bytes]);
 });
}
export const displayLoad=(storedKg:number,unit:"kg"|"lb")=>new Intl.NumberFormat(undefined,{maximumFractionDigits:3}).format(storedKg/(unit==="lb"?0.45359237:1));
export type NativeJournal={files:string[];rows:NativeRow[];workoutNotes:NativeHistory["workoutNotes"]};
export type NativeStrengthChange={sourceSetId:number;date:string;exercise:string;expected:{storedKg:number;reps:number;complete:boolean};patch:{
 storedKg?:number;reps?:number;complete?:boolean
}};
type StrengthEdit=NativeStrengthChange["patch"];
type EditLedger=Record<string,StrengthEdit>;
const validKg=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=100000;
const validReps=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=1&&v<=100000;
function validStrengthEdit(edit:unknown):edit is StrengthEdit{
 if(!edit||typeof edit!=="object"||Array.isArray(edit))return false;
 const value=edit as StrengthEdit;
 const fields=Object.keys(value);
 return fields.length>0&&fields.every(k=>k==="storedKg"||k==="reps"||k==="complete")
  &&(value.storedKg===undefined||validKg(value.storedKg))&&(value.reps===undefined||validReps(value.reps))
  &&(value.complete===undefined||typeof value.complete==="boolean");
}
function parseEdits(raw:string|null):EditLedger{
 if(raw===null)return {};
 const value:unknown=JSON.parse(raw);
 if(!value||typeof value!=="object"||Array.isArray(value)||
  Object.entries(value).some(([id,edit])=>!/^\d+$/.test(id)||!validStrengthEdit(edit)))throw Error("Couldn’t read saved set edits. The original workout data was not changed.");
 return value as EditLedger;
}
function applyEdits(journal:NativeJournal,edits:EditLedger):NativeJournal{
 if(!Object.keys(edits).length)return journal;
 const rows=journal.rows.map(row=>row.kind==="strength"&&edits[row.sourceSetId]?{...row,...edits[row.sourceSetId]}:row);
 // Workout notes and the original file IDs are unchanged. Completion metrics are derived from rows.
 return {...journal,rows};
}
type Adapter={
 storage:{getItem:(key:string)=>Promise<string|null>;setItem:(key:string,value:string)=>Promise<void>};
 withLock:<T>(key:string,action:()=>Promise<T>)=>Promise<T>;
};
const guestKey="pulsepilot.fitnotes-native.v1.guest";
function nativeFitNotesStore(deps:Adapter, mode:"guest"|"owner"){
 async function key(scope:string){
  if(mode==="guest"){
   if(scope!=="guest")throw Error("Guest backup history is separate from signed-in accounts.");
   return guestKey;
  }
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(scope))throw Error("Sign in to use this account’s backup history.");
  return "pulsepilot.fitnotes-native.v1.owner."+scope.toLowerCase();
 }
 async function read(k:string):Promise<NativeJournal>{
  const data=await deps.storage.getItem(k);
  if(data===null)return{files:[],rows:[],workoutNotes:[]};
  const ledger=JSON.parse(data);
  if(!Array.isArray(ledger?.files)||!ledger.files.every((x:unknown)=>typeof x==="string"&&/^[0-9a-f]{64}$/.test(x))||
  !Array.isArray(ledger.rows)||!ledger.rows.every((x:NativeRow)=>x&&Number.isSafeInteger(x.sourceSetId)&&/^\d{4}-\d{2}-\d{2}$/.test(x.date)&&Array.isArray(x.notes))||
  !Array.isArray(ledger.workoutNotes))throw Error("Local account backup history could not be read. No changes were made.");
  return ledger;
 }
 return {
  async loadOriginal(accountId:string){return read(await key(accountId));},
  async load(accountId:string){
   const k=await key(accountId);
   const [journal,edits]=await Promise.all([read(k),deps.storage.getItem(k+".strength-edits.v1").then(parseEdits)]);
   return applyEdits(journal,edits);
  },
  async saveStrengthEdit(accountId:string,change:NativeStrengthChange){
   if(!Number.isSafeInteger(change.sourceSetId)||change.sourceSetId<=0||!validStrengthEdit(change.patch))throw Error("Enter valid set details.");
   const k=await key(accountId);
   const editKey=k+".strength-edits.v1";
   return deps.withLock(k,async()=>{
    const raw=await read(k);
    const ledger=parseEdits(await deps.storage.getItem(editKey));
    const original=raw.rows.find(row=>row.sourceSetId===change.sourceSetId);
    if(!original||original.kind!=="strength"||original.date!==change.date||original.exercise!==change.exercise)throw Error("This original set can’t be found. Reload before editing.");
    const current={...original,...ledger[change.sourceSetId]};
    if(current.storedKg!==change.expected.storedKg||current.reps!==change.expected.reps||current.complete!==change.expected.complete)throw Error("The set changed in another tab. Reload before editing.");
    const next={...ledger,[change.sourceSetId]:{...ledger[change.sourceSetId],...change.patch}};
    await deps.storage.setItem(editKey,JSON.stringify(next));
    return applyEdits(raw,next);
   });
  },
  async append(accountId:string,preview:NativePreview){
   const k=await key(accountId);
   return deps.withLock(k,async()=>{
    await key(accountId);
    const old=await read(k);
    if(old.files.includes(preview.fingerprint))return {status:"duplicate" as const,journal:old};
    const existing=new Set(old.rows.map(row=>row.sourceSetId));
    if(preview.result.rows.some(row=>existing.has(row.sourceSetId)))return {status:"overlap" as const,journal:old};
    const journal={files:[...old.files,preview.fingerprint],rows:[...old.rows,...preview.result.rows],workoutNotes:[...old.workoutNotes,...preview.result.workoutNotes]};
    await key(accountId);
    await deps.storage.setItem(k,JSON.stringify(journal));
    return {status:"imported" as const,journal};
   });
  }
 };
}
export type NativeStore=ReturnType<typeof guestNativeFitNotes>;
export function guestNativeFitNotes(deps:Adapter){return nativeFitNotesStore(deps,"guest");}
const browserNativeAdapter:Adapter={
 storage:appStorage,
 async withLock(key,action){
  if(typeof navigator==="undefined"||!navigator.locks)throw Error("Secure browser storage locking is unavailable. No changes were made.");
  return navigator.locks.request(key,()=>action());
 }
};
export const guestNativeStore=guestNativeFitNotes(browserNativeAdapter);
export const ownerNativeStore=nativeFitNotesStore(browserNativeAdapter,"owner");
