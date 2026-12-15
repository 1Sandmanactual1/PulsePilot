import assert from "node:assert/strict";
import {test} from "node:test";
import {summarizeWorkoutDurations} from "../src/lib/fit-workout-duration.ts";
import {readWorkoutClock} from "../src/lib/fit-workout-timer.ts";
test("date-only totals use Monday and month of the saved workout, not elapsed-time boundaries",()=>{
 const raw={active:{day:"2027-01-03",startMs:100000},entries:{
  "2026-12-31":{kind:"manual",start:"23:50",end:"00:15",nextDay:true},
  "2027-01-01":{kind:"timer",startMs:100000,endMs:700000},
  "2027-01-04":{kind:"manual",start:"09:00",end:"10:00",nextDay:false},
 }};
 const book=readWorkoutClock(JSON.stringify(raw));
 assert.deepEqual(summarizeWorkoutDurations(book,"day").map(v=>[v.date,v.seconds]),[["2027-01-04",3600],["2027-01-01",600],["2026-12-31",1500]]);
 assert.deepEqual(summarizeWorkoutDurations(book,"week"),[{date:"2027-01-04",seconds:3600,workouts:1},{date:"2026-12-28",seconds:2100,workouts:2}]);
 assert.deepEqual(summarizeWorkoutDurations(book,"month"),[{date:"2027-01-01",seconds:4200,workouts:2},{date:"2026-12-01",seconds:1500,workouts:1}]);
 assert.deepEqual(summarizeWorkoutDurations(readWorkoutClock(null),"week"),[]);
});
