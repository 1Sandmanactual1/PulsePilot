import { mergeFitNotes,previewImport,scopeKey } from "./fitnotes-guest-core.mjs";
const validRow=r=>r && typeof r.id==='string' && /^fitnotes:[a-f0-9]{64}:\d+$/.test(r.id) &&
 typeof r.exercise==='string' && !!r.exercise && typeof r.category==='string' &&
 /^\d{4}-\d{2}-\d{2}$/.test(r.date) && typeof r.notes==='string' &&
 Number.isFinite(r.weight) && r.weight>=0 && (r.unit==='lb'||r.unit==='kg') && Number.isInteger(r.reps) && r.reps>0;
function decode(raw){
 if(raw===null) return {rows:[],fingerprints:[]};
 const x=JSON.parse(raw);
 if(!Array.isArray(x?.rows)||!x.rows.every(validRow)||!Array.isArray(x?.fingerprints)||
  x.fingerprints.some(v=>typeof v!=='string'||!/^[a-f0-9]{64}$/.test(v))||new Set(x.rows.map(r=>r.id)).size!==x.rows.length)throw Error("Existing local account imports could not be read; no changes were made.");
 return x;
}
export function accountFitNotesStore({storage,verifiedId,withLock}){
 async function checkedKey(expected){
  if(!expected||await verifiedId()!==expected)throw Error("Your account could not be verified. Sign in again before opening or saving imports.");
  return scopeKey({type:'account',userId:expected});
 }
 return {
  async load(expected) {const key=await checkedKey(expected);return decode(await storage.getItem(key))},
  preview:previewImport,
  async save(expected,batch,decision,reviewed) {
   const key=await checkedKey(expected);
   return withLock(key,async()=>{
    await checkedKey(expected);
    const current=decode(await storage.getItem(key));
    const preview=previewImport(batch,current);
    if(preview.duplicate)return {status:'duplicate',state:current};
    if(JSON.stringify(reviewed)!==JSON.stringify(preview.overlaps))return {status:'needs-review',state:current};
    const result=mergeFitNotes(batch,current,decision);
    if(result.status==='imported'){
     if(result.state.rows.length===current.rows.length) return {status:'all-skipped',state:current};
     await checkedKey(expected);
     if(!withLock) throw Error("Local write locking unavailable");
     await storage.setItem(key,JSON.stringify(result.state));
    }
    return result;
   });
  }
 };
}
