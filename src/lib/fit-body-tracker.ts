/** Body measurements are observations, not changes to a user's profile or nutrition targets. */
export type BodyGoal={type:"increase"|"decrease"}|{type:"target";value:number};
export type BodyDefinition={id:string;name:string;unit:string;enabled:boolean;goal?:BodyGoal};
export type BodyEntry={id:string;measurement:string;day:string;time:string;value:number;unit:string;note?:string};
export type BodyBook={definitions:BodyDefinition[];entries:BodyEntry[]};
type Store={getItem(k:string):Promise<string|null>;setItem(k:string,value:string):Promise<void>};
const rows=[
 ["weight","Body Weight","lb"],["fat","Body Fat","%"],["neck","Neck","in"],
 ["shoulders","Shoulders","in"],["chest","Chest","in"],["waist","Waist","in"],["hips","Hips","in"],
 ["left-arm","Left Upper Arm","in"],["right-arm","Right Upper Arm","in"],["left-thigh","Left Thigh","in"],
 ["right-thigh","Right Thigh","in"],["left-calf","Left Calf","in"],["right-calf","Right Calf","in"]
] as const;
export const bodyDefaults=():BodyDefinition[]=>rows.map(([id,name,unit],i)=>({id,name,unit,enabled:i<2}));
const validValue=(value:unknown):value is number=>typeof value==="number"&&Number.isFinite(value)&&value>=0&&value<=1000000;
const label=(value:unknown,max:number,empty=false):value is string=>typeof value==="string"&&value.length<=max&&(empty||!!value.trim());
const sameName=(value:string)=>value.trim().normalize("NFKC").toLowerCase();
const duration=(v:string)=>/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const date=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+"T12:00:00Z"))&&
 new Date(value+"T12:00:00Z").toISOString().slice(0,10)===value;
function validDefinition(x:BodyDefinition){
 return x&&label(x.name,90)&&label(x.id,100)&&label(x.unit,20,true)&&typeof x.enabled==="boolean"&&
  (x.goal===undefined||x.goal?.type==="increase"||x.goal?.type==="decrease"||x.goal?.type==="target"&&validValue(x.goal.value));
}
function validEntry(x:BodyEntry,ids:Set<string>){
 return x&&label(x.id,150)&&ids.has(x.measurement)&&typeof x.day==="string"&&date(x.day)&&typeof x.time==="string"&&duration(x.time)&&
  validValue(x.value)&&label(x.unit,20,true)&&(x.note===undefined||label(x.note,500,true))&&(x.unit!=="%"||x.value<=100);
}
const unique=(items:string[])=>new Set(items).size===items.length;

export function readBodyBook(raw:string|null):BodyBook{
 if(raw===null)return {definitions:bodyDefaults(),entries:[]};
 if(raw.length>5_000_000)throw Error("Measurement history is too large to open.");
 const b:BodyBook=JSON.parse(raw);
 if(!b||!Array.isArray(b.definitions)||!Array.isArray(b.entries)||b.definitions.length>120||b.entries.length>30000||
    !b.definitions.every(validDefinition)||!unique(b.definitions.map(d=>d.id))||!unique(b.definitions.map(d=>sameName(d.name))))
  throw Error("Measurement history could not be read. Nothing was changed.");
 const ids=new Set(b.definitions.map(d=>d.id));
 if(!rows.every(([id,name])=>b.definitions.some(d=>d.id===id&&d.name===name))||
   !b.entries.every(e=>validEntry(e,ids))||!unique(b.entries.map(e=>e.id)))
  throw Error("Measurement history could not be read. Nothing was changed.");
 return b;
}

/** Preserve the recorded unit. Only convert explicitly equivalent units in views. */
export function bodyValue(value:number,from:string,to:string):number|undefined{
 if(from===to)return value;
 if(from==="kg"&&to==="lb")return value/.45359237;
 if(from==="lb"&&to==="kg")return value*.45359237;
 if(from==="in"&&to==="cm")return value*2.54;
 if(from==="cm"&&to==="in")return value/2.54;
 return undefined;
}
export function bodySeries(book:BodyBook,definition:BodyDefinition,observed:readonly BodyEntry[]=[]){
 const compatible=[...book.entries,...observed].filter(r=>r.measurement===definition.id)
   .flatMap(entry=>{const value=bodyValue(entry.value,entry.unit,definition.unit);return value===undefined?[]:[{entry,value}];})
   .sort((a,b)=>(a.entry.day+a.entry.time).localeCompare(b.entry.day+b.entry.time));
 return compatible.map((point,i)=>{
  const prev=compatible[i-1]?.value;
  const delta=prev===undefined?undefined:point.value-prev;
  const type=definition.goal?.type;
  return {...point,delta,progress:delta===undefined||delta===0||type!=="increase"&&type!=="decrease"?null:(type==="increase"?delta>0:delta<0)};
 });
}
export function fitBodyStorageKey(scope:string){
 if(scope!=="guest"&&!/^account:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(scope))throw Error("Sign in again to access measurements.");
 return "pulsepilot.fit-body-tracker.v1."+scope;
}
const pending=new Map<string,Promise<unknown>>();
export async function changeBodyBook(storage:Store,scope:string,edit:(book:BodyBook)=>BodyBook){
 const key=fitBodyStorageKey(scope);
 const write=async()=>{
  const next=edit(readBodyBook(await storage.getItem(key)));
  const raw=JSON.stringify(next);
  readBodyBook(raw);
  await storage.setItem(key,raw);
  return next;
 };
 const job=(pending.get(key)??Promise.resolve()).catch(()=>{}).then(async()=>typeof navigator!=="undefined"&&navigator.locks?
  navigator.locks.request(key,write):write());
 pending.set(key,job);
 try{return await job;}finally{if(pending.get(key)===job)pending.delete(key);}
}
