// Signal honesty (the owner's directive, 13.12, section 11): the words tiktok / viral / amazon beside a
// name in Google's US suggestions are an indirect sign from search. No reading built on them may say the
// product is talked about, or viral, on a network; each says where the sign was read, and carries its
// evidence type.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hypeOf, HYPE_LEVELS, EVIDENCE_TYPES, PROXY_NOTE, evidenceOf } from "../src/lib/growth/hypeMeter.js";
import { marketLight, oneAnswer } from "../src/lib/growth/oneAnswer.js";
import { checkReply, WA_HELP } from "../src/lib/growth/whatsappBot.js";
import { TRAP_READINGS, LIGHTS } from "../src/lib/v2/trapCheck.js";

const CLAIMS = /מדברים עליו|הרשתות מדברות|ברשתות|הרשתות|ויראלי בטיקטוק|talk(s|ed)? about|the networks|viral on/i;
const NEGATIVE = /(^|[\s"(])(לא|אין|ללא)([\s",.:)]|$)/;

const buzzing = hypeOf({ phrase: "soap dispenser", suggestions: ["soap dispenser tiktok"], listings: 120, orders: 400 });
const everywhere = hypeOf({ phrase: "soap dispenser", suggestions: ["soap dispenser amazon"], listings: 9000, orders: 400 });
const early = hypeOf({ phrase: "soap dispenser", suggestions: ["soap dispenser refill"], listings: 120, orders: 400 });

test("a search echo is typed SEARCH_PROXY and the listing count MARKETPLACE_COUNT", () => {
  for (const h of [buzzing, everywhere, early]) {
    assert.deepEqual(h.evidence.map((e) => [e.id, e.type]), [["buzz", "SEARCH_PROXY"], ["listings", "MARKETPLACE_COUNT"], ["orders", "MARKETPLACE_COUNT"]]);
    assert.ok(h.evidence.every((e) => e.measured));
    assert.ok(!h.evidence.some((e) => e.type === "DIRECT_PLATFORM_SIGNAL"));
  }
  assert.equal(buzzing.level, "BUZZING");
  assert.equal(everywhere.level, "EVERYWHERE");
  assert.ok(EVIDENCE_TYPES.SEARCH_PROXY && EVIDENCE_TYPES.DIRECT_PLATFORM_SIGNAL);
});

test("an unanswered source is evidence that was not measured, never a quiet one", () => {
  const h = hypeOf({ phrase: "soap dispenser", suggestions: null, listings: 120 });
  assert.equal(h.level, "MEASURING");
  assert.deepEqual(evidenceOf({ buzz: null, listings: null }).map((e) => e.measured), [false, false]);
  assert.equal(h.evidence.find((e) => e.id === "buzz").measured, false);
});

test("no level, hint, light or reading claims talk on a network", () => {
  const texts = [];
  for (const l of Object.values(HYPE_LEVELS)) texts.push(l.he, l.en, l.hint);
  for (const h of [buzzing, everywhere, early]) texts.push(...h.lines);
  for (const level of Object.keys(HYPE_LEVELS)) for (const role of ["buy", "sell"]) {
    const m = marketLight({ level, listings: 500 }, { role });
    texts.push(m.label, m.text);
    const a = oneAnswer({ hype: { level, listings: 500 }, role });
    texts.push(a.title, a.line);
  }
  for (const r of Object.values(TRAP_READINGS)) texts.push(r.he, r.en, r.hintHe, r.hintEn);
  for (const r of Object.values(LIGHTS)) texts.push(r.he, r.en);
  texts.push(WA_HELP, PROXY_NOTE.he, PROXY_NOTE.en);
  for (const t of texts.filter(Boolean)) assert.ok(!CLAIMS.test(t), `claims a network: ${t}`);
});

test("the buzz levels say where the sign was read", () => {
  for (const level of ["BUZZING", "EVERYWHERE"]) {
    assert.match(HYPE_LEVELS[level].hint, /גוגל בארה״ב/);
    assert.match(marketLight({ level, listings: 500 }).text, /גוגל בארה״ב/);
    assert.match(marketLight({ level, listings: 500 }).text, /סימן עקיף/);
  }
  assert.match(PROXY_NOTE.he, /סימן עקיף/);
  assert.ok(!NEGATIVE.test(PROXY_NOTE.he));
  for (const l of Object.values(HYPE_LEVELS)) assert.ok(!NEGATIVE.test(l.hint), l.hint);
});

test("the WhatsApp reply carries the indirect-sign note only with a search echo", () => {
  const report = { item: { title: "מתקן סבון", price: 20 }, verdict: "OK", notes: [] };
  assert.ok(checkReply({ report, hype: buzzing, link: "https://www.aliexpress.com/item/1.html" }).includes(PROXY_NOTE.he));
  assert.ok(!checkReply({ report, hype: early, link: "https://www.aliexpress.com/item/1.html" }).includes(PROXY_NOTE.he));
});

test("the page takes its words from its own code and the browser copy matches", () => {
  const page = readFileSync(new URL("../src/components/discover/magic.jsx", import.meta.url), "utf8");
  assert.match(page, /HYPE_LEVELS\[hype\.level\]/);
  assert.match(page, /data-evidence="SEARCH_PROXY"/);
  const copy = readFileSync(new URL("../public/v2-check.js", import.meta.url), "utf8");
  assert.ok(!/Talked about on the networks|מדברים עליו ברשתות|הרשתות מדברות/.test(copy));
});
