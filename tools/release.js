// Validates every recipe, packs them into one signed bundle (dist/recipes-bundle.json),
// then rebuilds the panel with that bundle built in.
//   npm run release            sign a new bundle (only if the recipes changed)
//   npm run release -- --force sign a new bundle even if nothing changed
// The bundle is { format, payload, sig }. `payload` is a plain ASCII string of JSON, and `sig` is an
// Ed25519 signature over exactly those characters, so no canonicalization is needed to verify it.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execFileSync } = require("child_process");
const core = require("../src/core.js");
const k = require("./keys");

const force = process.argv.includes("--force");
const recipesDir = path.join(k.root, "recipes");
const bundlePath = path.join(k.root, "dist", "recipes-bundle.json");
const versionPath = path.join(k.root, "bundle-version.txt");

function asciiJson(value) {
  return JSON.stringify(value).replace(/[\u007f-\uffff]/g, (c) => "\\u" + ("0000" + c.charCodeAt(0).toString(16)).slice(-4));
}

const recipes = [];
let failed = 0;
for (const name of fs.readdirSync(recipesDir).sort()) {
  const file = path.join(recipesDir, name, "recipe.json");
  if (!fs.existsSync(file)) continue;
  let recipe;
  try { recipe = JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { console.error(name + ": invalid JSON: " + e.message); failed++; continue; }
  const res = core.validate(recipe, name);
  if (res.errors.length) { failed++; res.errors.forEach((m) => console.error(name + ": " + m)); continue; }
  recipes.push(recipe);
}
if (failed) { console.error(failed + " recipe(s) failed validation. Nothing was signed."); process.exit(1); }
if (!recipes.length) { console.error("No recipes found."); process.exit(1); }

let previous = null;
if (fs.existsSync(bundlePath)) {
  try { previous = JSON.parse(JSON.parse(fs.readFileSync(bundlePath, "utf8")).payload); } catch (e) { previous = null; }
}
const lastVersion = fs.existsSync(versionPath) ? parseInt(fs.readFileSync(versionPath, "utf8"), 10) || 0 : 0;
const unchanged = previous && JSON.stringify(previous.recipes) === JSON.stringify(recipes);
if (unchanged && !force) {
  console.log("Recipes are unchanged since bundle version " + previous.bundleVersion + ". Nothing to release (use --force to re-sign).");
  process.exit(0);
}

const bundleVersion = Math.max(lastVersion, previous ? previous.bundleVersion : 0) + 1;
const payload = asciiJson({ bundleVersion: bundleVersion, built: new Date().toISOString().slice(0, 10), recipes: recipes });
const privateKey = k.readPrivateKey();
const publicB64 = k.rawPublicFrom(privateKey);
const published = k.readPublicB64();
if (published !== publicB64) {
  console.error("keys/public.key does not match your signing key. Panels built with it would reject this bundle.");
  process.exit(1);
}
const sig = crypto.sign(null, Buffer.from(payload, "ascii"), privateKey).toString("base64");
const bundle = { format: "effectcraft-recipes-bundle", keyId: crypto.createHash("sha256").update(publicB64).digest("hex").slice(0, 8), payload: payload, sig: sig };

fs.mkdirSync(path.dirname(bundlePath), { recursive: true });
fs.writeFileSync(bundlePath, JSON.stringify(bundle) + "\n");
fs.writeFileSync(versionPath, bundleVersion + "\n");
console.log("Signed bundle version " + bundleVersion + " with " + recipes.length + " recipe(s): dist/recipes-bundle.json");
execFileSync(process.execPath, [path.join(__dirname, "build.js")], { stdio: "inherit" });
