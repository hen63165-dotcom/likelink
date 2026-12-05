// For the owner's eyes: opens the hunter's morning view with the viewing key's private half, which
// is kept outside the repository (never in a workflow, never in a secret store the runners read).
//   node scripts/radar-v3/open-view.mjs <view.enc> <private key .pem>  →  the view's JSON on stdout
import { constants, createDecipheriv, privateDecrypt } from "node:crypto";
import { readFileSync } from "node:fs";

export function openView(buf, privatePem) {
  const box = JSON.parse(Buffer.from(buf).toString("utf8"));
  const key = privateDecrypt({ key: privatePem, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" }, Buffer.from(box.k, "base64"));
  const d = createDecipheriv("aes-256-gcm", key, Buffer.from(box.iv, "base64"));
  d.setAuthTag(Buffer.from(box.tag, "base64"));
  return JSON.parse(Buffer.concat([d.update(Buffer.from(box.body, "base64")), d.final()]).toString("utf8"));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [file, pem] = process.argv.slice(2);
  if (!file || !pem) { console.error("usage: open-view.mjs <view.enc> <private key .pem>"); process.exit(2); }
  process.stdout.write(JSON.stringify(openView(readFileSync(file), readFileSync(pem, "utf8")), null, 1));
}
