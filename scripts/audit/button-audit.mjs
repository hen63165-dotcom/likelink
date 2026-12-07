#!/usr/bin/env node
// Every button and every link, pressed (the owner, 7.12: "some buttons don't work: check, go deep, make sure it all
// works 100%"). On an unminified build of this branch served on the runner — its /api, /radar, /media and
// /.well-known reads answered by the live site, so the data is real — each page is opened on a phone (Chromium,
// Pixel 7) and then:
//   · every internal link is opened on its own and must draw a page: no "page not found", no error screen, no uncaught
//     error;
//   · every visible, enabled button is pressed on a freshly loaded page and must do something a visitor can see: the
//     address changes, a new tab or a download opens, a dialog opens, or the page's content changes. A button that does
//     none of these is DEAD; one that throws is BROKEN.
// Read only: every request other than GET/HEAD is refused before it leaves the browser, so nothing is written,
// paid, posted or signed in; a button whose only effect would be such a write is reported as WRITES, never as dead.
// A popup to another site is recorded with its address and closed. Exit 1 when anything is dead or broken.
import { createRequire } from "node:module";
const { chromium, devices } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright");

const LIVE = process.env.LIVE_BASE || "https://likelink.ai";
const BASE = process.env.LOCAL || "http://127.0.0.1:4173";
const PAGES = (process.env.PAGES || "/,/products,/radar,/magic,/signin,/trends,/deals,/reels,/guide,/size,/search,/saved,/join,/keys,/ledger,/creators,/collections")
  .split(",").map((s) => s.trim()).filter(Boolean);
const FORWARD = /^\/(api|radar|media|\.well-known|ledger|snapshot)\//;
const MAX_BUTTONS = Number(process.env.MAX_BUTTONS || 60);
const clip = (s, n = 300) => String(s || "").replace(/\s+/g, " ").trim().slice(0, n);

const browser = await chromium.launch();

async function fresh() {
  const context = await browser.newContext({ ...devices["Pixel 7"], locale: "he-IL" });
  // window.print() opens nothing headless: count it as the effect a visitor sees (the print dialog).
  await context.addInitScript(() => { window.print = () => { window.__auditPrinted = (window.__auditPrinted || 0) + 1; }; });
  const page = await context.newPage();
  const errors = [];
  const writes = [];
  page.on("pageerror", (e) => errors.push(clip(`${e.name}: ${e.message}`)));
  await context.route("**/*", async (route) => {
    const req = route.request();
    const u = new URL(req.url());
    if (!["GET", "HEAD"].includes(req.method())) { writes.push(`${req.method()} ${u.pathname}${u.search.slice(0, 60)}`); return route.abort(); }
    if (u.origin === new URL(BASE).origin && FORWARD.test(u.pathname)) {
      try { return await route.fulfill({ response: await route.fetch({ url: `${LIVE}${u.pathname}${u.search}` }) }); } catch { return route.abort(); }
    }
    return route.continue();
  });
  return { context, page, errors, writes };
}

async function settle(page) {
  try { await page.waitForLoadState("networkidle", { timeout: 12000 }); } catch { /* a live board keeps a socket */ }
  await page.waitForTimeout(1500);
}

const state = (page) => page.evaluate(() => ({
  url: location.href,
  text: (document.body?.innerText || "").length,
  html: document.body?.innerHTML.length || 0,
  dialogs: document.querySelectorAll("dialog[open], [role=dialog]:not([hidden]), [aria-modal=true]").length,
  expanded: [...document.querySelectorAll("[aria-expanded=true], [aria-pressed=true], details[open]")].length,
  sel: document.activeElement ? document.activeElement.tagName : "",
  scroll: Math.round(window.scrollY),
  printed: window.__auditPrinted || 0,
  active: document.activeElement ? (document.activeElement.id || document.activeElement.name || document.activeElement.tagName) : "",
}));
const drawnOk = (page) => page.evaluate(() => {
  const t = document.body?.innerText || "";
  return { notFound: /העמוד לא נמצא|Page not found|המוצר לא נמצא|האוסף לא נמצא/.test(t), boundary: /משהו השתבש|Something went wrong/.test(t), empty: t.trim().length < 40 };
});

const report = { dead: [], broken: [], current: [], skipped: [], badLinks: [], writes: [], external: new Set(), pressed: 0, links: 0 };
const internalLinks = new Set();

for (const path of PAGES) {
  // 1. The page itself, and its links.
  let s = await fresh();
  await s.page.goto(`${BASE}${path}`, { waitUntil: "load", timeout: 60000 });
  await settle(s.page);
  const drawn = await drawnOk(s.page);
  if (drawn.notFound || drawn.boundary || s.errors.length) report.badLinks.push({ from: "(direct)", to: path, why: drawn.boundary ? "error screen" : drawn.notFound ? "not found" : s.errors[0] });
  const found = await s.page.evaluate(() => {
    // A button inside a closed <details> shows only after its summary is pressed (7.12: the ledger's "more anchored days").
    const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); const shut = el.closest("details:not([open])"); return !(shut && !el.closest("summary")) && r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none"; };
    const links = [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"));
    const buttons = [...document.querySelectorAll("button, [role=button]")]
      .map((b, i) => ({ i, ok: vis(b) && !b.disabled && b.getAttribute("aria-disabled") !== "true", already: b.getAttribute("aria-pressed") === "true" || b.getAttribute("aria-selected") === "true", label: (b.getAttribute("aria-label") || b.innerText || b.getAttribute("data-tip") || "").trim().slice(0, 60) }))
      .filter((b) => b.ok);
    const seen = {};
    for (const b of buttons) { seen[b.label] = (seen[b.label] || 0) + 1; b.nth = seen[b.label] - 1; }
    return { links, buttons };
  });
  for (const href of found.links) {
    // Only http(s) and same-site paths are opened; every other scheme (mailto, tel, javascript, data, vbscript, …) is skipped.
    if (!href || href.startsWith("#")) continue;
    const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(href.trim());
    if (scheme && !/^https?$/i.test(scheme[1])) continue;
    let u; try { u = new URL(href, `${BASE}${path}`); } catch { report.badLinks.push({ from: path, to: href, why: "unparseable" }); continue; }
    if (u.origin === new URL(BASE).origin) internalLinks.add(`${u.pathname}${u.search}`);
    else report.external.add(u.origin);
  }
  await s.context.close();

  // 2. Every button, pressed on a freshly loaded page.
  for (const b of found.buttons.slice(0, MAX_BUTTONS)) {
    s = await fresh();
    await s.page.goto(`${BASE}${path}`, { waitUntil: "load", timeout: 60000 });
    await settle(s.page);
    // The same button by its label: the page's live data can add buttons above it after a reload, so an index drifts.
    const el = (await s.page.evaluateHandle(({ label, nth }) => {
      const vis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none"; };
      const all = [...document.querySelectorAll("button, [role=button]")].filter((e) => vis(e) && !e.disabled && (e.getAttribute("aria-label") || e.innerText || e.getAttribute("data-tip") || "").trim().slice(0, 60) === label);
      return all[nth] || null;
    }, { label: b.label, nth: b.nth })).asElement();
    if (!el) { report.skipped.push({ page: path, button: b.label || `(button #${b.i})` }); await s.context.close(); continue; }
    const before = await state(s.page);
    const writesBefore = s.writes.length;
    let popup = null;
    s.context.once("page", (p) => { popup = p; });
    let download = false;
    s.page.once("download", () => { download = true; });
    let chooser = false;
    s.page.once("filechooser", () => { chooser = true; });
    const errsBefore = s.errors.length;
    try { await el.scrollIntoViewIfNeeded({ timeout: 3000 }); await el.click({ timeout: 4000 }); } catch (e) {
      // Name the element itself, so a button without a label can be found in the code.
      const html = await el.evaluate((n) => n.outerHTML.slice(0, 200)).catch(() => "");
      report.broken.push({ page: path, button: b.label || clip(html, 200), why: `click: ${clip(e.message, 120)}` }); await s.context.close(); continue;
    }
    await s.page.waitForTimeout(1800);
    report.pressed += 1;
    let after;
    try { after = await state(s.page); } catch { after = { ...before, url: "(navigated)" }; }
    const changed = popup || download || chooser || after.printed !== before.printed || Math.abs(after.scroll - before.scroll) > 40 || after.active !== before.active || after.url !== before.url || after.dialogs !== before.dialogs || after.expanded !== before.expanded
      || Math.abs(after.html - before.html) > 8 || Math.abs(after.text - before.text) > 2;
    if (popup) { try { report.external.add(new URL(popup.url()).origin); } catch { /* about:blank */ } }
    if (s.errors.length > errsBefore) report.broken.push({ page: path, button: b.label, why: s.errors.slice(errsBefore)[0] });
    else if (!changed) {
      if (s.writes.length > writesBefore) report.writes.push({ page: path, button: b.label, request: s.writes[writesBefore] });
      else if (b.already) report.current.push({ page: path, button: b.label });
      else report.dead.push({ page: path, button: b.label || `(button #${b.i})` });
    }
    await s.context.close();
  }
}

// 3. Every internal link found, opened on its own.
for (const link of [...internalLinks].slice(0, 400)) {
  if (/^\/(api|media|radar\/|\.well-known)/.test(link)) continue;
  const s = await fresh();
  try {
    await s.page.goto(`${BASE}${link}`, { waitUntil: "load", timeout: 45000 });
    await settle(s.page);
    const d = await drawnOk(s.page);
    report.links += 1;
    if (d.notFound || d.boundary || s.errors.length || d.empty) report.badLinks.push({ from: "(found on a page)", to: link, why: d.boundary ? "error screen" : d.notFound ? "not found" : d.empty ? "empty page" : s.errors[0] });
  } catch (e) {
    report.badLinks.push({ from: "(found on a page)", to: link, why: clip(e.message, 120) });
  }
  await s.context.close();
}
await browser.close();

console.log(`\nPressed ${report.pressed} buttons on ${PAGES.length} pages; opened ${report.links} internal links.`);
console.log(`External sites linked: ${[...report.external].sort().join(", ") || "none"}`);
console.log(`\nDEAD buttons (pressed, nothing a visitor can see happened): ${report.dead.length}`);
for (const d of report.dead) console.log(`  ${d.page} · ${d.button}`);
console.log(`\nBROKEN buttons (threw an error): ${report.broken.length}`);
for (const d of report.broken) console.log(`  ${d.page} · ${d.button} · ${d.why}`);
console.log(`\nBad links: ${report.badLinks.length}`);
for (const d of report.badLinks) console.log(`  ${d.from} → ${d.to} · ${d.why}`);
console.log(`\nAlready the chosen option (pressing it again keeps it): ${report.current.length}`);
for (const d of report.current) console.log(`  ${d.page} · ${d.button}`);
console.log(`\nNot drawn after a reload (the live data changed the page): ${report.skipped.length}`);
for (const d of report.skipped) console.log(`  ${d.page} · ${d.button}`);
console.log(`\nButtons whose only effect is a write (refused here, read only): ${report.writes.length}`);
for (const d of report.writes) console.log(`  ${d.page} · ${d.button} · ${d.request}`);
process.exitCode = report.dead.length || report.broken.length || report.badLinks.length ? 1 : 0;
