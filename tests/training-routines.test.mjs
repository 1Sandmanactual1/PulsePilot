import test from "node:test";
import assert from "node:assert/strict";
import {readRoutineBook,routineStorageKey,saveRoutine,templateInput} from "../src/lib/training-routines.ts";
const a="account:11111111-1111-4111-8111-111111111111";
const b="account:22222222-2222-4222-8222-222222222222";
const make=(id,name)=>({id,name,days:[{id:"day1",name:"Day 1",exercises:[{id:"press",name:"Press",category:"Chest",sets:[{weightLb:0,reps:6},{reps:5},{}]}]}]});
const create=()=>{const cache=new Map();return {getItem:async k=>cache.get(k)??null,setItem:async(k,v)=>cache.set(k,v)}};
test("preserves missing fields and explicit zero, rejects invalid weights and reps",()=>{
 assert.deepEqual(templateInput("0","5"),{weightLb:0,reps:5});
 assert.deepEqual(templateInput("",""),{});
 assert.equal(templateInput("20","-3"),null);assert.equal(templateInput("20","6.5"),null);
 assert.equal(templateInput("9999999","12"),null);
 assert.equal(templateInput("1e2","12"),null);
});
test("does not merge guest and account books or overwrite a stale routine",async()=>{
 const storage=create(), routine=make("alpha","Fictional Routine");
 await saveRoutine(storage,a,routine,null);
 await saveRoutine(storage,"guest",make("guest","Guest routine"),null);
 const updated={...routine,name:"Renamed"};await saveRoutine(storage,a,updated,routine);
 await assert.rejects(saveRoutine(storage,a,{...routine,name:"Stale overwrite"},routine),/another tab/);
 assert.equal(readRoutineBook(await storage.getItem(routineStorageKey(a)))[0].name,"Renamed");
 assert.equal(readRoutineBook(await storage.getItem(routineStorageKey("guest")))[0].name,"Guest routine");
 assert.deepEqual(readRoutineBook(await storage.getItem(routineStorageKey(b))),[]);
});
test("rejects duplicate template name and duplicate exercise inside a day",async()=>{
 const store=create(), one=make("one","Lift");await saveRoutine(store,a,one,null);
 const invalid=make("two","LIFT");await assert.rejects(saveRoutine(store,a,invalid,null),/duplicate/);
 const bad=make("three","Unique");
 bad.days[0].exercises.push({...bad.days[0].exercises[0],id:"other"});
 await assert.rejects(saveRoutine(store,a,bad,null),/duplicate/);
 assert.deepEqual(readRoutineBook(await store.getItem(routineStorageKey(a))),[one]);
});
