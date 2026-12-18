"use strict";
// Versioned US branded labels from the USDA FDC 2026-10-29 release. No external requests.
const { DatabaseSync } = require("node:sqlite");
const { join } = require("node:path");
const MAX_RESULTS = 8;
const SNAPSHOT_DATE = "2026-10-29";
const MAX_ID = 999999999;

function barcodeChecksum(gtin) {
  if (/^(\d)\1+$/.test(gtin)) return false;
  let total = 0;
  for (let i=gtin.length-2, weight=3; i>=0; i--, weight=4-weight) total += Number(gtin[i])*weight;
  return (10-total%10)%10 === Number(gtin.at(-1));
}

function parseInput(raw) {
  if (typeof raw === "string") {
    if (raw.length > 512) return null;
    try { raw = JSON.parse(raw); } catch { return null; }
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || Object.keys(raw).length !== 2) return null;
  if (raw.action === "label" && Number.isSafeInteger(raw.fdcId) && raw.fdcId > 0 && raw.fdcId <= MAX_ID) return raw;
  if (raw.action !== "search" || typeof raw.query !== "string" || !/^[^\p{Cc}\p{Cf}]{2,80}$/u.test(raw.query)) return null;
  const term = raw.query.trim();
  if (/^\d{8,14}$/.test(term)) return barcodeChecksum(term) && [8,12,13,14].includes(term.length)
    ? { action: "barcode", barcode: term.padStart(14, "0") } : null;
  const tokens = term.normalize("NFKC").match(/[\p{L}\p{N}]+/gu) ?? [];
  if (tokens.length > 8 || !tokens.some(t => t.length >= 3) || tokens.some(t => t.length > 32)) return null;
  // FTS5 operators and quotes cannot come from the search box. Bind the resulting expression.
  return { action: "search", match: tokens.map(t => `"${t}"${t.length >= 3 ? "*" : ""}`).join(" AND ") };
}

const product = row => ({
  fdcId: row.id, description: row.description, brand: row.brand, barcode: row.barcode,
  market: "United States", published: row.published,
  ...(typeof row.amount === "number" && Number.isFinite(row.amount) && row.amount > 0 &&
    typeof row.unit === "string" && row.unit.trim() && typeof row.calories === "number" &&
    Number.isFinite(row.calories) && row.calories >= 0 && row.calories <= 100000
    ? { summary: { serving: `${row.amount} ${row.unit}`, calories: row.calories } } : {}),
});

function createHandler({ dbPath = join(__dirname, "..", "server-data", "usda-branded.sqlite") } = {}) {
  let queries;
  function prepared() {
    if (!queries) {
      const db = new DatabaseSync(dbPath, { readOnly: true });
      try {
        queries = {
          label: db.prepare("SELECT id,description,brand,barcode,published,amount,unit,calories,protein,carbohydrates,fat FROM products WHERE id=?"),
          barcode: db.prepare("SELECT id,description,brand,barcode,published,amount,unit,calories FROM products WHERE barcode=? LIMIT ?"),
          search: db.prepare("SELECT p.id,p.description,p.brand,p.barcode,p.published,p.amount,p.unit,p.calories FROM search JOIN products AS p ON p.id=search.rowid WHERE search MATCH ? ORDER BY search.rank LIMIT ?"),
        };
      } catch (error) { db.close(); throw error; }
    }
    return queries;
  }
  return function handler(req, res) {
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const error = (status, code) => res.status(status).json({ error: code });
    if (req.method !== "POST") { res.setHeader("Allow", "POST"); return error(405, "method"); }
    if (req.headers?.["sec-fetch-site"] === "cross-site") return error(403, "origin");
    if (!/^application\/json(?:;|$)/i.test(req.headers?.["content-type"] ?? "")) return error(415, "input");
    const input = parseInput(req.body);
    if (!input) return error(400, "input");
    try {
      const q = prepared();
      if (input.action !== "label") {
        const rows = input.action === "barcode" ? q.barcode.all(input.barcode, MAX_RESULTS) : q.search.all(input.match, MAX_RESULTS);
        return res.status(200).json({ products: rows.map(product), snapshotDate: SNAPSHOT_DATE });
      }
      const row = q.label.get(input.fdcId);
      if (!row) return error(404, "not_found");
      const { calories, protein, carbohydrates, fat } = row;
      return res.status(200).json({ label: { ...product(row), serving: `${row.amount} ${row.unit}`, nutrients: { calories, protein, carbohydrates, fat } }, snapshotDate: SNAPSHOT_DATE });
    } catch {
      return error(503, "catalog_unavailable");
    }
  };
}

module.exports = createHandler();
module.exports.createHandler = createHandler;
