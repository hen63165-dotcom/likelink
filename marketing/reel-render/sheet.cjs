const { chromium } = require("playwright"); const path = require("path"); const fs = require("fs");
(async () => {
  const all = JSON.parse(fs.readFileSync("candidates.json", "utf8")).map((x, i) => ({ i, img: x.img }));
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1836, height: 400 } });
  await p.goto("file://" + path.resolve("sheet.html") + "#" + encodeURIComponent(JSON.stringify(all)));
  await p.waitForFunction(() => [...document.images].every((i) => i.complete), null, { timeout: 60000 });
  await p.screenshot({ path: "candidates.png", fullPage: true }); await b.close();
})();
