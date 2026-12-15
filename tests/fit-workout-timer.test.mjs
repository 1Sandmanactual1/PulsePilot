import assert from "node:assert/strict";
import {test} from "node:test";
import {applyWorkoutClock,readWorkoutClock,manualWorkoutSeconds,workoutTimeSeconds,saveWorkoutClock,workoutClockKey} from "../src/lib/fit-workout-timer.ts";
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
