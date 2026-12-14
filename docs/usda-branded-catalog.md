# PulsePilot branded food catalog

This implementation serves a dated, read-only snapshot of USDA FoodData Central Branded Foods (United States), not the live USDA API. Product labels and open data come from [FoodData Central](https://fdc.nal.usda.gov/download-datasets/). The October 29, 2026 archive is pinned by length and SHA-256 in the build script. It is streamed into SQLite; neither the archive nor the generated database is checked into git. The packaged server-side index is not a browser asset.

The catalog keeps complete actual per-serving label panels (calories, protein, carbohydrate and fat), not values estimated from the separate 100 g records. It prefers the most recently published usable record per GTIN. Valid GS1 barcodes, brand names and product terms can search the snapshot. Users can compare with the current package, enter nutrition manually, and change number of servings before saving. Selecting a product never saves an entry by itself.

Use Node 24 with SQLite FTS5 and `unzip` installed. From the repo run `node scripts/build-usda-catalog.mjs` (or pass the already downloaded exact zip), `npm run typecheck`, `node --test tests/usda-catalog.test.cjs`, and `npm run export:web`. The optional loopback browser test uses `CHROMIUM_BINARY=/path/to/chromium python tests/usda-catalog-browser.py`. It does not touch production or account data.
