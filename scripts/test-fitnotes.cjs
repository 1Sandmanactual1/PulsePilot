const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const test = require("node:test");
const { fitNotesStorageKey, summarizeFitNotesCsv } = require("../src/lib/fitnotes.ts");

test("retains the imported sets, ordering, and kg conversion", () => {
  const csv = 'Date,Exercise,Category,Reps,Weight (kg),Comment\r\n2024-03-01,"Row, cable",Back,12,20,"first\r\nset"\r\n2024-03-01,"Row, cable",Back,5,40,last\r\n2024-02-30,Invalid date,Back,1,9,bad';
  const summary = summarizeFitNotesCsv("synthetic.csv", csv);
  assert.equal(summary.totalRows, 2);
  assert.equal(summary.totalSessions, 1);
  assert.deepEqual(summary.recentSessions[0].exercises[0].sets, [
    { weightLb: 44.09, reps: 12 }, { weightLb: 88.18, reps: 5 }
  ]);
});

test("does not truncate imported workout history to eight sessions", () => {
  const lines = Array.from({length: 12}, (_, i) => `2024-03-${String(i + 1).padStart(2, "0")},Row,5,100,lb`);
  const summary = summarizeFitNotesCsv("synthetic.csv", ["Date,Exercise,Reps,Weight,Weight Unit", ...lines].join("\n"));
  assert.equal(summary.recentSessions.length, 12);
  assert.equal(summary.recentSessions[0].exercises[0].sets[0].weightLb, 100);
});

test("keeps date and weekday unchanged in both Western and Eastern zones", () => {
  for (const zone of ["America/Chicago", "Pacific/Auckland"]) {
    const result = execFileSync(process.execPath, ["-e", "const s=require('./src/lib/fitnotes.ts').summarizeFitNotesCsv('test.csv','Date,Exercise,Reps,Weight (lb)\\n2024-03-01,Row,1,125'); console.log(s.recentSessions[0].date,s.recentSessions[0].weekday);"], { env: {...process.env, TZ: zone}, encoding: "utf8" });
    assert.equal(result.trim(), "2024-03-01 Friday");
  }
});

test("refuses a CSV with no usable dated exercise rows", () => {
  assert.throws(() => summarizeFitNotesCsv("wrong.csv", "Name,Email\nPat,pat@example.invalid"), /No dated exercise rows/);
});


test("uses distinct account storage keys without accepting legacy browser-wide history", () => {
  assert.equal(fitNotesStorageKey("qa/account"), "pulsepilot.fitnotes-summary.v2.qa%2Faccount");
  assert.notEqual(fitNotesStorageKey("qa/account"), fitNotesStorageKey("qa/account-2"));
  assert.notEqual(fitNotesStorageKey("qa/account"), "pulsepilot.fitnotes-summary");
});
