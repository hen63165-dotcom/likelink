#!/usr/bin/env node
// What breaks a page in a real visitor's browser (6.12: the owner's iPhone showed "משהו השתבש" on likelink.ai's home,
// and the error screen's own one-time recovery — caches cleared, one reload — did not help). Opens each page in WebKit
// as an iPhone and in Chromium as an Android phone, on the live site and, with LOCAL set, on an unminified build of
// this branch served on the runner whose /api, /radar, /media and /.well-known reads are answered by the live site (the
// same data, readable function names). Prints every uncaught error with its stack, console errors, and the error
// screen's own record (window.__LIKELINK_HEAL__). Read only: it clicks nothing and writes nothing.
import { createRequire } from "node:module";
const { chromium, webkit, devices } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright");

const LIVE = process.env.LIVE_BASE || "https://likelink.ai";
const LOCAL = process.env.LOCAL || "";
const PAGES = (process.env.PAGES || "/,/products,/radar,/magic").split(",").map((s) => s.trim()).filter(Boolean);
const ENGINES = [
  { name: "webkit-iphone", type: webkit, device: devices["iPhone 13"] },
  { name: "chromium-android", type: chromium, device: devices["Pixel 7"] },
];
const FORWARD = /^\/(api|radar|media|\.well-known|ledger)\//;
// SHOTS=<dir>: also photograph each page (the whole page, phone and computer) for a person's eye; SHOT_BASES picks the
// sites photographed ("local", "live" or "local,live"; the local build by default).
const SHOTS = process.env.SHOTS || "";
const SHOT_BASES = (process.env.SHOT_BASES || "local").split(",").map((s) => s.trim()).filter(Boolean);

const clip = (s, n = 1600) => String(s || "").slice(0, n);

async function visit(engine, base, path, shot = "") {
  const browser = await engine.type.launch();
  const context = await browser.newContext({ ...(engine.device || {}), ...(engine.viewport ? { viewport: engine.viewport } : {}), locale: "he-IL" });
  const page = await context.newPage();
  const errors = [];
  const consoleErrors = [];
  page.on("pageerror", (e) => errors.push(clip(`${e.name}: ${e.message}\n${e.stack || ""}`)));
  page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(clip(m.text(), 600)); });
  if (base !== LIVE) {
    await page.route((url) => url.origin === new URL(base).origin && FORWARD.test(url.pathname), async (route) => {
      const u = new URL(route.request().url());
      try {
        const response = await route.fetch({ url: `${LIVE}${u.pathname}${u.search}` });
        await route.fulfill({ response });
      } catch (e) {
        await route.abort();
      }
    });
  }
  let heal = null;
  let boundary = false;
  try {
    await page.goto(`${base}${path}`, { waitUntil: "load", timeout: 60000 });
    await page.waitForTimeout(9000);
    if (shot) {
      await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 250)); } window.scrollTo(0, 0); });
      await page.waitForTimeout(2500);
      await page.screenshot({ path: shot, fullPage: true });
    }
    ({ heal, boundary } = await page.evaluate(() => ({
      heal: window.__LIKELINK_HEAL__ || null,
      boundary: /משהו השתבש|Something went wrong/.test(document.body?.innerText || ""),
    })));
  } catch (e) {
    errors.push(`goto: ${e.message}`);
  }
  await browser.close();
  return { errors, consoleErrors, heal, boundary };
}

let broken = 0;
const bases = [LIVE, ...(LOCAL ? [LOCAL] : [])];
for (const base of bases) {
  for (const engine of ENGINES) {
    for (const path of PAGES) {
      const r = await visit(engine, base, path);
      const tag = `${base === LIVE ? "live" : "local"} ${engine.name} ${path}`;
      const bad = r.boundary || r.errors.length;
      if (bad) broken += 1;
      console.log(`\n=== ${tag}: ${r.boundary ? "ERROR SCREEN" : "drawn"} · ${r.errors.length} uncaught · ${r.consoleErrors.length} console errors`);
      if (r.heal) console.log(`heal: ${clip(r.heal.error, 600)}\ncomponent stack:${clip(r.heal.stack, 1400)}`);
      for (const e of r.errors.slice(0, 4)) console.log(`uncaught: ${e}`);
      for (const e of [...new Set(r.consoleErrors)].filter((x) => !/Failed to load resource/.test(x)).slice(0, 6)) console.log(`console: ${e}`);
    }
  }
}
if (SHOTS) {
  const { mkdirSync } = await import("node:fs");
  mkdirSync(SHOTS, { recursive: true });
  const desk = { name: "desktop", type: chromium, viewport: { width: 1366, height: 900 } };
  const shotBases = SHOT_BASES.map((b) => (b === "live" ? ["live", LIVE] : b === "local" && LOCAL ? ["local", LOCAL] : null)).filter(Boolean);
  for (const [tag, base] of shotBases) {
    for (const engine of [ENGINES[0], desk]) {
      for (const path of PAGES) {
        const file = `${SHOTS}/${tag}-${engine.name}${path.replace(/[^a-z0-9]+/gi, "_") || "_home"}.png`;
        const r = await visit(engine, base, path, file);
        console.log(`shot ${file}: ${r.boundary ? "ERROR SCREEN" : "drawn"}`);
      }
    }
  }
}
console.log(`\n${broken} page visits broken`);
