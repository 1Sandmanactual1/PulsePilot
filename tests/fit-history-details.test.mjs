import assert from "node:assert/strict";
import {test} from "node:test";
import {historyMeasurementKind,singleSetDetails,workoutSetDetails} from "../src/lib/fit-history-details.ts";
const base={date:"2026-12-15",name:"Fixture"};
test("one logged interval uses its own speed and pace",()=>{
 assert.deepEqual(singleSetDetails({...base,meters:2000,seconds:600}),[
  {label:"Speed",value:12,unit:"km/h"},{label:"Pace",value:300,unit:"s/km"}
 ]);
 assert.deepEqual(singleSetDetails({...base,seconds:84}),[{label:"Duration",value:84,unit:"s"}]);
 assert.deepEqual(singleSetDetails({...base,seconds:84,meters:0}).map(m=>m.label),["Duration"]);
});
test("strength stats preserve source units and do not estimate beyond supported reps",()=>{
 assert.deepEqual(singleSetDetails({...base,weight:50,unit:"kg",reps:1}),[
  {label:"Estimated 1RM",value:50,unit:"kg"},{label:"Set Volume",value:50,unit:"kg"}
 ]);
 assert.deepEqual(singleSetDetails({...base,weight:50,unit:"kg",reps:20}).map(m=>m.label),["Set Volume"]);
});
test("workout totals omit planned and summary rows without mixing load units",()=>{
 assert.deepEqual(workoutSetDetails([
  {...base,weight:100,unit:"lb",reps:8},{...base,weight:40,unit:"kg",reps:8},
  {...base,weight:100,unit:"lb",reps:200,completed:false},{...base,meters:1000,seconds:300},
  {...base,meters:9000,summaryOnly:true},{...base,seconds:100}
 ]),[
  {label:"Total Volume",value:800,unit:"lb"},{label:"Total Volume",value:320,unit:"kg"},
  {label:"Total Reps",value:16,unit:"reps"},{label:"Total Distance",value:1,unit:"km"},
  {label:"Total Duration",value:400,unit:"s"}
 ]);
});

test("copy recognizes measured type and rejects unverified distances and plans",()=>{
 assert.equal(historyMeasurementKind({...base,seconds:80,meters:160}),"distance-time");
 assert.equal(historyMeasurementKind({...base,seconds:80}),"time-only");
 assert.equal(historyMeasurementKind({...base,seconds:80,detail:"Distance not verified"}),null);
 assert.equal(historyMeasurementKind({...base,weight:80,unit:"lb",reps:6,completed:false}),null);
});
