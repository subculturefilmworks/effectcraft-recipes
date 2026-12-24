// Checks dist/recipes-bundle.json against keys/public.key using Node's own crypto. Exit code 1 on any problem.
const fs = require("fs");
const crypto = require("crypto");
const k = require("./keys");

const file = process.argv[2] || require("path").join(k.root, "dist", "recipes-bundle.json");
const bundle = JSON.parse(fs.readFileSync(file, "utf8"));
const pub = k.readPublicB64();
if (!pub) { console.error("keys/public.key is missing"); process.exit(1); }
if (bundle.format !== "effectcraft-recipes-bundle") { console.error("wrong format"); process.exit(1); }
const spki = Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), Buffer.from(pub, "base64")]);
const key = crypto.createPublicKey({ key: spki, format: "der", type: "spki" });
const ok = crypto.verify(null, Buffer.from(bundle.payload, "ascii"), key, Buffer.from(bundle.sig, "base64"));
if (!ok) { console.error("SIGNATURE INVALID"); process.exit(1); }
const p = JSON.parse(bundle.payload);
console.log("OK: bundle version " + p.bundleVersion + ", " + p.recipes.length + " recipe(s), built " + p.built);
