import assert from "node:assert/strict";
import {test} from "node:test";
import {applyTimedChange,decodeTimedHistory,formatTimedDuration,previousTimedSet,readTimedFields,saveTimedChange,timedDistance,timedScopeKey,timedSetKey} from "../src/lib/fit-timed-sets.ts";

const day=timedSetKey("2026-12-15","Running (Outdoor)");
const row=(id,seconds=95)=>({id,seconds,meters:1609.344,complete:false});
test("typed distance and time round-trip without guessing units",()=>{
 assert.deepEqual(readTimedFields({time:"1:01:05",distance:"1"},"distance-time","mi"),{seconds:3665,meters:1609.344});
 assert.deepEqual(readTimedFields({time:"95",distance:".5"},"distance-time","km"),{seconds:95,meters:500});
 assert.deepEqual(readTimedFields({time:"1:35",distance:"irrelevant"},"time-only","mi"),{seconds:95});
 assert.equal(formatTimedDuration(3665),"1:01:05");
 assert.equal(formatTimedDuration(95),"1:35");
 assert.equal(timedDistance(1609.344,"mi"),"1");
 assert.equal(timedDistance(undefined,"mi"),"");
 for(const [time,distance] of [["0","1"],["1:60","1"],["1::05","1"],["Infinity","1"],["30","0"],["30","1e2"],["30","-1"]])
  assert.throws(()=>readTimedFields({time,distance},"distance-time","mi"));
});
test("tap-to-edit does not check the set; checkbox changes only completion",()=>{
 const a=applyTimedChange({},day,{type:"add",set:row("a")});
 const b=applyTimedChange(a,day,{type:"edit",id:"a",seconds:120,meters:1250});
 const c=applyTimedChange(b,day,{type:"toggle",id:"a"});
 assert.deepEqual(a[day],[row("a")]);
 assert.deepEqual(b[day],[{id:"a",seconds:120,meters:1250,complete:false}]);
 assert.deepEqual(c[day],[{id:"a",seconds:120,meters:1250,complete:true}]);
 assert.throws(()=>applyTimedChange(b,day,{type:"edit",id:"a",seconds:120}));
 assert.deepEqual(applyTimedChange(c,day,{type:"delete",id:"a"}),{});
});
test("prior dates, repeated sets and accounts remain separate across saves",async()=>{
 const data=new Map();
 const storage={getItem:async k=>data.get(k)??null,setItem:async(k,v)=>void data.set(k,v)};
 const previous=timedSetKey("2026-12-14","Running (Outdoor)");
 await saveTimedChange(storage,"account:a",previous,{type:"add",set:row("first")});
 await Promise.all(["one","two"].map(id=>saveTimedChange(storage,"account:a",day,{type:"add",set:row(id)})));
 await saveTimedChange(storage,"guest",day,{type:"add",set:row("guest")});
 let a=decodeTimedHistory(await storage.getItem(timedScopeKey("account:a")));
 assert.deepEqual(a[day].map(s=>s.id),["one","two"]);
 assert.equal(a[previous][0].id,"first");
 assert.equal(decodeTimedHistory(await storage.getItem(timedScopeKey("guest")))[day][0].id,"guest");
 assert.deepEqual(decodeTimedHistory(await storage.getItem(timedScopeKey("account:b"))),{});
});
test("malformed storage is not rewritten",async()=>{
 const original='{"2026-12-15::Test":[{"complete":false,"id":"x","seconds":0}]}';
 let writes=0;
 await assert.rejects(saveTimedChange({getItem:async()=>original,setItem:async()=>{writes++;}},"guest",day,{type:"add",set:row("z")}));
 assert.equal(writes,0);
});

test("prefill takes first completed set from latest eligible earlier workout",()=>{
 const h={
  [timedSetKey("2026-12-13","Running (Outdoor)")]:[{...row("old"),complete:true}],
  [timedSetKey("2026-12-14","Running (Outdoor)")]:[row("planned"),{...row("first"),complete:true},{...row("second"),complete:true}],
  [timedSetKey("2026-12-15","Running (Outdoor)")]:[{...row("today"),complete:true}],
  [timedSetKey("2026-12-14","Walking")]:[{...row("other"),complete:true}],
 };
 assert.equal(previousTimedSet(h,"2026-12-15","Running (Outdoor)","distance-time")?.id,"first");
 assert.equal(previousTimedSet(h,"2026-12-15","Running (Outdoor)","time-only"),undefined);
});
test("mixed-validity copy never partially writes, and an outdated edit refuses to overwrite",async()=>{
 const original=JSON.stringify({[day]:[row("exists")]});
 const storage={getItem:async()=>original,setItem:async()=>assert.fail("must not write partial or stale changes")};
 await assert.rejects(saveTimedChange(storage,"guest",day,{type:"add-many",sets:[row("good"),row("invalid",0)]}));
 await assert.rejects(saveTimedChange(storage,"guest",day,{type:"edit",id:"exists",seconds:101,meters:1609,
  expected:{seconds:96,meters:1609.344}}),/changed/);
});
