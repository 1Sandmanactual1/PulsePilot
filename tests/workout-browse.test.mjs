import {test} from "node:test";
import assert from "node:assert/strict";
import {civilDate,indexWorkouts,filterWorkouts,exerciseDays,metricValue,firstDateForMonths,monthCells} from "../src/lib/workout-browse.ts";

const rows=[
  {name:"Press",date:"2026-12-07",category:"Chest",weight:100,reps:5,unit:"lb",completed:true},
  {name:"Press",date:"2026-12-07",category:"Chest",weight:100,reps:5,unit:"lb",completed:true},
  {name:"press",date:"2026-12-07",category:"Chest",weight:49,reps:7,unit:"kg",completed:true},
  {name:"Press",date:"2026-12-07",category:"Chest",summaryOnly:true},
  {name:"Row",date:"2026-12-07",category:"Back",weight:100,reps:7,unit:"lb"},
  {name:"Press",date:"2026-12-10",category:"Chest",weight:120,reps:5,unit:"lb",completed:false},
  {name:"Run",date:"2026-11-12",category:"Cardio",seconds:1200,meters:5000},
  {name:"Walk",date:"2026-02-30",category:"Cardio",seconds:20}
];
test("calendar counts distinct actual dates, ignores planned and invalid dates",()=>{
  assert.equal(civilDate("2026-02-30"),false);
  assert.equal(civilDate("2028-02-29"),true);
  const days=indexWorkouts(rows);assert.deepEqual(days.map(d=>d.date),["2026-12-07","2026-11-12"]);
  assert.equal(exerciseDays(days,"press")[0].exercise.items.length,3);
});
test("single and combined filters preserve historical workout detail",()=>{
  const days=indexWorkouts(rows);
  assert.equal(filterWorkouts(days,["Chest","Cardio"],false,"").length,2);
  assert.equal(filterWorkouts(days,["Chest","Cardio"],true,"").length,0);
  const [d]=filterWorkouts(days,["Chest","Back"],true,"pr");
  assert.deepEqual(d.exercises.map(e=>e.name),["Press","Row"]);
});
test("metrics keep units apart and do not invent missing data",()=>{
  const press=exerciseDays(indexWorkouts(rows),"press")[0].exercise.items;
  const run=exerciseDays(indexWorkouts(rows),"run")[0].exercise.items;
  assert.equal(metricValue(press,"weight","kg"),49);
  assert.equal(metricValue(press,"volume","lb"),1000);
  assert.equal(metricValue(press,"reps","kg"),17);
  assert.equal(metricValue(run,"duration","lb"),20);
  assert.equal(metricValue(run,"distance","lb"),5);
  assert.equal(metricValue(run,"weight","lb"),null);
  assert.equal(metricValue([{name:"P",date:"2026-11-12",weight:100,unit:"lb",reps:15}],"estimated","lb"),null);
});
test("civil month math handled at leap, new-year and month-end boundaries",()=>{
  assert.equal(monthCells("2026-01")[0],"2025-12-28");
  assert.equal(monthCells("2026-01").length,42);
  assert.equal(firstDateForMonths("2026-03-31",1),"2026-02-28");
  assert.equal(firstDateForMonths("2028-03-31",1),"2028-02-29");
});
