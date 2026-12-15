import assert from "node:assert/strict";
import {test} from "node:test";
import {buildWorkoutAnalysis,volumeIn} from "../src/lib/fit-workout-analysis.ts";
const press={date:"2025-12-31",name:"Press",category:"Chest",unit:"lb",weight:100,reps:5,historySetId:"a",historySetKind:"strength"};
const rows=[press,{...press},{...press,completed:false,historySetId:"plan"},
 {date:"2025-12-31",name:"Row",category:"Back",unit:"kg",weight:50,reps:4},
 {date:"2025-12-31",name:"Run",category:"Cardio",seconds:540,meters:1800},
 {...press,date:"2026-01-01",historySetId:"b"},{date:"2026-01-02",name:"summary",summaryOnly:true},
 {...press,date:"2026-02-30"}];
test("yearly totals exclude planned sets, keep units explicit, and deduplicate stable IDs only",()=>{
 const y=buildWorkoutAnalysis(rows,"year");
 assert.deepEqual(y.map(x=>[x.period,x.workouts,x.sets,x.strengthSets,x.timedSets]),[["2025",1,3,2,1],["2026",2,1,1,0]]);
 assert.equal(y[0].volumeLb,500);assert.equal(y[0].volumeKg,200);
 assert.ok(Math.abs(volumeIn(y[0],"kg")-426.796185)<1e-9);
});
test("category and exact exercise filters affect workout and set denominators",()=>{
 const rows2=[...rows,{...press,historySetId:"another-intentional-set"}];
 const sorted=buildWorkoutAnalysis(rows2,"year",{category:"chest",exercise:"PRESS"});
 assert.deepEqual(sorted.map(x=>[x.workouts,x.sets]),[[1,2],[1,1]]);
 assert.deepEqual(buildWorkoutAnalysis(rows2,"month",{category:"Chest",exercise:"Row"}),[]);
});
test("weekly breakdown follows civil Monday dates across a year boundary",()=>{
 const [a]=buildWorkoutAnalysis(rows,"week",{exercise:"Press"});
 assert.equal(a.period,"2025-12-29");assert.equal(a.workouts,2);
});
