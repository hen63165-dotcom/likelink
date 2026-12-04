#!/usr/bin/env node
// The public pages as a visitor sees them (the owner, 3.12, phase A: "no error screen, no null%, no internal log").
// Opens the home, the radar (every tab), the English radar, the ledger, the magic button and /en, in Hebrew and
// English, at phone and desktop width, and fails (exit 1) on: a page error, the site's error screen or a section's
// fallback line, a bare null / undefined / NaN / Infinity in the visible text, or a page wider than the screen.
// The report-only security policy's violations are counted and printed (never a failure while it only reports).
// Every write is aborted; no store link is opened; nothing is saved but the log.
import { createRequire } from "node:module";

const BASE = /^(https:\/\/[a-z0-9.-]+\.vercel\.app|http:\/\/127\.0\.0\.1:\d{4})$/.test(process.env.AUDIT_BASE || "") ? process.env.AUDIT_BASE : "https://likelink2.vercel.app";

/** What a visitor must never read: a raw empty value where a number or a word belongs. */
export const RAW = /(^|[^\p{L}\p{N}_])(null|undefined|NaN|-?Infinity)(?=$|[^\p{L}\p{N}_])/u;
/** The site's whole-page error screen and a section's fallback line (SectionBoundary). */
export const BROKEN = /משהו השתבש בדף הזה|Something went wrong on this page|החלק הזה נמדד מחדש|This part is being measured again/;

const LIVE = process.env.DISPLAY_LIVE === "1";

const PAGES = [
  ["home", "/", ["he"]],
  ["radar", "/radar", ["he", "en"]],
  ["radar-en", "/en/radar", ["en"]],
  ["ledger", "/ledger", ["he", "en"]],
  ["magic", "/magic", ["he", "en"]],
  ["en", "/en", ["en"]],
];

async function main() {
  // Loaded only when the check runs, so the tests can read its rules without a browser installed.
  const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright");
  const browser = await chromium.launch({ channel: "chrome" }).catch(() => chromium.launch());
  const failures = [];
  const fail = (m) => { failures.push(m); console.log(`FAIL ${m}`); };
  let cspTotal = 0;
  console.log(`BASE ${BASE} ${LIVE ? "live path (?cloud=1)" : "automated path (the shipped copy)"}`);
  for (const [vp, w, h] of [["phone", 390, 844], ["desktop", 1440, 900]]) {
    for (const [name, path, langs] of PAGES) {
      for (const lang of langs) {
        const ctx = await browser.newContext({ viewport: { width: w, height: h }, locale: lang === "he" ? "he-IL" : "en-US" });
        await ctx.addInitScript((l) => { try { localStorage.setItem("sch:local:ui:lang", l); } catch { /* private window */ } }, lang);
        // An automated browser reads the shipped copy and the radar's public file (src/lib/automation.js);
        // DISPLAY_LIVE=1 checks the live path a visitor gets, as the check after a deployment does.
        if (LIVE) await ctx.addInitScript(() => { try { sessionStorage.setItem("ll.cloud", "1"); } catch { /* no storage */ } });
        await ctx.route("**/*", (r) => (r.request().method() === "GET" || r.request().method() === "HEAD" ? r.continue() : r.abort()));
        const page = await ctx.newPage();
        const errors = [];
        let csp = 0;
        page.on("pageerror", (e) => errors.push(String(e?.message || e).slice(0, 160)));
        page.on("console", (m) => { if (/Report Only|Content Security Policy/i.test(m.text())) csp += 1; });
        const label = `${vp} ${lang} ${name}`;
        const resp = await page.goto(BASE + path, { waitUntil: "load", timeout: 45_000 }).catch((e) => { fail(`${label}: load ${e.message.slice(0, 80)}`); return null; });
        if (!resp) { await ctx.close(); continue; }
        if (resp.status() >= 400) fail(`${label}: HTTP ${resp.status()}`);
        await page.waitForTimeout(5_000);
        const tabs = name.startsWith("radar") ? await page.locator('[role="tablist"].lx-rdr-tablist [role="tab"]').count() : 0;
        const views = [null, ...Array.from({ length: tabs }, (_, i) => i)];
        for (const t of views) {
          if (t !== null) {
            await page.locator('[role="tablist"].lx-rdr-tablist [role="tab"]').nth(t).click().catch(() => null);
            await page.waitForTimeout(2_500);
          }
          const view = t === null ? label : `${label} tab ${t + 1}`;
          const info = await page.evaluate(() => ({
            text: document.body?.innerText || "",
            wide: document.documentElement.scrollWidth > window.innerWidth + 1,
          })).catch(() => ({ text: "", wide: false }));
          const raw = info.text.split("\n").find((line) => /\S/.test(line) && RAW.test(line));
          if (BROKEN.test(info.text)) fail(`${view}: an error screen or a section's fallback line`);
          if (raw) fail(`${view}: raw value in "${raw.trim().slice(0, 90)}"`);
          if (info.wide) fail(`${view}: wider than the screen`);
        }
        if (errors.length) fail(`${label}: page error ${errors[0]}`);
        cspTotal += csp;
        console.log(`PAGE ${label} ${JSON.stringify({ status: resp.status(), tabs, errors: errors.length, cspReportOnly: csp })}`);
        await ctx.close();
      }
    }
  }
  await browser.close();
  console.log(`CSP_REPORT_ONLY ${cspTotal}`);
  console.log(failures.length ? `DISPLAY FAILED ${failures.length}` : "DISPLAY OK");
  process.exit(failures.length ? 1 : 0);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(`display check: ${e.message}`); process.exit(1); });
