const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createHandler } = require("../api/food-data");
const { isFoodLabel, portionTotals } = require("../src/lib/branded-food-label.ts");

const demo = { fdcId: 101, dataType: "Branded", description: "Fictional oat squares",
  brandName: "Synthetic Label Co", marketCountry: "United States", gtinUpc: "123456789012",
  publishedDate: "2026-01-01", servingSize: 30, servingSizeUnit: "g",
  labelNutrients: { calories: { value: 120 }, protein: { value: 4.2 }, carbohydrates: { value: 19.5 }, fat: { value: 0 } },
  foodNutrients: [{ unitName: "KCAL", value: 400 }], privateUnexpected: "omit me" };
const env = { VERCEL_ENV: "preview", USDA_FDC_LOOKUP_ENABLED: "true", USDA_FDC_API_KEY: "synthetic-key-never-echo" };
function upstream(value, status = 200) {
  return { ok: status < 400, status, json: async () => value };
}
async function invoke({ body = { action: "search", query: "oat squares" }, method = "POST", extra = {},
  envValue = env, request = async () => upstream({ foods: [demo] }) } = {}) {
  const result = { headers: {} };
  await createHandler({ env: envValue, request })({ body, method, headers: { "content-type": "application/json", ...extra } }, {
    setHeader(key, value) { result.headers[key] = value; },
    status(value) { result.status = value; return this; },
    json(value) { result.body = value; return this; }
  });
  return result;
}
test("key + explicit rollout guard: disabled requests make no upstream call", async () => {
  let calls = 0;
  const request = async () => { calls += 1; return upstream({ foods: [] }); };
  for (const envValue of [{ ...env, VERCEL_ENV: "production" }, {}, { USDA_FDC_API_KEY: "only-key" }, { USDA_FDC_LOOKUP_ENABLED: "true" }]) {
    assert.equal((await invoke({ envValue, request })).status, 503);
  }
  assert.equal(calls, 0);
});
test("rejects bad method, cross-origin browser requests and unsupported body type", async () => {
  assert.equal((await invoke({ method: "GET" })).status, 405);
  assert.equal((await invoke({ extra: { "sec-fetch-site": "cross-site" } })).status, 403);
  assert.equal((await invoke({ extra: { "content-type": "application/xml" } })).status, 415);
});
test("does not accept additional user/session/diet fields, excessive strings or URLs as IDs", async () => {
  const cases = [{ action: "search", query: "oat", accountId: "person" }, { action: "search", query: "a".repeat(81) },
    { action: "search", query: "abc\n123" }, { action: "label", fdcId: "https://other.invalid" },
    { action: "label", fdcId: 0 }, "not JSON"];
  for (const body of cases) {
    const result = await invoke({ body, request: async () => assert.fail("unexpected request") });
    assert.equal(result.status, 400);
  }
});
test("calls only USDA and returns bounded deduplicated branded product labels", async () => {
  const result = await invoke({ body: { action: "search", query: "  oats   and milk  " }, request: async (url, options) => {
    assert.equal(url.origin, "https://api.nal.usda.gov");
    assert.equal(url.pathname, "/fdc/v1/foods/search");
    assert.equal(url.searchParams.get("api_key"), env.USDA_FDC_API_KEY);
    assert.equal(options.redirect, "error");
    assert.equal(options.method, "POST");
    assert.deepEqual(JSON.parse(options.body), { query: "oats and milk", dataType: ["Branded"], pageSize: 8 });
    return upstream({ foods: [{ ...demo, dataType: "Foundation" }, demo, demo, ...Array.from({ length: 20 }, (_, i) => ({ ...demo, fdcId: 200 + i }))] });
  } });
  assert.equal(result.status, 200);
  assert.equal(result.headers["Cache-Control"], "no-store");
  assert.equal(result.body.products.length, 8);
  assert.deepEqual(result.body.products[0], { fdcId: 101, description: "Fictional oat squares",
    brand: "Synthetic Label Co", market: "United States", barcode: "123456789012", published: "2026-01-01" });
  assert.doesNotMatch(JSON.stringify(result.body), /synthetic-key|foodNutrients|omit me/);
});
test("requires per-serving label amounts, keeps actual zero, and scales the selected serving quantity", async () => {
  const ret = await invoke({ body: { action: "label", fdcId: 101 }, request: async (url, options) => {
    assert.equal(url.pathname, "/fdc/v1/food/101");
    assert.equal(options.method, "GET");
    assert.equal(options.body, undefined);
    return upstream(demo);
  } });
  assert.equal(ret.status, 200);
  assert.equal(ret.body.label.serving, "30 g");
  assert.ok(isFoodLabel(ret.body.label));
  assert.deepEqual(portionTotals(ret.body.label.nutrients, "1.5"), { calories: "180", protein: "6.3", carbohydrates: "29.25", fat: "0" });
  assert.equal(portionTotals(ret.body.label.nutrients, "0"), null);
  assert.equal(portionTotals(ret.body.label.nutrients, "100.001"), null);
  assert.equal(portionTotals(ret.body.label.nutrients, "1e2"), null);
  assert.equal(portionTotals(ret.body.label.nutrients, "0.0001"), null);
});
test("never interprets 100g source amounts as one serving, fills blanks, or uses discontinued products", async () => {
  for (const product of [{ ...demo, servingSize: 0 }, { ...demo, discontinuedDate: "2025-02-03" },
    { ...demo, labelNutrients: undefined }, { ...demo, labelNutrients: { ...demo.labelNutrients, fat: undefined } }]) {
    const ret = await invoke({ body: { action: "label", fdcId: 101 }, request: async () => upstream(product) });
    assert.equal(ret.status, 200);
    assert.equal(ret.body.label.nutrients, null);
  }
});
test("stale or mismatched FDC entry cannot replace selected ID", async () => {
  const ret = await invoke({ body: { action: "label", fdcId: 102 }, request: async () => upstream(demo) });
  assert.equal(ret.status, 404);
});
test("upstream stale, throttled, malformed and transport failures are truthful and sanitized", async () => {
  for (const [request, status] of [
    [async () => upstream({}, 429), 429],
    [async () => upstream({}, 401), 502],
    [async () => upstream(null), 502],
    [async () => { throw Error("synthetic-key-never-echo&query=private-example"); }, 502]
  ]) {
    const ret = await invoke({ request });
    assert.equal(ret.status, status);
    assert.doesNotMatch(JSON.stringify(ret.body), /synthetic-key|private-example/);
  }
});
