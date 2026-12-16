import { appStorage } from "./storage";
import { ownerAppStateKey, localDiaryDay } from "./owner-app-state-key";
import { isReportDay, moveReportDay } from "./nutrition-report";
import { getAccountClient } from "./supabase";
import { loadImportedWeights } from "./weight-history-import";

const goalLabels={strength:"Strength",hypertrophy:"Muscle growth",endurance:"Endurance",fatloss:"Weight loss",flexibility:"Flexibility","general-health":"General health"} as const;
const metrics=[
 {field:"proteinGrams",label:"protein",unit:"g",match:/\bprotein\b/i,cap:5000},
 {field:"calories",label:"calories",unit:"kcal",match:/\b(?:calories|kcal)\b/i,cap:30000},
 {field:"carbsGrams",label:"carbs",unit:"g",match:/\b(?:carbs?|carbohydrates?)\b/i,cap:5000},
 {field:"fatGrams",label:"fat",unit:"g",match:/\b(?:fat grams|grams of fat|fat intake|dietary fat|fat target|fat goal|fat did i log)\b/i,cap:5000}
] as const;
type Tool={kind:"profileGoal"}|{kind:"weightLog";trend:boolean}|{
 kind:"foodMetric";metric:typeof metrics[number];day:string;target:boolean;onlyTarget:boolean;
}|{kind:"clarify";reply:string};
const personal=/\b(?:my|i|me)\b/i;
const lookup=/\b(?:what|how much|how many|how|did|have|am|show|latest|last|compare|check)\b/i;
const excluded=/\b(?:diagnos\w*|medication|pain|hurt|injur\w*|pregnan\w*|chest pain|can['’]?t breathe|difficulty breathing|faint\w*|passed out|heart attack|kill myself|harm myself|purge|starv\w*|eat nothing)\b/i;

export function coachAccountTool(q:string,now:Date):Tool|null {
 if(!personal.test(q)||!lookup.test(q)||excluded.test(q))return null;
 const found=metrics.filter(m=>m.match.test(q));
 if(found.length&&/\b(?:log(?:s|ged)?|target|goal|diary|today|yesterday|how much|how many|how close|remaining)\b/i.test(q)
   && !/\b(?:should i|recommend\w*|ideal|what should|set (?:my|a) target)\b/i.test(q)){
  if(found.length!==1)return {kind:"clarify",reply:"Which Diary number should I look up first: calories, protein, carbs, or fat?"};
  const today=localDiaryDay(now);
  const dates=q.match(/\b\d{4}-\d{2}-\d{2}\b/g)??[];
  const day=dates[0]??(/\byesterday\b/i.test(q)?moveReportDay(today,-1):today);
  if(dates.length>1||!isReportDay(day)||day>today||/\b(?:week|month|days ago|over the last|average|last [1-9])\b/i.test(q))
    return {kind:"clarify",reply:"I can look up a single Diary day here. Which date should I use? Enter it as YYYY-MM-DD."};
  const target=/\b(?:target|goal|how close|remaining|left)\b/i.test(q);
  const onlyTarget=target&&/\bwhat(?: is|'s|’s) my\b/i.test(q)&&!dates.length&&!/\b(?:today|yesterday|log|left|how close)\b/i.test(q);
  return {kind:"foodMetric",metric:found[0],day,target,onlyTarget};
 }
 if(/\b(?:weigh[ -]?in|weigh[ -]?ins|body weight|weight (?:log|history|trend)|last logged weight)\b/i.test(q)
  &&!(/\b(?:lift|squat|bench|press|deadlift|gain|lose)\b/i.test(q)&&!/\b(?:body weight|weigh[ -]?ins?)\b/i.test(q))){
  if(/\b(?:week|month|yesterday|today|on \d|since|how much should)\b/i.test(q))
   return {kind:"clarify",reply:"I can show your latest weigh-in or compare the two most recent dated weigh-ins in each log."};
  return {kind:"weightLog",trend:/\b(?:trend|progress|chang\w*|compare|history)\b/i.test(q)};
 }
 if(!found.length&&/\b(?:fitness goal|training goal|profile goal|what(?: is|'s|’s) my goal)\b/i.test(q)&&!/\b(?:should|suggest\w*|recommend\w*|new|weight goal|set my)\b/i.test(q))
  return {kind:"profileGoal"};
 return null;
}

const amount=(x:unknown,cap:number):x is number=>typeof x==="number"&&Number.isFinite(x)&&x>=0&&x<=cap;
const round=(x:number)=>String(Number(x.toFixed(1)));
function record(x:unknown):Record<string,unknown>|null {
 return x!==null&&typeof x==="object"&&!Array.isArray(x)?x as Record<string,unknown>:null;
}
function table(x:unknown){
 if(!Array.isArray(x)||x.length>50000)throw Error("activity_unreadable");
 return x;
}
async function ownedJson(owner:string,key:string):Promise<unknown>{
 const raw=await appStorage.getItem(ownerAppStateKey(owner,key));
 if(raw===null)return null;
 if(raw.length>10_000_000)throw Error("activity_unreadable");
 return JSON.parse(raw);
}
type Active=()=>boolean;
export async function answerCoachAccountTool(tool:Tool,owner:string,active:Active,now:Date):Promise<string|null>{
 if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(owner)||!active())return null;
 if(tool.kind==="clarify")return tool.reply;
 if(tool.kind==="profileGoal"){
  try{
   const client=getAccountClient();
   if(!client)return "I couldn’t verify the saved fitness goal in your account Profile.";
   const actor=await client.auth.getUser();
   if(!active())return null;
   if(actor.error||actor.data.user?.id!==owner)return "I couldn’t verify the saved fitness goal in your account Profile.";
   const {data,error}=await client.from("user_profiles").select("id,goal").eq("id",owner).maybeSingle();
   if(!active())return null;
   if(error||data?.id!==owner&&data!==null)return "I couldn’t verify the saved fitness goal in your account Profile.";
   const label=typeof data?.goal==="string"&&Object.hasOwn(goalLabels,data.goal)?goalLabels[data.goal as keyof typeof goalLabels]:null;
   return label?"Your Profile currently shows "+label+" as your fitness goal.":"I didn’t find a saved fitness goal in your Profile.";
  }catch{return active()?"I couldn’t verify the saved fitness goal in your account Profile.":null;}
 }
 if(tool.kind==="foodMetric"){
  const {day,metric,target,onlyTarget}=tool;
  const [foods,targets]=await Promise.allSettled([
   onlyTarget?Promise.resolve(null):ownedJson(owner,"pulsepilot.food-log"),
   target?ownedJson(owner,"pulsepilot.nutrition-targets"):Promise.resolve(null),
  ]);
  if(!active())return null;
  const saved=targets.status==="fulfilled"?record(targets.value)?.[metric.field]:null;
  const savedTarget=amount(saved,metric.cap)&&saved>0?saved:null;
  const currentTarget=savedTarget===null
   ?"I couldn’t verify a saved "+metric.label+" target on this device."
   :"Your current saved "+metric.label+" target is "+round(savedTarget)+" "+metric.unit+".";
  if(onlyTarget)return currentTarget;
  try{
   if(foods.status!=="fulfilled")throw Error("activity_unreadable");
   const matches=table(foods.value??[]).map(record).filter((r):r is Record<string,unknown>=>r!==null&&r.recordedOn===day);
   const ids=new Set<unknown>();
   const values=matches.map(r=>{if(typeof r.id!=="string"||ids.has(r.id))throw Error("activity_unreadable");ids.add(r.id);return r[metric.field];});
   const known=values.filter((v):v is number=>amount(v,metric.cap));
   const total=known.reduce((a,b)=>a+b,0);
   if(total>metric.cap)throw Error("activity_unreadable");
   const intro="Diary · "+day+": ";
   const basis=!matches.length?"No dated entries found on this device.":!known.length?"Your entries did not contain a verified "+metric.label+" amount.":round(total)+" "+metric.unit+" of "+metric.label+" logged across "+known.length+" "+(known.length===1?"entry.":"entries.");
   const partial=known.length>0&&known.length<matches.length;
   const comparison=target&&savedTarget!==null&&known.length&&!partial&&day===localDiaryDay(now)
    ? " "+(total<savedTarget?round(savedTarget-total)+" "+metric.unit+" below":total>savedTarget?round(total-savedTarget)+" "+metric.unit+" above":"At")+" your saved daily target."
    :"";
   return intro+basis+(partial?" Some entries were missing this amount, so this is a partial total.":"")+(target?" "+currentTarget:"")+comparison;
  }catch{return "I couldn’t reliably read the Diary entries for "+day+". No records were changed.";}
 }
 const [manual,imported]=await Promise.allSettled([ownedJson(owner,"pulsepilot.weight-history"),loadImportedWeights(owner)]);
 if(!active())return null;
 const lines:string[]=[];
 const today=localDiaryDay(now);
 const summarize=(label:string,rows:{date:string;weight:number;order:number}[])=>{
  const recent=rows.filter(r=>isReportDay(r.date)&&r.date<=today).sort((a,b)=>b.date.localeCompare(a.date)||b.order-a.order);
  if(!recent.length)return;
  const current=recent[0],previous=recent.find(r=>r.date<current.date);
  const latest=label+": "+round(current.weight)+" lb on "+current.date+".";
  if(!tool.trend||!previous){lines.push(latest+(tool.trend?" No earlier dated reading to compare.":""));return;}
  const delta=current.weight-previous.weight;
  lines.push(latest+" Previous: "+round(previous.weight)+" lb on "+previous.date+". "+(Math.abs(delta)<0.05?"No change at this display precision.":round(Math.abs(delta))+" lb "+(delta<0?"lower.":"higher.")));
 };
 let partial=manual.status!=="fulfilled"||imported.status!=="fulfilled";
 if(manual.status==="fulfilled")try{
  const rows=table(manual.value??[]).flatMap(x=>{
   const r=record(x);
   if(!r||typeof r.loggedAt!=="string"||["weight-1","weight-2","weight-3"].includes(String(r.id)))return [];
   const stamp=new Date(r.loggedAt);
   return Number.isFinite(+stamp)&&amount(r.weightLb,1500)&&r.weightLb>0?[{date:localDiaryDay(stamp),weight:r.weightLb,order:+stamp}]:[];
  });
  summarize("Weight log",rows);
 }catch{partial=true;}
 if(imported.status==="fulfilled"){
  // More than one imported reading on a date has no verified order. Never choose one for a comparison.
  const byDate=new Map<string,number[]>();
  for(const r of imported.value){const a=byDate.get(r.date)??[];a.push(r.pounds);byDate.set(r.date,a);}
  const latestDates=[...byDate.keys()].filter(d=>d<=today).sort().reverse().slice(0,tool.trend?2:1);
  if(latestDates.some(d=>(byDate.get(d)?.length??0)>1))lines.push("Imported weigh-ins have more than one value on a recent date, without a time to tell which came last.");
  else summarize("Imported weigh-ins",latestDates.map(date=>({date,weight:byDate.get(date)![0],order:0})));
 }
 if(partial)lines.push("I couldn’t verify every supported weight source on this device.");
 return lines.length?lines.join("\n"):"I found no dated readings in this device’s Weight log or weight imports.";
}
