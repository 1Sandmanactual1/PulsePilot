// Same-origin server adapter. Never include an upstream URL or credential in a response.
const PREFIX = "https://api.nal.usda.gov/fdc/v1";
const MAX_RESULTS = 8;
const boundedText = (value, max = 180) => typeof value === "string" ? value.trim().slice(0, max) : "";
const edibleNumber = (value) => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100000;
const productId = (value) => Number.isSafeInteger(value) && value > 0 && value <= 999999999;
const send = (res, status, data) => res.status(status).json(data);

function parseInput(value) {
  if (typeof value === "string") {
    if (value.length > 512) return null;
    try { value = JSON.parse(value); } catch { return null; }
  }
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length !== 2) return null;
  if (value.action === "search" && typeof value.query === "string" && /^[^\p{Cc}\p{Cf}]{2,80}$/u.test(value.query)) {
    const query = value.query.trim().replace(/\s+/g, " ");
    if (query.length >= 2) return { action: "search", query };
  }
  if (value.action === "label" && productId(value.fdcId)) return { action: "label", fdcId: value.fdcId };
  return null;
}

function product(value) {
  if (!value || value.dataType !== "Branded" || !productId(value.fdcId)) return null;
  const description = boundedText(value.description);
  if (!description) return null;
  return {
    fdcId: value.fdcId,
    description,
    brand: boundedText(value.brandName, 120) || boundedText(value.brandOwner, 120),
    barcode: /^\d{8,14}$/.test(value.gtinUpc ?? "") ? String(value.gtinUpc) : "",
    market: boundedText(value.marketCountry, 45),
    published: typeof value.publishedDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.publishedDate) ? value.publishedDate : ""
  };
}

function label(value, id) {
  const row = product(value);
  if (!row || row.fdcId !== id) return null;
  const size = edibleNumber(value.servingSize) && value.servingSize > 0 ? value.servingSize : null;
  const unit = boundedText(value.servingSizeUnit, 20);
  const serving = size !== null && unit ? `${size} ${unit}` : "";
  const raw = value.labelNutrients;
  // Search and foodNutrients can be on a 100g/mL basis. Only label-specific per-serving amounts are accepted.
  const amounts = { calories: raw?.calories?.value, protein: raw?.protein?.value,
    carbohydrates: raw?.carbohydrates?.value, fat: raw?.fat?.value };
  const nutrients = serving && !value.discontinuedDate && Object.values(amounts).every(edibleNumber) ? amounts : null;
  return { ...row, serving, nutrients };
}

function createHandler({ env = process.env, request = (...args) => fetch(...args) } = {}) {
  return async function handler(req, res) {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return send(res, 405, { error: "method" });
    }
    if (req.headers?.["sec-fetch-site"] === "cross-site") return send(res, 403, { error: "origin" });
    if (!/^application\/json(?:;|$)/i.test(req.headers?.["content-type"] ?? "")) return send(res, 415, { error: "input" });
    const input = parseInput(req.body);
    if (!input) return send(res, 400, { error: "input" });
    // Leave disabled until the owner installs an abuse/quota guard for this public route.
    const key = env.USDA_FDC_API_KEY?.trim();
    // Temporary QA-only branch: do not merge into production or expose a public preview.
    const diag = (reason, status) => console.warn(JSON.stringify({ component: "pulse-food-preview",
      reason, ...(Number.isInteger(status) && status >= 100 && status <= 599 ? { status } : {}) }));
    if (env.VERCEL_ENV !== "preview" || env.USDA_FDC_LOOKUP_ENABLED !== "true" || !key) {
      diag("preview_not_configured");
      return send(res, 503, { error: "disabled" });
    }
    const searching = input.action === "search";
    const url = new URL(searching ? `${PREFIX}/foods/search` : `${PREFIX}/food/${input.fdcId}`);
    url.searchParams.set("api_key", key);
    try {
      const result = await request(url, {
        method: searching ? "POST" : "GET",
        ...(searching ? {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query: input.query, dataType: ["Branded"], pageSize: MAX_RESULTS })
        } : {}),
        redirect: "error",
        signal: AbortSignal.timeout(5000)
      });
      diag("usda_http_status", result.status);
      if (result.status === 429) return send(res, 429, { error: "limited" });
      if (!searching && result.status === 404) return send(res, 404, { error: "not_found" });
      if (!result.ok) return send(res, 502, { error: "unavailable" });
      const data = await result.json();
      if (searching) {
        if (!Array.isArray(data?.foods)) return send(res, 502, { error: "unavailable" });
        const unique = new Map();
        for (const raw of data.foods.slice(0, 24)) {
          const row = product(raw);
          if (row && !unique.has(row.fdcId)) unique.set(row.fdcId, row);
          if (unique.size === MAX_RESULTS) break;
        }
        return send(res, 200, { products: [...unique.values()] });
      }
      const details = label(data, input.fdcId);
      return details ? send(res, 200, { label: details }) : send(res, 404, { error: "not_found" });
    } catch {
      // Upstream errors can contain the query or a credential; emit neither.
      diag("usda_transport_or_json");
      return send(res, 502, { error: "unavailable" });
    }
  };
}
module.exports = createHandler();
module.exports.createHandler = createHandler;
