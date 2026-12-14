// Loopback test server for the real immutable USDA catalog.
const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const { createHandler } = require("../api/food-data");
const root = path.resolve(__dirname, "../dist");
const search = createHandler();
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".ttf": "font/ttf", ".png": "image/png", ".svg": "image/svg+xml" };
const server = http.createServer(async (req, res) => {
  try {
    let pathname = new URL(req.url, "http://localhost").pathname;
    if (pathname === "/api/food-data") {
      if (!req.headers.cookie?.split("; ").includes("fixture-preview-auth=1")) {
        res.statusCode = 401; return res.end("Synthetic deployment protection");
      }
      let body = "";
      for await (const chunk of req) { body += chunk; if (body.length > 512) throw Error("oversized"); }
      req.body = JSON.parse(body);
      res.status = (status) => { res.statusCode = status; return res; };
      res.json = (data) => { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(data)); };
      return await search(req, res);
    }
    if (pathname === "/") pathname = "/index.html";
    else if (!path.extname(pathname)) pathname += ".html";
    const file = path.resolve(root, "." + pathname);
    if (!file.startsWith(root + path.sep)) { res.statusCode = 404; return res.end(); }
    const body = await fs.readFile(file);
    if (path.extname(file) === ".html") res.setHeader("Set-Cookie", "fixture-preview-auth=1; HttpOnly; SameSite=Strict; Path=/");
    res.setHeader("Content-Type", types[path.extname(file)] || "application/octet-stream");
    res.end(body);
  } catch { res.statusCode = 404; res.end(); }
});
server.listen(0, "127.0.0.1", () => console.log(`http://127.0.0.1:${server.address().port}`));
