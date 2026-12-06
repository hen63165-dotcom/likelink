// AURA phase 1 (the owner, 6.12: "Go"): the design tokens, the shell's additions and the code split, pinned.
//  - The tokens name the editorial look's own --lx-* variables (no second palette).
//  - The heavy pages are their own chunks; every route keeps its page and its head.
//  - The heart opens the saved list (the same favorites the cards save); the bag opens the existing cart drawer
//    and shows only when that cart holds something; no free-shipping line, total or cart the site cannot back.
//  - New public words say what IS (no "לא" / "אין" / "ללא"), and nothing here touches checkout or a radar.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parsePath } from "../src/utils/routing.js";
import { savedProducts } from "../src/lib/savedProducts.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the tokens map to the editorial variables and the glass utilities exist", async () => {
  const cfg = (await import("../tailwind.config.js")).default;
  const aura = cfg.theme.extend.colors.aura;
  for (const [name, v] of Object.entries(aura)) assert.match(v, /^var\(--lx-/, `${name} is an editorial variable`);
  for (const k of ["paper", "surface", "ink", "mute", "line", "obsidian", "live", "glass"]) assert.ok(aura[k], k);
  assert.equal(cfg.theme.extend.boxShadow.aura, "var(--lx-shadow)");
  assert.ok(cfg.theme.extend.keyframes.auraDrawerRtl && cfg.theme.extend.keyframes.auraDrawerLtr);
  assert.equal(cfg.plugins.length, 1, "the glass utilities");
  assert.ok(cfg.theme.extend.colors.canvas && cfg.theme.extend.animation["fade-in"], "the older tokens stay");
});

test("the heavy pages are lazy chunks and every route still reaches its page", () => {
  const site = read("src/components/discover/PublicSite.jsx");
  for (const mod of ["./radar", "./magic", "./radarPro", "./join", "./status"]) {
    assert.doesNotMatch(site, new RegExp(`^import [^\\n]* from "${mod.replace(".", "\\.")}(\\.jsx)?";`, "m"), `${mod} is not in the site's own chunk`);
  }
  const chunks = read("src/components/discover/pageChunks.js");
  for (const t of ["radar", "radarPro", "magic", "join", "status", "ledger"]) assert.match(chunks, new RegExp(`\\b${t}: \\(\\) => import\\(`), t);
  for (const [name, type] of [["StatusPage", "status"], ["JoinPage", "join"], ["MagicPage", "magic"], ["RadarPage", "radar"], ["RadarProPage", "radarPro"]]) {
    assert.match(site, new RegExp(`const ${name} = lazy\\(pageExport\\("${type}", "${name}"\\)\\)`), name);
  }
  assert.match(site, /<Suspense fallback=\{<PageLoading \/>\}>\{page\}<\/Suspense>/, "the shell stays while a page loads");
  for (const path of ["/radar", "/en/radar", "/radar-pro", "/magic", "/join", "/status", "/ledger"]) {
    assert.ok(["radar", "radarPro", "magic", "join", "status", "ledger"].includes(parsePath(path).type), path);
  }
  assert.match(read("src/App.jsx"), /m\.preloadRoute\(type\)/, "a first visit asks for its page together with the site");
});

test("one board loader: radar.jsx re-exports it, /magic and /radar-pro read it without the radar page", () => {
  const radar = read("src/components/discover/radar.jsx");
  assert.match(radar, /export \{ RADAR_BOARD_HOME, loadBoard, radarAccess \};/);
  assert.doesNotMatch(radar, /export async function loadBoard/);
  assert.match(read("src/components/discover/magic.jsx"), /import \{ loadBoard \} from "\.\/radarLoad\.js";/);
  assert.match(read("src/components/discover/radarPro.jsx"), /import \{ loadBoard \} from "\.\/radarLoad\.js";/);
  assert.match(read("src/components/discover/radarLoad.js"), /sanitizeBoard\(/, "only the sanitizer's output renders");
});

test("the heart opens the saved list; the bag opens the existing cart and only when it holds something", () => {
  const drawers = read("src/components/discover/AuraDrawers.jsx");
  assert.match(drawers, /const \{ cartCount, setIsOpen \} = useCart\(\);\n  if \(!cartCount\) return null;/);
  assert.match(drawers, /onClick=\{\(\) => setIsOpen\(true\)\}/);
  assert.match(drawers, /toggleFavorite\(p\.id\)/);
  assert.match(drawers, /role="dialog" aria-modal="true"/);
  const code = drawers.split("\n").filter((l) => !/^\s*(\/\/|\/?\*)/.test(l)).join("\n");
  assert.doesNotMatch(code, /משלוח חינם|free shipping|addItem|createPayPal|checkout/i, "no shipping line, no checkout");
  const shell = read("src/components/discover/PublicShell.jsx");
  assert.match(shell, /<HeaderSaved /);
  assert.match(shell, /<HeaderBag \/>/);
  assert.match(shell, /<SavedDrawer open=\{saved\}/);
  assert.match(read("src/main.jsx"), /import '\.\/public\.css'\n[^\n]*\nimport '\.\/aura\.css'/, "after the editorial look");
});

test("the saved list shows the graph's products, newest saved first, each once", () => {
  const p = (id) => ({ id });
  const graph = { byId: new Map([["a", p("a")], ["b", p("b")], ["c", p("c")]]) };
  assert.deepEqual(savedProducts(["a", "gone", "b", "c"], graph).map((x) => x.id), ["c", "b", "a"]);
  assert.deepEqual(savedProducts(["a", "a"], graph).map((x) => x.id), ["a"]);
  assert.deepEqual(savedProducts(["a", "b", "c"], graph, 2).map((x) => x.id), ["c", "b"]);
  assert.deepEqual(savedProducts(null, graph), []);
  assert.deepEqual(savedProducts(["a"], null), []);
});

test("the new public words say what IS", () => {
  const words = ["src/components/discover/AuraDrawers.jsx", "src/components/discover/PublicShell.jsx", "src/components/discover/PublicSite.jsx"]
    .map(read)
    .flatMap((src) => [...src.matchAll(/L\("([^"]*[֐-׿][^"]*)"/g)].map((m) => m[1]));
  const added = words.filter((w) => /שמור|המקורית|טוען את העמוד|הסל/.test(w));
  assert.ok(added.length >= 6, "the new strings are found");
  for (const w of added) assert.doesNotMatch(w, /(^|[\s,.·])(לא|אין|ללא)(?=[\s,.·]|$)/, w);
  assert.doesNotMatch(added.join(" "), /!/);
});
