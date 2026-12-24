// Shared helpers for signing keys. The PRIVATE key never lives in this repo.
// Default location: ~/.effectcraft-recipes/signing-key.pem (override the folder with EC_KEY_DIR).
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const root = path.join(__dirname, "..");
const keyDir = process.env.EC_KEY_DIR || path.join(os.homedir(), ".effectcraft-recipes");
const privatePath = path.join(keyDir, "signing-key.pem");
const publicPath = path.join(root, "keys", "public.key");

function rawPublicFrom(keyObject) {
  const pubObj = keyObject.type === "public" ? keyObject : crypto.createPublicKey(keyObject);
  const der = pubObj.export({ type: "spki", format: "der" });
  return der.slice(-32).toString("base64");
}

function readPublicB64() {
  if (!fs.existsSync(publicPath)) return null;
  return fs.readFileSync(publicPath, "utf8").trim();
}

function readPrivateKey() {
  if (!fs.existsSync(privatePath)) {
    throw new Error("No signing key at " + privatePath + ". Run: npm run keygen");
  }
  return crypto.createPrivateKey(fs.readFileSync(privatePath));
}

module.exports = { root, keyDir, privatePath, publicPath, rawPublicFrom, readPublicB64, readPrivateKey };
