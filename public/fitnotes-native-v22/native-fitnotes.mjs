const MAX_BYTES=32*1024*1024;
const MAX_ROWS=50000;
const REQUIRED={
 training_log:["_id","exercise_id","date","metric_weight","reps","unit","is_complete","distance","duration_seconds"],
 exercise:["_id","name","category_id","exercise_type_id","weight_unit_id"],
 Category:["_id","name"],
 Comment:["date","owner_type_id","owner_id","comment"],
 WorkoutComment:["date","comment"],
 WorkoutTime:["workout_date","start_date_time","end_date_time"]
};
const tableQueries={
 training_log:'PRAGMA main.table_xinfo("training_log")',
 exercise:'PRAGMA main.table_xinfo("exercise")',
 Category:'PRAGMA main.table_xinfo("Category")',
 Comment:'PRAGMA main.table_xinfo("Comment")',
 WorkoutComment:'PRAGMA main.table_xinfo("WorkoutComment")',
 WorkoutTime:'PRAGMA main.table_xinfo("WorkoutTime")'
};
const date=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const nonnegative=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=1000000;
const nonnegativeOrNull=v=>v===null||nonnegative(v);
const id=v=>Number.isSafeInteger(v)&&v>0;
const string=v=>typeof v==="string"&&v.length<=10000;
const fail=()=>{throw Error("Unsupported or inconsistent FitNotes v22 workout data; no records were changed.");};
export function validateBytes(bytes) {
 if(!(bytes instanceof Uint8Array)||bytes.length<512||bytes.length>MAX_BYTES||
    new TextDecoder().decode(bytes.subarray(0,16))!=="SQLite format 3\0") throw Error("Choose a complete FitNotes SQLite backup no larger than 32 MB.");
 const page=(bytes[16]<<8|bytes[17])===1?65536:(bytes[16]<<8|bytes[17]);
 if(page<512||page>65536||(page&(page-1))!==0||bytes.length%page!==0||bytes[18]!==1||bytes[19]!==1)throw Error("This backup is not a standalone SQLite snapshot with a supported page format.");
}
export function openReadOnly(sqlite,bytes){
 validateBytes(bytes);
 const db=new sqlite.oo1.DB(":memory:","c");
 let allocation=0;
 try {
  db.exec("PRAGMA trusted_schema=OFF; PRAGMA query_only=ON;");
  allocation=sqlite.wasm.allocFromTypedArray(bytes);
  const rc=sqlite.capi.sqlite3_deserialize(db.pointer,"main",allocation,bytes.length,bytes.length,sqlite.capi.SQLITE_DESERIALIZE_READONLY);
  if(rc!==0)throw Error("Could not open the native FitNotes backup in read-only mode.");
  db.exec("PRAGMA trusted_schema=OFF; PRAGMA query_only=ON;");
  return { all:sql=>db.selectObjects(sql), close:()=>{try{db.close();}finally{sqlite.wasm.dealloc(allocation);}} };
 }catch(e){try{db.close();}finally{if(allocation)sqlite.wasm.dealloc(allocation);}throw e;}
}
function validateSchema(db){
 const [version]=db.all("PRAGMA main.user_version");
 if(version?.user_version!==22)throw Error("Only the verified Android FitNotes v22 backup format is supported.");
 const tables=db.all("PRAGMA main.table_list");
 for(const name of Object.keys(REQUIRED)){
  if(!tables.some(t=>t.schema==="main"&&t.name===name&&t.type==="table"))fail();
  const fields=db.all(tableQueries[name]);
  if(!REQUIRED[name].every(k=>fields.some(c=>c.name===k&&c.hidden===0)))fail();
 }
}
const parts=(row)=>{
 if(row.unit===0&&Number.isInteger(row.reps)&&row.reps>0&&!row.duration_seconds&&!row.distance&&row.metric_weight!==null)
  return {kind:"strength",reps:row.reps,storedKg:row.metric_weight};
 if(row.reps===0&&row.duration_seconds>0&&!row.distance)
  return {kind:"timed",durationSeconds:row.duration_seconds};
 if(row.reps===0&&row.duration_seconds>0&&row.distance>0)
  return {kind:"distance-time-review",durationSeconds:row.duration_seconds,unverifiedDistance:{raw:row.distance,unitCode:row.unit}};
 return {kind:"requires-review",raw:{unitCode:row.unit,reps:row.reps,weight:row.metric_weight,distance:row.distance,durationSeconds:row.duration_seconds}};
};
export function readWorkoutHistory(db) {
 validateSchema(db);
 const checks=db.all("PRAGMA main.quick_check(1)");
 if(checks.length!==1||checks[0].quick_check!=="ok")fail();
 const training=db.all("SELECT t._id,t.exercise_id,t.date,t.metric_weight,t.reps,t.unit,t.is_complete,t.distance,t.duration_seconds,e.name AS exercise,c.name AS category,e.exercise_type_id,e.weight_unit_id FROM main.training_log t LEFT JOIN main.exercise e ON e._id=t.exercise_id LEFT JOIN main.Category c ON c._id=e.category_id ORDER BY t.date,t._id LIMIT 50001");
 const exerciseNotes=db.all("SELECT date,owner_type_id,owner_id,comment FROM main.Comment ORDER BY date,owner_id LIMIT 50001");
 const workoutNotes=db.all("SELECT date,comment FROM main.WorkoutComment ORDER BY date LIMIT 50001");
 const workoutTimes=db.all("SELECT workout_date,start_date_time,end_date_time FROM main.WorkoutTime ORDER BY workout_date LIMIT 50001");
 if(training.length>MAX_ROWS||exerciseNotes.length>MAX_ROWS||workoutNotes.length>MAX_ROWS||workoutTimes.length>MAX_ROWS)fail();
 const comments=new Map();
 for(const r of exerciseNotes){
  if(!id(r.owner_id)||r.owner_type_id!==1||!string(r.comment))continue;
  if(!comments.has(r.owner_id))comments.set(r.owner_id,[]);
  comments.get(r.owner_id).push(r.comment);
 }
 const ids=new Set();
 const rows=training.map(r=>{
  if(!id(r._id)||ids.has(r._id)||!id(r.exercise_id)||!date(r.date)||!string(r.exercise)||!r.exercise.trim()||!(r.category===null||string(r.category))||
     !nonnegativeOrNull(r.metric_weight)||!nonnegativeOrNull(r.distance)||!nonnegativeOrNull(r.duration_seconds)||
     !Number.isInteger(r.reps)||r.reps<0||!Number.isSafeInteger(r.unit)||![0,1].includes(r.is_complete))fail();
  ids.add(r._id);
  return {sourceSetId:r._id,sourceExerciseId:r.exercise_id,date:r.date,exercise:r.exercise,category:r.category,complete:r.is_complete===1,notes:comments.get(r._id)??[],...parts(r)};
 });
 if(!workoutNotes.every(r=>date(r.date)&&string(r.comment))||
 !workoutTimes.every(r=>date(r.workout_date)&&[r.start_date_time,r.end_date_time].every(v=>v===null||(string(v)&&v.length<=100))))fail();
 const days=new Set([...rows.map(r=>r.date),...workoutNotes.map(r=>r.date),...workoutTimes.map(r=>r.workout_date)]);
 const counts={strength:0,timed:0,"distance-time-review":0,"requires-review":0,incomplete:0,dates:days.size,sets:rows.length};
 for(const r of rows){counts[r.kind]++;if(!r.complete)counts.incomplete++;}
 return {format:"fitnotes-android-v22",counts,rows,workoutNotes:workoutNotes.filter(r=>days.has(r.date)),workoutTimes};
}
export function formatStrength(row,target){
 if(row.kind!=="strength"||!["kg","lb"].includes(target))return null;
 return {weight:row.storedKg/(target==="lb"?0.45359237:1),unit:target,reps:row.reps,storedKg:row.storedKg,displayUnitIsPreference:true};
}
