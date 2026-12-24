// One-time: make the Ed25519 key pair used to sign recipe bundles.
// The private key goes OUTSIDE the repo (mode 600). Only the public key is written into keys/public.key.
// Refuses to overwrite an existing key, because replacing it would lock out every installed panel.
const fs = require("fs");
const crypto = require("crypto");
const k = require("./keys");

if (fs.existsSync(k.privatePath)) {
  console.error("A signing key already exists at " + k.privatePath + ". Not overwriting it.");
  console.error("Replacing the key would stop every installed panel from accepting updates.");
  process.exit(1);
}
const pair = crypto.generateKeyPairSync("ed25519");
const pub = k.rawPublicFrom(pair.publicKey); // compute first so a failure cannot leave half a key pair behind
fs.mkdirSync(k.keyDir, { recursive: true, mode: 0o700 });
fs.writeFileSync(k.privatePath, pair.privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600 });
fs.mkdirSync(require("path").dirname(k.publicPath), { recursive: true });
fs.writeFileSync(k.publicPath, pub + "\n");
console.log("Private key written to " + k.privatePath + " (keep it private, and back it up somewhere safe).");
console.log("Public key written to keys/public.key:");
console.log("  " + pub);
console.log("Next: npm run release");
