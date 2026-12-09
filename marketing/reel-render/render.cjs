// Renders a reel page frame by frame (window.render(t)) and writes frames/NNNN.png.
//   node render.cjs <page.html> <seconds> [imageUrl]
const { chromium } = require("playwright");
const path = require("path");
(async () => {
  const [page, secs, img = "", img2 = ""] = process.argv.slice(2);
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await p.goto("file://" + path.resolve(page) + "?img=" + encodeURIComponent(img) + "&img2=" + encodeURIComponent(img2));
  await p.evaluate(() => document.fonts.ready);
  await p.waitForFunction(() => { const i = document.getElementById("img"); return [...document.images].every((x) => !x.getAttribute("src") || x.complete); }, null, { timeout: 30000 });
  const ok = await p.evaluate(() => [...document.images].every((x) => !x.getAttribute("src") || x.naturalWidth > 0));
  if (!ok) { console.error("product photo did not load"); process.exit(2); }
  require("fs").mkdirSync("frames", { recursive: true });
  const FPS = 30;
  for (let i = 0; i < Math.round(Number(secs) * FPS); i++) { await p.evaluate((t) => window.render(t), i / FPS); await p.screenshot({ path: `frames/${String(i).padStart(4, "0")}.png` }); }
  await b.close();
})();
