// Build the host-independent API bundle: edge/bundle/api.mjs.
// One ESM file with every API handler, runnable on Deno (Supabase Edge
// Functions) or Node 18+. Node built-ins stay external as "node:*" imports.
import { build } from "esbuild";
import { builtinModules } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

// The canonical public origin (src/constants/domain.js). On a Fetch host the
// request host is the API's own domain, so links must not be derived from it.
const { PRODUCTION_ORIGIN } = await import("../../src/constants/domain.js");

const builtins = new Set(builtinModules.flatMap((m) => [m, m.split("/")[0]]));
const nodePrefix = {
  name: "node-prefix",
  setup(b) {
    b.onResolve({ filter: /^[a-z_]+(\/[a-z_]+)?$/ }, (args) => (builtins.has(args.path) ? { path: `node:${args.path}`, external: true } : undefined));
    b.onResolve({ filter: /^node:/ }, (args) => ({ path: args.path, external: true }));
  },
};

// Runs before any bundled module: Node globals for Deno, CommonJS require for
// bundled CJS packages, and the Supabase-provided env names the handlers read.
const banner = `
import __process from "node:process";
import { Buffer as __Buffer } from "node:buffer";
import { createRequire as __createRequire } from "node:module";
// A fixed file URL: the bundle may be loaded from https, and only Node
// built-ins are ever required (every package is bundled).
const require = __createRequire("file:///likelink-edge/api.mjs");
globalThis.process ??= __process;
globalThis.Buffer ??= __Buffer;
// Every "process.env" in the bundle reads this object (esbuild define): some
// hosts (Supabase Edge) expose env read-only, and the handlers need the
// Supabase-provided names mapped to the ones they read.
const __likelinkEnv = (() => {
  let src = {};
  try { src = globalThis.Deno?.env?.toObject?.() || {}; } catch { /* no Deno */ }
  if (!Object.keys(src).length) { try { src = { ...__process.env }; } catch { /* no env */ } }
  const e = { ...src };
  if (!e.VITE_SUPABASE_URL && e.SUPABASE_URL) e.VITE_SUPABASE_URL = e.SUPABASE_URL;
  if (!e.VITE_SUPABASE_ANON_KEY && e.SUPABASE_ANON_KEY) e.VITE_SUPABASE_ANON_KEY = e.SUPABASE_ANON_KEY;
  if (!e.PUBLIC_ORIGIN) e.PUBLIC_ORIGIN = ${JSON.stringify(PRODUCTION_ORIGIN)};
  return e;
})();
`.trim();

// EDGE_OUT_DIR (15.12): build into another folder, so a test can rebuild and compare without touching the committed
// bundle (the guardian found main's bundle older than its code twice on 15.12; now the PR's own tests find it first).
const dir = process.env.EDGE_OUT_DIR || "edge/bundle";
const out = `${dir}/api.mjs`;
await build({
  entryPoints: ["edge/entry.mjs"],
  bundle: true,
  format: "esm",
  platform: "neutral",
  mainFields: ["module", "main"],
  conditions: ["import", "node", "default"],
  target: "es2022",
  outfile: out,
  minify: true,
  legalComments: "none",
  banner: { js: banner },
  // 🧷 The bundle's own id (14.12): a placeholder here, replaced below by a fingerprint of the built file, so the
  // running server can say which bundle it is and a check can tell when it is older than main's (on 14.12 the
  // site published /api/v1 for seven hours while the server still ran the previous bundle).
  define: { "process.env": "__likelinkEnv", __LL_BUNDLE_ID__: JSON.stringify("@@LL_BUNDLE_ID@@") },
  plugins: [nodePrefix],
  logLevel: "warning",
});
const raw = readFileSync(out, "utf8");
const id = createHash("sha256").update(raw).digest("hex").slice(0, 16);
writeFileSync(out, raw.split("@@LL_BUNDLE_ID@@").join(id));
writeFileSync(`${dir}/api.id`, `${id}\n`);
const bytes = readFileSync(out);
const sha = createHash("sha256").update(bytes).digest("hex");
writeFileSync(`${dir}/api.sha256`, `${sha}\n`);
console.log(`built ${out} ${(bytes.length / 1024).toFixed(0)} KB sha256=${sha.slice(0, 16)} id=${id}`);
