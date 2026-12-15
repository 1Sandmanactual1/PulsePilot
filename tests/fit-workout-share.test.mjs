import assert from "node:assert/strict";
import {test} from "node:test";
import {workoutShareGroups,renderWorkoutShare} from "../src/lib/fit-workout-share.ts";
const day="2026-12-15";
const rows=[
 {date:day,name:"Press",weight:100,unit:"lb",reps:5,detail:"private note"},
 {date:day,name:"Press",weight:100,unit:"lb",reps:5},
 {date:day,name:"Row",weight:50,unit:"kg",reps:4},
 {date:day,name:"Run",seconds:300,meters:1000},
 {date:day,name:"Planned",weight:1000,unit:"kg",reps:20,completed:false},
 {date:day,name:"Import-only receipt",summaryOnly:true}
];
test("outputs only explicitly selected sets, retains repeated sets as distinct, and never includes private notes",()=>{
 const groups=workoutShareGroups(rows,day);
 assert.equal(groups[0].sets.length,2);
 const result=renderWorkoutShare(day,groups,new Set([groups[0].sets[1].id,groups[1].sets[0].id]),{totalSets:true,totalVolume:true});
 assert.match(result,/2\. 100 lb × 5 reps/);
 assert.match(result,/Total sets: 2/);
 assert.match(result,/500 lb \+ 200 kg/);
 assert.doesNotMatch(result,/private note|Planned|Import-only receipt|Run/);
 assert.equal(renderWorkoutShare(day,groups,new Set(),{totalSets:true,totalVolume:true}),"");
});
