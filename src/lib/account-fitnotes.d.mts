import type { Batch, ImportedSet } from "./fitnotes-guest-core.mjs";
type SavedRow=ImportedSet & {id:string};
export type AccountLedger={rows:SavedRow[];fingerprints:string[]};
export type ReviewDecision="keep-all"|{action:"skip-selected-overlaps";rowIndices:number[]};
export function accountFitNotesStore(deps:{
 storage:{getItem(key:string):Promise<string|null>;setItem(key:string,value:string):Promise<void>};
 verifiedId:()=>Promise<string|null>;
 withLock:<T>(key:string,fn:()=>Promise<T>)=>Promise<T>;
}):{
 load(id:string):Promise<AccountLedger>;
 preview(batch:Batch,state:AccountLedger):{duplicate:boolean;overlaps:number[];added:number};
 save(id:string,batch:Batch,decision:ReviewDecision,reviewed:number[]):Promise<{status:string;state:AccountLedger}>;
};
