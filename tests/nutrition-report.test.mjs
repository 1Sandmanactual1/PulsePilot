import { test } from "node:test";
import assert from "node:assert/strict";
import { accountReportRows, buildNutritionReport, guestReportRows, isReportDay, moveReportDay, reportChartPeriods } from "../src/lib/nutrition-report.ts";

const clear = {calories:0,protein:0,carbohydrates:0,fat:0};
const row = (id,name,date,values) => ({...clear,...values,id,name,date});
const fixtures = [
  row("1","Bean toast","2026-12-11",{calories:100,protein:9}),
  row("2"," bean  toast ","2026-12-12",{calories:80,protein:8}),
  row("3","Honey oat","2026-12-12",{calories:230,protein:1}),
  row("4","Water","2026-12-10",{}),
  row("5","Out of range","2026-12-05",{calories:900,protein:90}),
  row("6","Invalid","2026-02-30",{calories:900,protein:90})
];
test("seven-day and daily rankings follow metric and counted portions",()=>{
  const rows=guestReportRows(fixtures);
  const week=buildNutritionReport(rows,"2026-12-12",7,"calories");
  assert.equal(week.total,410);
  assert.deepEqual(week.ranked.map(x=>[x.name,x.amount,x.entries.length]),[["Honey oat",230,1],["Bean toast",180,2]]);
  const protein=buildNutritionReport(rows,"2026-12-12",7,"protein");
  assert.equal(protein.ranked[0].amount,17);
  assert.equal(protein.ranked[0].name,"Bean toast");
  const day=buildNutritionReport(rows,"2026-12-12",1,"calories");
  assert.equal(day.total,310);
  assert.equal(day.ranked[1].amount,80);
  assert.equal(week.days.length,7);
  assert.equal(week.undated,1);
});
test("a verified zero, missing nutrient, empty date and undated legacy record are not interchangeable",()=>{
  const rows=accountReportRows([
    {id:"a",name:"Water",meal:"lunch",recordedOn:"2026-12-10",calories:0,proteinGrams:0,carbsGrams:0,fatGrams:0},
    {id:"b",name:"Dated partial",meal:"dinner",recordedOn:"2026-12-11",calories:75,carbsGrams:3},
    {id:"c",name:"Undated",meal:"breakfast",calories:260,proteinGrams:8,carbsGrams:5,fatGrams:7}
  ]);
  const view=buildNutritionReport(rows,"2026-12-12",7,"protein");
  assert.equal(view.total,0);
  assert.equal(view.days[4].amount,0);
  assert.equal(view.days[5].amount,null);
  assert.equal(view.days[5].missing,1);
  assert.equal(view.days[6].meals,0);
  assert.equal(view.undated,1);
  assert.equal(view.ranked.length,0);
  const kcal=buildNutritionReport(rows,"2026-12-12",7,"calories");
  assert.equal(kcal.total,75);
  assert.equal(kcal.ranked[0].entries[0].meal,"dinner");
  assert.equal(buildNutritionReport([],"2026-12-12",1,"calories").total,null);
});
test("date validity and shifting are date-only across leap and clock-change boundaries",()=>{
  assert.equal(isReportDay("2026-02-29"),false);
  assert.equal(isReportDay("2024-02-29"),true);
  assert.equal(isReportDay("2024-2-9"),false);
  assert.equal(moveReportDay("2024-03-01",-1),"2024-02-29");
  assert.equal(moveReportDay("2026-11-01",1),"2026-11-02");
});

test("30/90-day reports include their boundary dates but not future or earlier logs",()=>{
  const rows=guestReportRows([
    row("old","Too old","2026-09-20",{calories:888}),
    row("quarter","Quarter edge","2026-09-21",{calories:15}),
    row("month","Month edge","2026-11-20",{calories:30}),
    row("zero","Measured zero","2026-12-13",{calories:0}),
    row("last","Ending day","2026-12-19",{calories:10}),
    row("future","Future","2026-12-20",{calories:999})
  ]);
  const results=[1,7,30,90].map(days=>buildNutritionReport(rows,"2026-12-19",days,"calories"));
  assert.deepEqual(results.map(r=>r.total),[10,10,40,55]);
  const report=results[3];
  assert.equal(report.daysWithAmounts,4);
  assert.equal(report.daysWithEntries,4);
  assert.equal(report.days.length,90);
  assert.equal(report.days.at(-1).date,"2026-12-19");
  const buckets=reportChartPeriods(report.days,7);
  assert.equal(buckets.length,13);
  assert.equal(buckets[0].length,6);
  assert.equal(buckets.at(-1).end,"2026-12-19");
  assert.equal(buckets.some(bucket=>bucket.amount===null),true);
  assert.equal(buckets.reduce((sum, bucket)=>sum+(bucket.amount??0),0),55);
  const earliest=buildNutritionReport([], "1900-01-01",90,"calories");
  assert.deepEqual(earliest.days.map(d=>d.date),["1900-01-01"]);
  assert.equal(earliest.total,null);
  assert.deepEqual(reportChartPeriods(earliest.days,7),[{start:"1900-01-01",end:"1900-01-01",length:1,amount:null,withAmounts:0,withEntries:0}]);
});
