import assert from "node:assert/strict";
import {test} from "node:test";
// A local compiler/runner resolves the same extensionless imports as Expo.
import {makeFitCopyPlan} from "../src/lib/fit-copy-plan.ts";

const base={date:"2026-12-10",name:"Example press",category:"Chest",weight:72.5,unit:"kg",reps:6,completed:true};
test("copy preserves repeats, units, row order and notes, with no completed sets",()=>{
 const {exercises,cannotCopy}=makeFitCopyPlan([
  {...base,detail:"first"},{...base,detail:"second"},{...base,summaryOnly:true},{...base,completed:false},
  {...base,date:"2026-12-11"},{date:base.date,name:"Example run",seconds:300,meters:1000}
 ],base.date);
 assert.equal(exercises.length,2);assert.deepEqual(cannotCopy,[]);
 assert.deepEqual(exercises[0].sets.map(s=>[s.unit,s.weight,s.note,s.complete]),[
  ["kg",72.5,"first",false],["kg",72.5,"second",false]
 ]);
 assert.deepEqual(exercises[1].sets.map(s=>[s.seconds,s.meters,s.complete]),[[300,1000,false]]);
});
test("copy catches unsupported sets and mixed types; explicitly selected exercises only",()=>{
 const result=makeFitCopyPlan([base,{...base,name:"Summary",summaryOnly:true},
  {date:base.date,name:"Example press",seconds:300},
  {date:base.date,name:"Example run",seconds:300,detail:"Distance not verified"},
  {date:base.date,name:"Example walk",seconds:300,meters:1000}],base.date,["summary","example press","example run"]);
 assert.deepEqual(result.exercises,[]);
 assert.deepEqual(result.cannotCopy.map(g=>[g.key,g.reason]),[
  ["example press","mixed-exercise-type"],["summary","missing-details"],["example run","missing-details"]
 ]);
});
