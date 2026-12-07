// Regression test: the dark premium LikeLink2 Studio and the public site are
// two separate surfaces.
//
// History: `/` once fell through to the cream/beige marketplace shell
// (AppShell + TopBar + FeedView). It was then pointed at the Studio. Since the
// 2026-10 public redesign, `/` is the public discovery home (PublicSite) and
// the Studio lives at /studio. These tests fail the build if:
//   • the router stops resolving studio deep links
//   • the root falls back to the cream marketplace shell or the Studio
//   • /studio stops mounting StudioShell
//   • the Studio loses views, RTL handling, or its dark stylesheet
//   • fabricated metrics creep back into the Studio surface
//   • the Studio loses the site's editorial line (the owner, 6.12: "the Studio looks like another site, colours
//     differ, no way back home"): src/studioEditorial.css, imported last, redraws the Studio in the public site's
//     near-white / obsidian line under .ll-studio only; the dark palette stays defined for every other dark surface.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

import { parsePath, tabToPath } from "../src/utils/routing.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => readFileSync(path.join(ROOT, rel), "utf8");

const APP = read("src/App.jsx");
const SHELL = read("src/components/studio/StudioShell.jsx");
const STUDIO_CSS = read("src/studio.css");
const MAIN = read("src/main.jsx");
const INDEX_CSS = read("src/index.css");
const LUXURY_CSS = read("src/luxury.css");
const PUBLIC_LUXURY_CSS = read("public/luxury.css");

// The full Studio information architecture requested for the command center.
const REQUIRED_VIEWS = [
  "overview",
  "luna",
  "products",
  "product-intelligence",
  "self-marketing",
  "inbox",
  "ugc",
  "video",
  "creator-lab",
  "content",
  "campaigns",
  "trends",
  "publishing",
  "performance",
  "trust",
  "autopilot",
  "recommendations",
  "settings",
];

test("router resolves the Studio deep links the shell depends on", () => {
  assert.deepEqual(parsePath("/"), { type: "landing" });
  assert.deepEqual(parsePath("/studio"), { type: "app", tab: "sell", view: undefined });
  assert.deepEqual(parsePath("/studio/luna"), { type: "app", tab: "sell", view: "luna" });
  assert.deepEqual(parsePath("/studio/product-intelligence"), {
    type: "app",
    tab: "sell",
    view: "product-intelligence",
  });
  // "sell" is the legacy alias used by older callers (FeedView hero CTA).
  assert.deepEqual(parsePath("/sell"), { type: "app", tab: "sell", view: undefined });
  assert.deepEqual(parsePath("/feed"), { type: "app", tab: "feed" });
  assert.deepEqual(parsePath("/admin"), { type: "app", tab: "admin" });
  assert.deepEqual(parsePath("/u/creator-slug"), { type: "creator", slug: "creator-slug" });
  assert.deepEqual(parsePath("/p/product-1"), { type: "product", id: "product-1" });
  assert.equal(tabToPath("sell"), "/studio");
});

test("App routes the root to the public discovery site and /studio to the dark Studio", () => {
  assert.ok(/PUBLIC_TYPES = new Set\(\["landing"/.test(APP), "the landing route must be a public discovery route");
  const publicBranch = APP.match(/if \(PUBLIC_TYPES\.has\(publicRoute\.type\)\)[\s\S]*?\n  \}/);
  assert.ok(publicBranch && publicBranch[0].includes("<PublicSite"), "public routes must render PublicSite");
  assert.ok(!/<FeedView|<TopBar/.test(APP), "the cream marketplace shell must not come back");
  assert.ok(
    /setTheme\("dark", false\)/.test(APP),
    "App must force the dark theme for the Studio surface"
  );
  assert.ok(
    /if \(tab === "sell"\)[\s\S]*?<StudioShell/.test(APP),
    "the sell tab must still mount StudioShell"
  );
});

test("Studio declares the full command-center navigation", () => {
  for (const view of REQUIRED_VIEWS) {
    assert.ok(SHELL.includes(`"${view}"`), `StudioShell must declare the "${view}" view`);
  }
  for (const section of ["core", "create", "grow", "operate"]) {
    assert.ok(SHELL.includes(`id: "${section}"`), `StudioShell must declare the "${section}" section`);
  }
  for (const he of ["לונה", "מוצרים", "קמפיינים", "טרנדים", "פרסום", "ביצועים", "אמון", "המלצות", "הגדרות"]) {
    assert.ok(SHELL.includes(he), `StudioShell must expose the Hebrew label ${he}`);
  }
});

test("Studio is RTL-correct and ships its dark stylesheet", () => {
  assert.ok(
    /dir=\{lang === "he" \? "rtl" : "ltr"\}/.test(SHELL),
    "StudioShell root must switch dir between rtl (he) and ltr (en)"
  );
  assert.ok(MAIN.includes("studio.css"), "main.jsx must import the Studio stylesheet");
  // Every Studio stylesheet class must actually be used by the shell — no dead CSS.
  const usedClasses = [
    "ll-studio",
    "ll-card",
    "ll-grad-text",
    "ll-nav-item",
    "ll-glow",
    "ll-tap",
    "ll-header",
    "ll-page-title",
    "ll-page-subtitle",
    "ll-stat-card",
    "ll-stat-icon",
    "ll-stat-value",
    "ll-stat-label",
  ];
  for (const cls of usedClasses) {
    assert.ok(STUDIO_CSS.includes(`.${cls}`), `studio.css must define .${cls}`);
    assert.ok(SHELL.includes(cls), `StudioShell must use .${cls}`);
  }
});

test("dark palette is deep navy with blue/violet AI accents", () => {
  const darkBlock = INDEX_CSS.match(/\[data-theme="dark"\]\s*\{[\s\S]*?\n\}/);
  assert.ok(darkBlock, 'index.css must define a [data-theme="dark"] palette');
  const block = darkBlock[0];
  assert.ok(/--bg:\s*#0b0d1a/.test(block), "dark --bg must be deep navy (#0b0d1a)");
  assert.ok(/--bg-elevated:\s*#111327/.test(block), "dark --bg-elevated must be navy (#111327)");
  assert.ok(/--accent:\s*#7aa3ff/.test(block), "dark --accent must be electric blue (#7aa3ff)");
  assert.ok(/--accent-2:\s*#b38dff/.test(block), "dark --accent-2 must be violet (#b38dff)");
});

test("luxury cream layer stays synced and scoped to light theme only", () => {
  // index.html loads /public/luxury.css via <link> AFTER the compiled bundle,
  // so an unscoped copy would silently clobber the dark Studio palette and
  // render the command center cream/white instead of deep navy.
  const norm = (s) => s.replace(/\r\n/g, "\n");
  assert.equal(
    norm(PUBLIC_LUXURY_CSS),
    norm(LUXURY_CSS),
    "public/luxury.css must stay in sync with src/luxury.css (the bundled copy)"
  );
  assert.ok(
    !/html,\s*body,\s*#root\s*\{[^}]*background/.test(PUBLIC_LUXURY_CSS),
    "no unscoped html/body/#root cream canvas rule may exist"
  );
  assert.ok(
    PUBLIC_LUXURY_CSS.includes(':root:not([data-theme="dark"])'),
    "the legacy --bg palette remap must be scoped to non-dark theme"
  );
  assert.ok(
    PUBLIC_LUXURY_CSS.includes('html:not([data-theme="dark"]) body'),
    "the cream canvas background must be scoped via the html ancestor"
  );
});

test("Studio never fabricates metrics, creators or publications", () => {
  const fabricated = [
    /\b\d+(\.\d+)?\s?M\s+(views|reach|impressions)\b/i,
    /\b\d+(\.\d+)?\s?K\s+(views|followers|clicks)\b/i,
    /\+\d+(\.\d+)?%\s*(growth|reach|engagement)/i,
    /\b2\.4M\b/,
    /\b186K\b/,
    /\b12\.7K\b/,
  ];
  for (const pattern of fabricated) {
    assert.ok(!pattern.test(SHELL), `StudioShell must not contain fabricated metric ${pattern}`);
  }
  assert.ok(SHELL.includes("useMarketplace"), "StudioShell must read real data from MarketplaceContext");
  for (const token of ["trustGateReport", "verifyProduct", "TRUST_STATE"]) {
    assert.ok(SHELL.includes(token), `StudioShell must use the real Trust engine (${token})`);
  }
});

test("every Studio panel is wired to a real existing implementation", () => {
  const realModules = [
    "LunaAssistant",
    "SellView",
    "StudioHub",
    "SellerEngagement",
    "AutoVideoStudio",
    "AvatarStudio",
    "MarketingHub",
    "CampaignBuilder",
    "GrowthOS",
    "AnalyticsDashboard",
    "AutoPilot",
    "CreatorGrowthWorkspace",
    "CreatorInbox",
  ];
  for (const mod of realModules) {
    assert.ok(SHELL.includes(mod), `StudioShell must reuse the real ${mod} implementation`);
  }
  assert.ok(SHELL.includes("CreatorGrowthWorkspace"), "self-marketing must render the real creator growth workspace");
  assert.ok(SHELL.includes("CreatorInbox"), "Messages must render the participant-scoped inbox");
  assert.ok(!/from\s+["'][^"']*mocks?\//.test(SHELL), "StudioShell must not import from a mock layer");
  assert.ok(!/\bMOCK_|\bFAKE_|\bDUMMY_/.test(SHELL), "StudioShell must not define mock/fake/dummy data");
});


test("the Studio wears the site's editorial line, with a way home and hover explanations", () => {
  const ED = read("src/studioEditorial.css");
  const order = ["studio.css", "studio-home.css", "public.css", "studioEditorial.css"].map((f) => MAIN.indexOf(f));
  assert.ok(order.every((i) => i > 0), "main.jsx imports every Studio sheet and the editorial layer");
  assert.ok(order.every((v, i) => i === 0 || v > order[i - 1]), "the editorial layer is imported last, so it wins");
  const rules = ED.replace(/\/\*[\s\S]*?\*\//g, "").split("}").map((r) => r.split("{")[0].trim()).filter(Boolean);
  for (const sel of rules) {
    if (sel.startsWith("@")) continue;
    // split on top-level commas only (a :where(a, b) list belongs to its own part)
    const parts = []; let depth = 0, cur = "";
    for (const ch of sel) {
      if (ch === "(") depth++;
      if (ch === ")") depth--;
      if (ch === "," && depth === 0) { parts.push(cur); cur = ""; } else cur += ch;
    }
    parts.push(cur);
    for (const part of parts) {
      assert.ok(/\.ll-studio/.test(part), `every editorial rule is scoped to the Studio: ${part.trim()}`);
    }
  }
  assert.ok(/--bg:\s*#fbfbfd/.test(ED) && /--accent:\s*#09090b/.test(ED), "the site's canvas and obsidian accent");
  assert.ok(SHELL.includes('className="ll-home-brand"') && SHELL.includes("withBase(\"/\")"), "the wordmark leads home");
  assert.ok(SHELL.includes("לאתר הראשי"), "a visible link back to the site");
  assert.ok(SHELL.includes("<HoverTips />"), "hover explanations inside the Studio");
});
