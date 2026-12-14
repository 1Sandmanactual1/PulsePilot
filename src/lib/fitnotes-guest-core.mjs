async function sha(value) {
 const subtle=globalThis.crypto?.subtle;
 if (!subtle) throw Error('Secure context required for local import');
 const bytes=await subtle.digest('SHA-256',new TextEncoder().encode(value));
 return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
}
const textKey=s=>s.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
export function readCsvGrid(text) {
 if(typeof text!=='string'||text.length>5_000_000) throw Error('Invalid or oversized CSV');
 const lines=[];let row=[], field='', quoted=false,closed=false;
 const push=()=>{row.push(field);field='';closed=false};
 for(let i=text.charCodeAt(0)===0xfeff?1:0;i<text.length;i++){
  const c=text[i];
  if(quoted){ if(c==='"'&&text[i+1]==='"'){field+='"';i++;}else if(c==='"'){quoted=false;closed=true;}else field+=c;continue;}
  if(c===','){push();continue;}
  if(c==='\r'||c==='\n'){if(c==='\r'&&text[i+1]==='\n')i++;push();if(row.some(x=>x.trim()))lines.push(row);row=[];continue;}
  if(closed)throw Error('Unexpected text after quoted field');
  if(c==='"'){if(field)throw Error('Unexpected quote');quoted=true;continue;}
  field+=c;
 }
 if(quoted)throw Error('Unclosed quoted field');
 push();if(row.some(x=>x.trim()))lines.push(row);
 return lines;
}
const number=s=>/^\d+(?:\.\d+)?$/.test(s)&&Number(s)<=100000?Number(s):NaN;
const isDay=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
function unit(s){s=textKey(s);return /^(kg|kgs|kilograms?)$/.test(s)?'kg':/^(lb|lbs|pounds?)$/.test(s)?'lb':null}
export async function parseFitNotes(text) {
 const [header,...body]=readCsvGrid(text);
 if(!header||!body.length||body.length>50000)throw Error('No usable FitNotes CSV rows or too many rows');
 const names=header.map(textKey);
 if(new Set(names).size!==names.length)throw Error('Duplicate header');
 const ix=(...labels)=>labels.map(l=>names.indexOf(l)).find(i=>i>=0)??-1;
 const d=ix('date','workout date'), e=ix('exercise','exercise name'), r=ix('reps','rep count'), k=ix('weight (kg)','weight (kgs)'), l=ix('weight (lb)','weight (lbs)'), w=ix('weight','load'), u=ix('weight unit','unit'), n=ix('comment','notes','note'), c=ix('category');
 if([d,e,r].includes(-1)||(k===-1&&l===-1&&(w===-1||u===-1)))throw Error('Expected dated exercises, reps and explicit original weight units');
 const rows=body.map((fields,i)=>{
  const fail=()=>{throw Error('Invalid or unsupported data row '+(i+1));};
  if(fields.length!==header.length)fail();
  const get=j=>j<0?'':fields[j].trim();
  const date=get(d),exercise=get(e), reps=number(get(r)), category=get(c),notes=get(n).replace(/\r\n?/g,'\n');
  const weights=[[get(k),'kg'],[get(l),'lb'],[get(w),unit(get(u))]].filter(([v])=>v!=='');
  if(weights.length!==1||!weights[0][1]||(get(u)&&unit(get(u))!==weights[0][1])||!isDay(date)||!exercise||exercise.length>300||notes.length>10000||!Number.isInteger(reps)||reps<1)fail();
  const [raw,weightUnit]=weights[0],weight=number(raw);
  if(!Number.isFinite(weight))fail();
  return {date,exercise,category,weight,unit:weightUnit,reps,notes};
 });
 return fingerprintWorkoutRows(rows);
}
export async function fingerprintWorkoutRows(rows) {
 return {rows,fingerprint:await sha(JSON.stringify(rows))};
}
const identity=x=>JSON.stringify([x.date,textKey(x.exercise),x.weight,x.unit,x.reps]);
export function previewImport(batch,current) {
 if(current.fingerprints.includes(batch.fingerprint))return {duplicate:true,overlaps:[],added:0};
 const seen=new Set(current.rows.map(identity));
 return {duplicate:false,overlaps:batch.rows.map((r,i)=>seen.has(identity(r))?i:-1).filter(i=>i>=0),added:batch.rows.length};
}
export function mergeFitNotes(batch,current,decision='review'){
 const p=previewImport(batch,current);
 if(p.duplicate)return {status:'duplicate',state:current};
 let skip=new Set();
 if(typeof decision==='object'&&decision?.action==='skip-selected-overlaps'){
  if(!Array.isArray(decision.rowIndices)||decision.rowIndices.some(i=>!Number.isInteger(i)||!p.overlaps.includes(i))||new Set(decision.rowIndices).size!==decision.rowIndices.length) throw Error('Invalid reviewed overlap selection');
  skip=new Set(decision.rowIndices);
 }else if(p.overlaps.length&&decision!=='keep-all')return {status:'needs-review',overlaps:p.overlaps,state:current};
 const rows=batch.rows.flatMap((r,i)=>skip.has(i)?[]:[{...r,id:`fitnotes:${batch.fingerprint}:${i}`}]);
 return {status:'imported',skipped:skip.size,state:{rows:[...current.rows,...rows],fingerprints:[...current.fingerprints,batch.fingerprint]}};
}
export function scopeKey(scope) {
 if(scope?.type==='guest') return 'pulsepilot.fitnotes.v3.guest';
 if(scope?.type==='account'&&typeof scope.userId==='string'&&scope.userId.trim()) return 'pulsepilot.fitnotes.v3.account.'+encodeURIComponent(scope.userId);
 throw Error('Missing valid workout journal scope');
}
