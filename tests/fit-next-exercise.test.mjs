import assert from "node:assert/strict";
import {test} from "node:test";
import {nextPlannedExercise} from "../src/lib/fit-next-exercise.ts";
import {saveManualSetChange} from "../src/lib/manual-sets.ts";

const slot=(id,complete,plan={})=>({id,complete,plan});
const a=[slot("1",true),slot("2",false)],b=[slot("1",true),slot("2",true)];
const order=[{id:"earlier",slots:[slot("e",false)]},{id:"current",slots:b},{id:"done",slots:[slot("j",true)]},{id:"next",slots:[slot("n",false)]}];
test("final planned checkbox transition picks only the first later actionable exercise",()=>{
 assert.equal(nextPlannedExercise("current","2",a,b,order),"next");
 assert.equal(nextPlannedExercise("current","2",a,a,order),null);
 assert.equal(nextPlannedExercise("current","2",b,b,order),null);
 assert.equal(nextPlannedExercise("current","2",a,b,order.slice(0,3)),null);
 assert.equal(nextPlannedExercise("current","2",a,[...b,{id:"extra",complete:false}],order),null);
 assert.equal(nextPlannedExercise("current","2",[a[0],slot("2",false,{durationSeconds:30})],b,order),null);
});
test("no follow-on receipt on failed workout persistence",async()=>{
 let received=false;
 const store={async getItem(){return null;},async setItem(){throw Error("test failed save");}};
 const change={type:"add",set:{id:"planned",weightLb:25,reps:5,completed:true}};
 await assert.rejects(saveManualSetChange(store,"fixture","2026-12-15::Press",change,undefined,()=>{received=true;}),/failed save/);
 assert.equal(received,false);
});
