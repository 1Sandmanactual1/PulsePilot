import { createHash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, mkdtemp, rename, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { DatabaseSync } from "node:sqlite";
import { pipeline } from "node:stream/promises";
import { Transform } from "node:stream";

const file = "FoodData_Central_branded_food_json_2026-10-29";
const sha256 = "149e0bce3477e90953d90b65b1af69b16407bfadc86926a9f4e16ba7dc227f4e";
const size = 195941393;
const temp = await mkdtemp(join(tmpdir(), "pulse-usda-"));
const target = join(process.cwd(), "server-data", "usda-branded.sqlite");
const localArchive = join(temp, "catalog.zip");
const generated = join(dirname(target), "usda-branded.sqlite.building");
const source = process.argv[2] ?? localArchive;
let extractor;

try {
  if (!process.argv[2]) {
    const r = await fetch(`https://fdc.nal.usda.gov/fdc-datasets/${file}.zip`, { redirect: "error", signal: AbortSignal.timeout(180000) });
    if (!r.ok || !r.body) throw Error("Pinned USDA release could not be downloaded");
    let count = 0;
    await pipeline(r.body, new Transform({ transform(chunk, _enc, cb) {
      count += chunk.length;
      if (count > size) cb(Error("Unexpected USDA download size"));
      else cb(null, chunk);
    }}), createWriteStream(localArchive, { flags: "wx" }));
  }
  if ((await stat(source)).size !== size) throw Error("USDA archive size mismatch");
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(source)) hash.update(chunk);
  if (hash.digest("hex") !== sha256) throw Error("USDA archive checksum mismatch");
  await mkdir(dirname(target), { recursive: true });
  await rm(generated, { force: true });
  const db = new DatabaseSync(generated);
  try {
    db.exec(`
      PRAGMA journal_mode=OFF;
      PRAGMA synchronous=OFF;
      CREATE TABLE products(id INTEGER PRIMARY KEY, description TEXT NOT NULL, brand TEXT NOT NULL, barcode TEXT NOT NULL UNIQUE, published TEXT NOT NULL,
        amount REAL NOT NULL, unit TEXT NOT NULL, calories REAL NOT NULL, protein REAL NOT NULL, carbohydrates REAL NOT NULL, fat REAL NOT NULL);
      BEGIN;
    `);
    const insert = db.prepare(`
      INSERT INTO products VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(barcode) DO UPDATE SET
        id=excluded.id, description=excluded.description, brand=excluded.brand, published=excluded.published, amount=excluded.amount, unit=excluded.unit,
        calories=excluded.calories, protein=excluded.protein, carbohydrates=excluded.carbohydrates, fat=excluded.fat
      WHERE excluded.published > products.published OR (excluded.published = products.published AND excluded.id > products.id)
    `);
    extractor = spawn("unzip", ["-p", source, file + ".json"], { stdio: ["ignore", "pipe", "ignore"] });
    const completed = new Promise(resolve => {
      extractor.on("error", () => resolve(false));
      extractor.on("close", code => resolve(code === 0));
    });
    const number = n => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 100000;
    const label = (v,n) => typeof v === "string" ? v.trim().replace(/[\p{Cc}\p{Cf}]/gu," ").slice(0,n) : "";
    let total = 0, opened = false, closed = false;
    for await (const raw of createInterface({ input: extractor.stdout, crlfDelay: Infinity })) {
      const line = raw.trim();
      if (!line) continue;
      if (!opened) {
        if (line !== '{"BrandedFoods": [') throw Error("Unexpected USDA JSON header");
        opened = true; continue;
      }
      if (line === "]}") { closed = true; continue; }
      if (closed || line.length > 8000000 || !line.startsWith("{")) throw Error("Unexpected USDA record boundary");
      const last = line.endsWith("}]}");
      const record = JSON.parse(last ? line.slice(0,-2) : line.replace(/,$/,""));
      if (last) closed = true;
      total++;
      if (record.marketCountry !== "United States" || record.discontinuedDate || !/^\d{8,14}$/.test(record.gtinUpc ?? "") ||
          !Number.isSafeInteger(record.fdcId) || record.fdcId <= 0 || record.fdcId > 999999999) continue;
      const serving = record.servingSize;
      let unit = label(record.servingSizeUnit,20);
      if (/^(?:grm|g)$/i.test(unit)) unit="g";
      if (/^(?:mlt|ml)$/i.test(unit)) unit="mL";
      const desc = label(record.description,180), brand = label(record.brandName,120) || label(record.brandOwner,120);
      if (!number(serving) || !serving || !unit || !desc || !brand) continue;
      const date = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(record.publicationDate ?? "");
      if (!date) continue;
      const published = `${date[3]}-${date[1].padStart(2,"0")}-${date[2].padStart(2,"0")}`;
      const values = ["calories","protein","carbohydrates","fat"].map(k=>record.labelNutrients?.[k]?.value);
      if (!values.every(number)) continue;
      insert.run(record.fdcId, desc, brand, record.gtinUpc.padStart(14,"0"), published, serving, unit, ...values);
    }
    if (!(await completed) || !closed || total !== 434001) throw Error("USDA archive was incomplete");
    db.exec(`COMMIT;
      CREATE VIRTUAL TABLE search USING fts5(description,brand,content='products',content_rowid='id',tokenize='unicode61 remove_diacritics 2');
      INSERT INTO search(search) VALUES('rebuild');
      ANALYZE;
      VACUUM;`);
    const { n } = db.prepare("SELECT count(*) AS n FROM products").get();
    if (n < 350000 || n > total) throw Error("Unexpected USDA catalog coverage");
    console.log(`USDA October 2026: ${n} US label records, verified from ${total} archive records.`);
  } finally { db.close(); }
  if ((await stat(generated)).size > 110000000) throw Error("USDA catalog would exceed packaging budget");
  await rename(generated,target);
} finally {
  if (extractor && extractor.exitCode === null) extractor.kill();
  await rm(generated,{force:true});
  await rm(temp,{recursive:true,force:true});
}
