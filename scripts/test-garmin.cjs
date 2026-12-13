const assert = require("node:assert/strict");
const test = require("node:test");
const { readGarminRow, getVitalAverages, formatGarminReading, isRecentGarminReading } = require("../src/lib/garmin.ts");

test("retains known wearable data and represents missing values as missing", () => {
  const row = readGarminRow({metric_date:"2026-12-07", sleep_hours:"6.5", steps:0, resting_heart_rate:null, body_battery:"", stress_level:"invalid"});
  assert.equal(row.sleepHours, 6.5);
  assert.equal(row.steps, 0);
  assert.equal(row.restingHeartRate, null);
  assert.equal(row.bodyBattery, null);
  assert.equal(row.stressLevel, null);
  assert.equal(readGarminRow({metric_date:"2026-12-07"}), null);
  assert.equal(formatGarminReading(row.restingHeartRate, " bpm"), "No reading");
  assert.equal(formatGarminReading(row.steps), "0");
});

test("averages only readings present in the previous seven calendar days and identifies stale snapshots", () => {
  const now = new Date(2026,11,8,12);
  const history = [
    readGarminRow({metric_date:"2026-12-08", resting_heart_rate:55, steps:0}),
    readGarminRow({metric_date:"2026-12-06", sleep_hours:"7.5", steps:2000}),
    readGarminRow({metric_date:"2026-11-30", resting_heart_rate:99, body_battery:90}),
  ];
  const averages = getVitalAverages(history, now);
  assert.equal(averages.daily.date, "2026-12-08");
  assert.equal(averages.weekly.restingHeartRate, 55);
  assert.equal(averages.weekly.bodyBattery, null);
  assert.equal(averages.weekly.sleepHours, 7.5);
  assert.equal(averages.weekly.steps, 1000);
  assert.equal(isRecentGarminReading("2026-11-30", now), false);
  assert.equal(isRecentGarminReading("2026-12-07", now), true);
  assert.equal(getVitalAverages([{...history[0], source:"demo"}], now), null);
});
