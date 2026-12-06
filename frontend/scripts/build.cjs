const fs = require("node:fs");
const path = require("node:path");
const esbuild = require("esbuild");

const root = path.resolve(__dirname, "..");
fs.rmSync(path.join(root, "dist"), { recursive: true, force: true });
fs.mkdirSync(path.join(root, "dist", "assets"), { recursive: true });

esbuild.buildSync({
  entryPoints: [path.join(root, "src", "main.tsx")],
  outfile: path.join(root, "dist", "assets", "main.js"),
  bundle: true,
  minify: true,
  sourcemap: true,
  loader: { ".tsx": "tsx", ".css": "css" },
  platform: "browser",
  target: ["es2022"]
});

let html = fs.readFileSync(path.join(root, "index.html"), "utf8");
html = html.replace(
  '<script type="module" src="/src/main.tsx"></script>',
  '<script type="module" src="/assets/main.js"></script>'
);
fs.writeFileSync(path.join(root, "dist", "index.html"), html);
console.log("Frontend production bundle created at dist/");
