// 🏛️ The command room's and the account page's screens: /admin renders only the gate (the room and the
// site's admin view are separate chunks loaded after the server said yes), the account page's prices
// and terms version are the server's own, the published legal pages are their source copies, and the
// copy keeps the owner's tone (no exclamation marks, no hype words).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { V2_PLANS } from "../radar-v2/edge/paypal.js";
import { V2_TERMS_VERSION } from "../radar-v2/edge/account.js";

const read = (f) => readFileSync(f, "utf8");
const hebrewText = (src) => [...src.matchAll(/["'`>]([^"'`<>]*[֐-׿][^"'`<>]*)["'`<]/g)].map((m) => m[1]);

test("/admin renders the gate only; the room and the site's admin view load after the server confirmed the owner", () => {
  const app = read("src/App.jsx");
  assert.match(app, /const AdminGate = lazy\(\(\) => import\("\.\/components\/admin\/AdminGate"\)\)/);
  assert.ok(!/import\("\.\/components\/admin\/AdminView"\)/.test(app), "the old admin view is no longer reachable without the gate");
  const gate = read("src/components/admin/AdminGate.jsx");
  assert.match(gate, /lazy\(\(\) => import\("\.\/CommandRoom"\)\)/);
  assert.match(gate, /route=\{\{ type: "notFound" \}\}/, "everyone else sees the site's own 404");
  assert.match(gate, /\/admin\/hello/);
  assert.ok(!/AdminView/.test(gate), "the gate never loads the admin view itself");
  const room = read("src/components/admin/CommandRoom.jsx");
  assert.match(room, /lazy\(\(\) => import\("\.\/AdminView"\)\)/);
  assert.match(room, /IDLE_MS = 15 \* 60_000/);
});

test("the account page shows the server's own prices and terms version; the legal pages are their source copies", () => {
  const js = read("public/v2-account.js");
  assert.match(js, new RegExp(`const TERMS = "${V2_TERMS_VERSION}"`));
  const prices = Object.fromEntries(Object.entries(V2_PLANS).map(([k, p]) => [k, p.price]));
  assert.match(js, new RegExp(`pro: \\{ m: ${prices.pro_m}, y: ${prices.pro_y} \\}, biz: \\{ m: ${prices.biz_m}, y: ${prices.biz_y} \\}`));
  const html = read("public/v2-account.html");
  assert.match(html, /מחזור גישה ראשון — מוגבל ל־100 חשבונות פעילים/);
  assert.match(html, /href="\/v2-terms"/);
  for (const f of ["v2-terms.html", "v2-privacy.html", "v2-legal.css"]) assert.equal(read(`public/${f}`), read(`radar-v2/legal/${f}`), `public/${f} is radar-v2/legal/${f}`);
  assert.match(read("radar-v2/legal/v2-terms.html"), new RegExp(V2_TERMS_VERSION));
  assert.match(read("radar-v2/legal/v2-terms.html"), /מפתח גישה/, "the terms describe the real sign-in");
  assert.ok(!/קוד חד־פעמי למייל|חשבון Google/.test(read("radar-v2/legal/v2-terms.html")), "no sign-in that does not exist");
  assert.ok(!/מזהה משתמש ומייל/.test(read("radar-v2/legal/v2-privacy.html")), "the privacy page stores no e-mail for an account");
});

test("the owner's tone: no exclamation marks and no hype words on the room, the gate or the account page", () => {
  const HYPE = /מדהים|מטורף|ענק|חסר תקדים|מהפכני|הכי טוב|מספר 1|מובטח|בטוח ב־100/;
  for (const f of ["src/components/admin/CommandRoom.jsx", "src/components/admin/AdminGate.jsx", "public/v2-account.html", "public/v2-account.js", "public/v2-push-sw.js", "radar-v2/edge/webpush.js"]) {
    for (const t of hebrewText(read(f))) {
      assert.ok(!t.includes("!"), `${f}: "${t}"`);
      assert.ok(!HYPE.test(t), `${f}: "${t}"`);
    }
  }
});

test("the device's push worker reads the headline with its own token and controls no page", () => {
  const sw = read("public/v2-push-sw.js");
  assert.match(sw, /\/api\/v2\/push\/latest\?k=/);
  assert.match(sw, /credentials: "omit"/);
  assert.match(read("src/components/admin/CommandRoom.jsx"), /register\("\/v2-push-sw\.js", \{ scope: "\/v2-push\/" \}\)/);
});
