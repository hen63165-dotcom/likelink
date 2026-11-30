// Writes src/lib/v2/photoPicks.js from a Studio look run's index.json (the natural path only: the store's own photo,
// chosen, never a made picture). Usage: node scripts/media/studio-look/picks.mjs <index.json>
import { readFileSync, writeFileSync } from "node:fs";

const index = JSON.parse(readFileSync(process.argv[2], "utf8"));
const picks = Object.fromEntries(Object.entries(index.looks || {})
  .filter(([, v]) => v.path === "natural" && /^https:\/\/ae-pic-a1\.aliexpress-media\.com\/kf\/[A-Za-z0-9_.-]+$/.test(v.from || ""))
  .map(([id, v]) => [id, v.from])
  .sort(([a], [b]) => a.localeCompare(b)));
const body = Object.entries(picks).map(([id, url]) => `  ${JSON.stringify(id)}: ${JSON.stringify(url)},`).join("\n");
const head = readFileSync("src/lib/v2/photoPicks.js", "utf8").split("export const PHOTO_PICKS")[0];
writeFileSync("src/lib/v2/photoPicks.js", `${head}export const PHOTO_PICKS = Object.freeze({\n${body}\n});\n`);
console.log(`photo picks: ${Object.keys(picks).length} products (made ${index.made})`);
