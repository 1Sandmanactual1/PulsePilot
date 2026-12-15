import assert from "node:assert/strict";
import {test} from "node:test";
import {saveManualSetChange,manualSetsKey} from "../src/lib/manual-sets.ts";
import {autoStartWorkoutClock,applyWorkoutClock,readWorkoutClock,manualWorkoutSeconds,workoutTimeSeconds,saveWorkoutClock,workoutClockKey} from "../src/lib/fit-workout-timer.ts";
test("a single active timer belongs to one day and retains elapsed time after storage reload",()=>{
 const day="2026-12-15",started=applyWorkoutClock(readWorkoutClock(null),day,{type:"start",now:10000});
 const saved=readWorkoutClock(JSON.stringify(started));
 assert.throws(()=>applyWorkoutClock(saved,"2026-12-14",{type:"start",now:15000}),/other workout/);
 assert.throws(()=>applyWorkoutClock(saved,day,{type:"stop",now:20000,expectedStart:9000}),/changed/);
 const stopped=applyWorkoutClock(saved,day,{type:"stop",now:75000,expectedStart:10000});
 assert.equal(stopped.active,null);assert.equal(workoutTimeSeconds(stopped.entries[day]),65);
});
test("manual times validate midnight explicitly and reject stale edits",()=>{
 assert.equal(manualWorkoutSeconds("23:50","00:15",true),1500);
 assert.throws(()=>manualWorkoutSeconds("23:50","00:15",false),/Next day/);
 assert.throws(()=>manualWorkoutSeconds("08:00","08:01",true),/within 24 hours/);
 const day="2026-12-15",x={type:"manual",start:"08:00",end:"08:40",nextDay:false,expected:null};
 const b=applyWorkoutClock(readWorkoutClock(null),day,x);
 assert.throws(()=>applyWorkoutClock(b,day,{...x,end:"08:41"}),/another view/);
});
test("storage isolates users, and two simultaneous start attempts cannot overwrite",async()=>{
 const m=new Map(),io={getItem:async k=>m.get(k)??null,setItem:async(k,v)=>m.set(k,v)};
 const key="account:11111111-1111-4111-8111-111111111111";
 const first=saveWorkoutClock(io,key,"2026-12-15",{type:"start",now:1000});
 const second=saveWorkoutClock(io,key,"2026-12-14",{type:"start",now:1500});
 const results=await Promise.allSettled([first,second]);
 assert.deepEqual(results.map(r=>r.status),["fulfilled","rejected"]);
 assert.equal(m.has(workoutClockKey("guest")),false);
});

test("opt-in auto start stays scoped and refuses old dates, repeats, and already saved times",async()=>{
 const records=new Map(), day="2026-12-15", scope="account:11111111-1111-4111-8111-111111111111";
 const store={async getItem(k){return records.get(k)??null;},async setItem(k,v){records.set(k,v);}};
 await autoStartWorkoutClock(store,scope,day,()=>day,1000);
 assert.equal(records.size,0);
 await saveWorkoutClock(store,scope,day,{type:"preference",enabled:true});
 await autoStartWorkoutClock(store,scope,"2026-12-14",()=>day,1000);
 await autoStartWorkoutClock(store,"guest",day,()=>day,1000);
 assert.deepEqual(JSON.parse(records.get(workoutClockKey(scope))),{active:null,entries:{},autoStart:true});
 await Promise.all([autoStartWorkoutClock(store,scope,day,()=>day,1100),autoStartWorkoutClock(store,scope,day,()=>day,1300)]);
 assert.equal(JSON.parse(records.get(workoutClockKey(scope))).active.startMs,1100);
 await saveWorkoutClock(store,scope,day,{type:"stop",now:2400,expectedStart:1100});
 const stopped=records.get(workoutClockKey(scope));
 await autoStartWorkoutClock(store,scope,day,()=>day,2600);
 assert.equal(records.get(workoutClockKey(scope)),stopped);
 assert.equal(JSON.parse(stopped).autoStart,true);
});

test("midnight at lock admission refuses the old day; manual start and automatic start cannot overwrite",async()=>{
 const records=new Map(), day="2026-12-15", tomorrow="2026-12-16", scope="guest";
 const store={async getItem(k){return records.get(k)??null;},async setItem(k,v){records.set(k,v);}};
 const key=workoutClockKey(scope);
 await saveWorkoutClock(store,scope,day,{type:"preference",enabled:true});
 let reads=0;
 await autoStartWorkoutClock(store,scope,day,()=>reads++===0?day:tomorrow,1000);
 assert.equal(JSON.parse(records.get(key)).active,null);
 await Promise.all([saveWorkoutClock(store,scope,day,{type:"start",now:1200}),autoStartWorkoutClock(store,scope,day,()=>day,1300)]);
 assert.equal(JSON.parse(records.get(key)).active.startMs,1200);
});

test("a durable strength receipt excludes unchecked, edits, old completions, and failed set writes",async()=>{
 const records=new Map(), key="2026-12-15::Press", owner="11111111-1111-4111-8111-111111111111";
 let failed=false,receipts=0;
 const store={async getItem(k){return records.get(k)??null;},async setItem(k,v){if(failed)throw Error("storage unavailable");records.set(k,v);}};
 const signal=()=>{receipts++;assert(JSON.parse(records.get(manualSetsKey(owner)))[key].some(r=>r.completed));};
 const row={id:"fixture",weightLb:55,reps:8,completed:false};
 await saveManualSetChange(store,owner,key,{type:"add",set:row},signal);
 await saveManualSetChange(store,owner,key,{type:"edit",id:row.id,fields:{weightLb:65,reps:8}},signal);
 assert.equal(receipts,0);
 failed=true;
 await assert.rejects(saveManualSetChange(store,owner,key,{type:"toggle",id:row.id},signal),/storage unavailable/);
 assert.equal(receipts,0);
 failed=false;
 await saveManualSetChange(store,owner,key,{type:"toggle",id:row.id},signal);
 await saveManualSetChange(store,owner,key,{type:"add",set:{...row,id:"second",completed:true}},signal);
 assert.equal(receipts,1);
});

test("a rejected timer write cannot roll back a committed first strength set",async()=>{
 const records=new Map(), day="2026-12-15", key=day+"::Press";
 const owner="11111111-1111-4111-8111-111111111111",scope="account:"+owner,clockKey=workoutClockKey(scope);
 let rejectTimer=false;
 const store={async getItem(k){return records.get(k)??null;},async setItem(k,v){if(rejectTimer&&k===clockKey)throw Error("timer storage unavailable");records.set(k,v);}};
 await saveWorkoutClock(store,scope,day,{type:"preference",enabled:true});
 const set={id:"durable",weightLb:50,reps:8,completed:true};
 let receipt=false;
 await saveManualSetChange(store,owner,key,{type:"add",set},()=>{receipt=true;});
 assert.equal(receipt,true);
 const bytes=records.get(manualSetsKey(owner));
 rejectTimer=true;
 await assert.rejects(autoStartWorkoutClock(store,scope,day,()=>day,1000),/timer storage unavailable/);
 assert.equal(records.get(manualSetsKey(owner)),bytes);
 assert.equal(JSON.parse(records.get(clockKey)).active,null);
});
