const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..", "dist");
http.createServer((req, res) => {
  const pathname = req.url === "/" ? "/index.html" : req.url.split("?")[0];
  const file = path.join(root, pathname);
  if (!fs.existsSync(file)) {
    res.writeHead(200, { "content-type": "text/html" });
    return res.end(fs.readFileSync(path.join(root, "index.html")));
  }
  const ext = path.extname(file);
  res.setHeader("content-type", ext === ".js" ? "text/javascript" : ext === ".css" ? "text/css" : "text/html");
  res.end(fs.readFileSync(file));
}).listen(4173, () => console.log("Preview: http://localhost:4173"));
