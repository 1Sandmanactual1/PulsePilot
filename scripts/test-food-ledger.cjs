const assert = require("node:assert/strict");
const test = require("node:test");
const { foodLedgerKey, decodeFoodLedger, summarizeFoodLog, updateFoodLedger } = require("../src/lib/food-ledger.ts");

const food = { id:"fixture-meal-a", name:"Synthetic salad", meal:"lunch", calories:123, proteinGrams:4, carbsGrams:5, fatGrams:6 };
function memoryStore(initial = []) {
  const values = new Map(initial);
  const accessed = [];
  return {
    values, accessed,
    getItem: async (key) => {accessed.push(key); return values.get(key) ?? null;},
    setItem: async (key, value) => void values.set(key, value)
  };
}

test("retains unscoped legacy bytes without reading or adopting them into any account", async () => {
  const legacy = [["pulsepilot.food-log","one"],["pulsepilot.saved-foods","two"],["pulsepilot.saved-meals","three"],["pulsepilot.recipes","four"]];
  const store = memoryStore(legacy);
  await updateFoodLedger(store, "account/a", (old) => ({...old, foodLog: [food]}));
  const other = decodeFoodLedger(await store.getItem(foodLedgerKey("account/b")));
  assert.deepEqual(other.foodLog, []);
  assert.deepEqual(store.accessed, [foodLedgerKey("account/a"), foodLedgerKey("account/b")]);
  assert.deepEqual(legacy.map(([key]) => [key, store.values.get(key)]), legacy);
});

test("serializes writes and preserves every ingredient of a copied food or meal", async () => {
  const storage = memoryStore();
  await Promise.all([
    updateFoodLedger(storage, "a", (old) => ({...old, foodLog: [...old.foodLog, food]})),
    updateFoodLedger(storage, "a", (old) => ({...old, savedMeals: [{id:"qa-template",name:"QA only",meal:"lunch",items:old.foodLog}]})),
    updateFoodLedger(storage, "a", (old) => ({...old, foodLog: [...old.foodLog, {...food,id:"extra"}]}))
  ]);
  const ledger = decodeFoodLedger(await storage.getItem(foodLedgerKey("a")));
  assert.deepEqual(ledger.savedMeals[0].items, [food]);
  assert.equal(ledger.foodLog.length, 2);
  assert.deepEqual(summarizeFoodLog(ledger.foodLog), {caloriesConsumed:246,proteinGrams:8,carbsGrams:10,fatGrams:12});
  assert.deepEqual(summarizeFoodLog([]), {caloriesConsumed:0,proteinGrams:0,carbsGrams:0,fatGrams:0});
});

test("does not overwrite unreadable account data or transform invalid entries into success", async () => {
  const key = foodLedgerKey("a");
  const store = memoryStore([[key,"invalid"]]);
  await assert.rejects(updateFoodLedger(store, "a", () => {throw new Error("must not mutate corruption");}), SyntaxError);
  assert.equal(store.values.get(key), "invalid");
  store.values.delete(key);
  await assert.rejects(updateFoodLedger(store, "a", (old) => ({...old, foodLog:[{...food,calories:-4}]})));
  assert.equal(store.values.has(key), false);
  await assert.rejects(updateFoodLedger({...store,setItem: async()=>{throw new Error("storage full");}}, "a", (old) => ({...old, foodLog:[food]})), /storage full/);
  assert.equal(store.values.has(key), false);
});

test("day totals exclude every other calendar date and preserve undated entries without a guessed date", () => {
  const { partitionFoodDiary } = require("../src/lib/food-ledger.ts");
  const yesterday = { ...food, id:"prior", loggedOn:"2026-12-07", calories:61 };
  const today = { ...food, id:"current", loggedOn:"2026-12-08", calories:129 };
  const tomorrow = { ...food, id:"later", loggedOn:"2026-12-09", calories:103 };
  const raw = JSON.stringify({foodLog:[yesterday, today, tomorrow, food],savedFoods:[],savedMeals:[],recipes:[]});
  const fixture = decodeFoodLedger(raw);
  const days = partitionFoodDiary(fixture.foodLog, "2026-12-08");
  assert.equal(summarizeFoodLog(days.current).caloriesConsumed, 129);
  assert.deepEqual(days.otherDays.map((entry)=>entry.date), ["2026-12-09","2026-12-07"]);
  assert.deepEqual(days.undated, [food]);
  assert.equal(Object.hasOwn(days.undated[0],"loggedOn"), false);
  assert.equal(summarizeFoodLog(partitionFoodDiary(fixture.foodLog,"2026-12-10").current).caloriesConsumed, 0);
  assert.throws(()=>decodeFoodLedger(raw.replace("2026-12-07","2026-02-30")));
});

test("uses the device calendar date, including opposite sides of the same UTC midnight", () => {
  const { execFileSync } = require("node:child_process");
  const code = "const f=require('./src/lib/food-ledger.ts');const now=new Date('2026-12-08T05:59:30Z');console.log(f.localFoodDay(now), f.foodDayRefreshDelay(now));";
  assert.equal(execFileSync(process.execPath,["-e",code],{env:{...process.env,TZ:"America/Chicago"}, encoding:"utf8"}).trim(),"2026-12-07 30000");
  assert.equal(execFileSync(process.execPath,["-e",code],{env:{...process.env,TZ:"Pacific/Auckland"}, encoding:"utf8"}).trim(),"2026-12-08 60000");
});
