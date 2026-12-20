// Validates every recipes/*/recipe.json. Use --show to print each expression after placeholder expansion.
const fs = require("fs");
const path = require("path");
const core = require("../src/core.js");
const show = process.argv.includes("--show");
const dir = path.join(__dirname, "..", "recipes");
let bad = 0, count = 0;
for (const name of (fs.existsSync(dir) ? fs.readdirSync(dir).sort() : [])) {
  const full = path.join(dir, name);
  if (!fs.statSync(full).isDirectory()) continue;
  count++;
  let r;
  try { r = JSON.parse(fs.readFileSync(path.join(full, "recipe.json"), "utf8")); }
  catch (e) { console.log("FAIL  " + name + ": " + e.message); bad++; continue; }
  const v = core.validate(r, name);
  console.log((v.errors.length ? "FAIL  " : "ok    ") + name);
  v.errors.forEach(e => console.log("      error: " + e));
  v.warnings.forEach(w => console.log("      warning: " + w));
  if (v.errors.length) bad++;
  else if (show) r.steps.forEach((s, i) => {
    if (s.kind === "expression") console.log("      steps[" + i + "] " + s.property + ":\n        " + core.expand(r, s.expression));
    else for (const k in s.params) console.log("      steps[" + i + "] " + s.effect + " / " + k + ":\n        " + core.expand(r, s.params[k]));
  });
}
console.log(count + " recipe(s), " + bad + " failing");
process.exit(bad ? 1 : 0);
