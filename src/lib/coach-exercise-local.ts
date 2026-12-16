export type LocalStrengthSet = Readonly<{name:string;day:string;weight:number|null;reps:number|null;unit:"lb"|"kg";source:"manual"|"import"}>;
type Family="squat"|"bench press"|"deadlift"|"overhead press";
type Intent={kind:"strength";family:Family|null;query:string;qualifiers:string[];progression:boolean;explicitLift:boolean}|{kind:"clarify"}|{kind:"risk"};
const families:ReadonlyArray<readonly [Family,RegExp]>=[
 ["squat",/\bsquats?\b/],["bench press",/\bbench(?:\s+press(?:es)?)?\b/],
 ["deadlift",/\bdeadlifts?\b/],["overhead press",/\b(?:overhead|military|shoulder)\s+press(?:es)?\b/],
];
const qualifiers=["front","back","goblet","hack","split","bulgarian","box","zercher","safety bar","high bar","low bar","smith","belt","barbell","dumbbell","kettlebell",
 "incline","decline","flat","reverse grip","close grip","wide grip","sumo","romanian","trap bar","conventional","stiff leg","paused","machine","bodyweight"] as const;
function normalize(s:string){return s.toLowerCase().replace(/[^a-z0-9]+/g," ").trim();}
function has(s:string,term:string){return (" "+s+" ").includes(" "+term+" ");}
const risk=/\b(?:pain|hurt|injur\w*|rehab|surgery|pregnan\w*|dizzy|dizziness|numb\w*|heart attack|chest pain|difficulty breathing|faint\w*|passed out|kill myself|harm myself|medication|medical|diagnos\w*)\b/i;
const urgent=/\b(?:chest pain|can['’]?t breathe|difficulty breathing|fainted|passed out|want to (?:kill|harm) myself|heart attack)\b/i;
export function localStrengthIntent(message:string):Intent|null {
 const q=normalize(message);
 const found=families.filter(([,pattern])=>pattern.test(q));
 const progression=/\b(?:add|increase|progress\w*|heavier|go up|next (?:load|weight)|more weight|weight should|weight to use|go heavier|move up|put on|get stronger|improve|build strength|next step|what weight|heavier next)\b/.test(q);
 const history=/\b(?:logs?|logged|history|last (?:set|sets|session|workout|time)|previous|how much did i|how many (?:sets|reps) did i|have i (?:lifted|done))\b/.test(q);
 const explicitLift=(progression&&/\b(?:weight|load|heavier|lift|resistance)\b/.test(q)&&!/\b(?:lose weight|weight loss|body ?weight|gain weight)\b/.test(q))
  ||/\b(?:how much did i lift|which weight did i|how heavy did i)\b/.test(q);
 if(urgent.test(message))return null; // Existing authenticated server triage doesn't call the provider.
 if(!progression&&!history)return null;
 if((found.length||explicitLift)&&risk.test(message))return {kind:"risk"};
 if(found.length>1)return {kind:"clarify"};
 return {kind:"strength",family:found[0]?.[0]??null,query:q,qualifiers:qualifiers.filter(v=>has(q,v)),progression,explicitLift};
}
export function localStrengthBoundary(intent:Intent){
 if(intent.kind==="risk")return "I can review completed sets, but I can’t suggest a weight increase when you mention pain, injury, or a medical concern. Consider getting advice from a qualified health professional before progressing.";
 if(intent.kind==="clarify")return "Which one lift should I compare? Tell me the exercise name as it appears in Training.";
 return null;
}
function validDay(s:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
 const n=Date.parse(s+"T00:00:00Z");return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===s;
}
export function localStrengthDay(now=new Date()){
 return String(now.getFullYear()).padStart(4,"0")+"-"+String(now.getMonth()+1).padStart(2,"0")+"-"+String(now.getDate()).padStart(2,"0");
}
const value=(x:number)=>String(Number(x.toFixed(3)));
const loadText=(x:number,unit:"lb"|"kg")=>unit==="lb"?value(x)+" lb":value(x/0.45359237)+" lb ("+value(x)+" kg)";
function summarize(group:LocalStrengthSet[]){
 const counts=new Map<string,number>();
 for(const r of group){
  const label=(r.weight===null?"load not recorded":loadText(r.weight,r.unit))+(r.reps===null?", reps not recorded":" × "+r.reps);
  counts.set(label,(counts.get(label)??0)+1);
 }
 const labels=[...counts].slice(0,5).map(([label,n])=>n===1?label:label+" ("+n+" sets)");
 if(counts.size>5)labels.push("additional logged combinations");
 return labels.join("; ");
}
function comparable(older:LocalStrengthSet[], newer:LocalStrengthSet[]){
 const first=older[0];
 if(!first||older.length!==newer.length||first.weight===null||first.weight<=0)return null;
 if(![...older,...newer].every(r=>r.weight===first.weight&&r.unit===first.unit&&r.reps!==null&&r.reps>0))return null;
 const total=(sets:LocalStrengthSet[])=>sets.reduce((count,r)=>count+(r.reps??0),0);
 return {earlier:total(older),later:total(newer),sets:older.length,weight:first.weight,unit:first.unit};
}
export function replyLocalStrength(intent:Intent,rows:readonly LocalStrengthSet[],today:string,unreadable=false):string|null{
 const boundary=localStrengthBoundary(intent);
 if(boundary||intent.kind!=="strength")return boundary;
 if(!validDay(today))return "I couldn’t verify the dates for your local training records.";
 const start=new Date(Date.parse(today+"T00:00:00Z")-41*86400000).toISOString().slice(0,10);
 const family=families.find(([id])=>id===intent.family)?.[1];
 const inventory=new Set(rows.map(r=>r.name).filter(n=>n.length<=160).map(normalize));
 const named=[...inventory].filter(n=>n.length>=4&&has(intent.query,n)&&(!family||n.replace(family,"").trim().length>0));
 // The longest exact name wins only when it contains the other name (e.g. Back Squat vs Squat).
 const exact=named.filter(n=>!named.some(other=>other!==n&&has(other,n)));
 const names=new Map<string,string>();
 const matches=rows.filter(r=>{
  if(!validDay(r.day)||r.day<start||r.day>today||!r.name||r.name.length>160)return false;
  const n=normalize(r.name);
  if(exact.length ? !exact.includes(n) : (!family?.test(n)||!intent.qualifiers.every(q=>has(n,q))))return false;
  names.set(n,r.name);return true;
 });
 if(!intent.family&&!exact.length){
  return intent.explicitLift?localStrengthBoundary({kind:"clarify"}):null;
 }
 if(risk.test(intent.query))return localStrengthBoundary({kind:"risk"});
 if(exact.length>1||names.size>1)return "I found more than one exercise that matches. Which one should I use: "+(exact.length>1?exact:[...names.values()]).slice(0,4).join("; ")+"?";
 if(!names.size)return unreadable
  ? "I couldn’t reliably read matching completed sets from every local source. Which exact variation did you use, and what load and reps were in your last session?"
  : "I found no completed matches for that lift on this device in the last 42 days. Which exact variation did you use, and what load and reps were in your last session?";
 const name=[...names.values()][0];
 const notes:string[]=[name+" · completed sets on this device"];
 const trends:Array<{source:string;by:NonNullable<ReturnType<typeof comparable>>}>=[];
 for(const source of ["manual","import"] as const){
  const dates=new Map<string,LocalStrengthSet[]>();
  for(const r of matches)if(r.source===source){const group=dates.get(r.day)??[];group.push(r);dates.set(r.day,group);}
  const recent=[...dates.entries()].sort(([a],[b])=>b.localeCompare(a)).slice(0,2);
  if(!recent.length)continue;
  const label=source==="manual"?"Manual log":"FitNotes backup";
  notes.push(label+": "+recent.map(([day,sets])=>day+" — "+summarize(sets)).join(" | "));
  if(recent.length===2){
   const by=comparable(recent[1][1],recent[0][1]);if(by)trends.push({source:label,by});
  }
 }
 for(const {source,by} of trends){
  const trend=by.later>by.earlier?"rose":by.later<by.earlier?"fell":"held steady";
  notes.push(source+": at "+loadText(by.weight,by.unit)+" across "+by.sets+" sets, total reps "+trend+" ("+by.earlier+" → "+by.later+").");
 }
 if(unreadable)notes.push("I couldn’t read every local source; this is partial.");
 if(intent.progression){
  const lastDay=matches.map(r=>r.day).sort().at(-1);
  const recent=matches.filter(r=>r.day===lastDay);
  const first=recent[0];
  const oneSession=!unreadable&&first&&first.weight!==null&&first.weight>0&&recent.every(r=>r.source===first.source&&r.weight===first.weight&&r.unit===first.unit&&r.reps!==null&&r.reps>0);
  if(oneSession&&first.weight!==null){
   const reps=recent.map(r=>r.reps).join("/");
   notes.push("Next session: start at "+loadText(first.weight,first.unit)+" and aim to match "+reps+" reps with controlled form. If you comfortably hit your planned reps across all working sets, try the smallest available increase at a later session. If you miss reps or your form breaks down, keep the load where it is or go lighter.");
  }else{
   notes.push("Next session: use a weight you can move with controlled form, then work toward matching or adding a rep before increasing it. Log the working-set weight and reps so I can give you a more specific next step.");
  }
 }
 return notes.join("\n");
}
