const assert = require("node:assert/strict");
const test = require("node:test");
const { applySetChange, decodeManualSets, manualSetsKey, saveManualSetChange, sessionKey, splitSessionKey } = require("../src/lib/manual-sets.ts");

const key = sessionKey("2026-12-08", "QA::Row");
const first = { id: "qa-1", weightLb: 37.5, reps: 9, completed: false };
function memoryStorage() {
  const values = new Map();
  return { values, getItem: async (k) => values.get(k) ?? null, setItem: async (k, v) => void values.set(k, v) };
}

test("stores independent account and date histories without treating unscoped data as owned", async () => {
  const storage = memoryStorage();
  storage.values.set("pulsepilot.manual-sets", JSON.stringify({ [key]: [first] }));
  assert.deepEqual(splitSessionKey(key), ["2026-12-08", "QA::Row"]);
  const one = await saveManualSetChange(storage, "qa/account", key, { type: "add", set: first });
  assert.deepEqual(decodeManualSets(await storage.getItem(manualSetsKey("qa/account"))), one);
  assert.deepEqual(decodeManualSets(await storage.getItem(manualSetsKey("other"))), {});
  assert.equal(storage.values.size, 2);
});

test("applies concurrent add/edit and deletes only the named set", async () => {
  const nextKey = sessionKey("2026-12-09", "QA::Row");
  const storage = memoryStorage();
  await Promise.all([
    saveManualSetChange(storage, "a", key, { type: "add", set: first }),
    saveManualSetChange(storage, "a", nextKey, { type: "add", set: { ...first, id: "qa-2" } }),
    saveManualSetChange(storage, "a", key, { type: "edit", id: first.id, fields: { weightLb: 40, reps: 8 } })
  ]);
  const toggled = await saveManualSetChange(storage, "a", key, { type: "toggle", id: first.id });
  assert.deepEqual(toggled[key], [{ ...first, weightLb: 40, reps: 8, completed: true }]);
  const remaining = await saveManualSetChange(storage, "a", key, { type: "delete", id: first.id });
  assert.deepEqual(remaining, { [nextKey]: [{ ...first, id: "qa-2" }] });
  assert.throws(() => applySetChange(remaining, key, { type: "delete", id: first.id }), /no longer exists/);
});

test("rejects unreadable saved data and never overwrites it", async () => {
  const storage = memoryStorage();
  const storedKey = manualSetsKey("qa");
  storage.values.set(storedKey, "bad-json");
  await assert.rejects(saveManualSetChange(storage, "qa", key, { type: "add", set: first }));
  assert.equal(storage.values.get(storedKey), "bad-json");
  const prior = { [key]: [first] };
  assert.throws(() => applySetChange(prior, key, { type: "edit", id: first.id, fields: { weightLb: -1, reps: 9 } }));
  assert.deepEqual(prior[key], [first]);
});
