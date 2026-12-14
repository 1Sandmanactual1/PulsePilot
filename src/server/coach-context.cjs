"use strict";

const selectors = Object.freeze({
  goal: Object.freeze({ table: "user_profiles", owner: "id", columns: "id,goal", limit: 1 }),
  nutrition: Object.freeze({ table: "nutrition_daily_snapshots", owner: "user_id",
    columns: "user_id,snapshot_date,calories_target,calories_consumed,protein_grams,carbs_grams,fat_grams", date: "snapshot_date", limit: 14 }),
  checkIns: Object.freeze({ table: "weekly_check_ins", owner: "user_id", columns: "user_id,week_of,phase,feeling", date: "week_of", limit: 14 })
});

const matching = {
  nutrition: /\b(?:food|meals?|eat|eating|nutrition|calories?|protein|macros?|carbs?|fats?|diet)\b/i,
  checkIns: /\b(?:train(?:ing)?|workout|exercise|strength|routine|plateau|stronger|weaker|progress|recover(?:y)?)\b/i,
  goal: /\b(?:goals?|priorit(?:y|ies)|focus|stuck|progress|plateau)\b/i
};
const goalNames = new Set(["strength", "hypertrophy", "endurance", "fatloss", "flexibility", "general-health"]);

function day(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const time = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value ? value : null;
}
function loggedNumber(value, max) {
  return Number.isInteger(value) && value >= 0 && value <= max ? value : null;
}
function project(scope, rows, userId, start, end) {
  if (!Array.isArray(rows) || rows.length > selectors[scope].limit ||
      rows.some(r => !r || r[selectors[scope].owner] !== userId)) {
    return { status: "unavailable" };
  }
  if (scope === "goal") {
    // Existing profile schema seeds a default goal. No provenance flag distinguishes it from an intentional choice.
    const goal = rows[0]?.goal;
    return goalNames.has(goal) ? { status: "available", storedProfileGoal: goal, userConfirmed: false } : { status: "empty" };
  }
  const dates = new Set();
  const values = [];
  let nonUniqueDays = 0;
  const counts = new Map();
  for (const r of rows) {
    const date = day(r[selectors[scope].date]);
    if (!date || date < start || date > end) continue;
    if (scope === "nutrition") counts.set(date, (counts.get(date) || 0) + 1);
  }
  for (const r of rows) {
    const date = day(r[selectors[scope].date]);
    if (!date || date < start || date > end) continue;
    if (scope === "nutrition") {
      if (counts.get(date) > 1) {
        if (!dates.has(date)) { dates.add(date); nonUniqueDays++; }
        continue;
      }
      const nutrients = { caloriesTarget: loggedNumber(r.calories_target, 25000),
        caloriesLogged: loggedNumber(r.calories_consumed, 30000), proteinGrams: loggedNumber(r.protein_grams, 1500),
        carbsGrams: loggedNumber(r.carbs_grams, 1500), fatGrams: loggedNumber(r.fat_grams, 1500) };
      if (Object.values(nutrients).every(v => v === null)) continue;
      values.push({ date, ...nutrients });
    } else if (["start", "end"].includes(r.phase) && ["stronger", "same", "weaker"].includes(r.feeling)) {
      values.push({ weekOf: date, phase: r.phase, feeling: r.feeling });
    }
  }
  if (!values.length && !nonUniqueDays) return { status: "empty" };
  return { status: "available", records: values, ...(scope === "nutrition"
    ? { ambiguousDaysOmitted: nonUniqueDays, missingDaysAreNotZero: true, loggedDoesNotMeanCompleteIntake: true } : {}) };
}

async function buildCoachContext({ subject, message, includeLogs, now = new Date(), load }) {
  if (typeof subject !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(subject)) throw new Error("authenticated subject required");
  const question = typeof message === "string" ? message.trim() : "";
  if (!question || question.length > 1000) throw new Error("invalid question length");
  if (includeLogs !== true) return { personalContext: "off", sources: {}, excluded: ["device-only logs", "Garmin"] };
  const end = now.toISOString().slice(0, 10);
  const startDate = new Date(now);
  startDate.setUTCDate(startDate.getUTCDate() - 13);
  const start = startDate.toISOString().slice(0, 10);
  const scopes = Object.keys(selectors).filter(key => matching[key].test(question));
  const entries = await Promise.all(scopes.map(async key => {
    const selector = selectors[key];
    try { return [key, project(key, await load(selector, subject, { start, end }), subject, start, end)]; }
    catch { return [key, { status: "unavailable" }]; }
  }));
  return { personalContext: scopes.length ? "selected" : "notNeeded", window: { start, end }, sources: Object.fromEntries(entries),
    excluded: ["device-only logs", "Garmin"] };
}

module.exports = { buildCoachContext };
