// The owner, 3.12: a preview link must stay on its own long address so the new version can be seen.
// An old deployment address with no ?preview still moves to production (stale builds never reach customers).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isBranchHost, isPreviewHost, previewRedirect } from "../src/lib/previewHost.js";

const loc = (hostname, search = "", pathname = "/radar", hash = "") => ({ hostname, search, pathname, hash });
const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };

test("production and other hosts never move", () => {
  assert.equal(previewRedirect(loc("likelink2.vercel.app")), null);
  assert.equal(previewRedirect(loc("hen63165-dotcom.github.io")), null);
  assert.equal(previewRedirect(loc("localhost")), null);
  assert.equal(isPreviewHost("likelink2.vercel.app"), false);
});

test("a branch preview address stays on its own host", () => {
  const h = "likelink2-git-claude-radar-v2-core-unif-abc123-hen63165-8727s-projects.vercel.app";
  assert.equal(isBranchHost(h), true);
  assert.equal(previewRedirect(loc(h)), null);
});

test("a deployment address stays with ?preview=1 and remembers it for the tab", () => {
  const h = "likelink2-82p3u2p25-hen63165-8727s-projects.vercel.app";
  const store = mem();
  assert.equal(previewRedirect(loc(h, "?preview=1"), store), null);
  assert.equal(previewRedirect(loc(h, "", "/en/radar"), store), null, "a later page of the same tab stays");
});

test("a bundle Vercel built as a preview stays on its long deployment address", () => {
  const h = "likelink2-82p3u2p25-hen63165-8727s-projects.vercel.app";
  assert.equal(previewRedirect(loc(h), mem(), { buildEnv: "preview" }), null);
  assert.match(readFileSync(new URL("../vite.config.js", import.meta.url), "utf8"), /__LL_DEPLOY_ENV__: JSON\.stringify\(process\.env\.VERCEL_ENV/);
});

test("an old deployment address without ?preview moves to production, keeping the path", () => {
  const h = "likelink2-82p3u2p25-hen63165-8727s-projects.vercel.app";
  assert.equal(previewRedirect(loc(h, "?a=1", "/radar", "#proof"), mem()), "https://likelink2.vercel.app/radar?a=1#proof");
  const closed = { getItem() { throw new Error("closed"); }, setItem() { throw new Error("closed"); } };
  assert.equal(previewRedirect(loc(h, "", "/"), closed), "https://likelink2.vercel.app/");
});

test("App.jsx asks the helper and keeps no inline host check", () => {
  const src = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  assert.match(src, /previewRedirect\(window\.location, store, \{ buildEnv \}\)/);
  assert.doesNotMatch(src, /isLikelinkPreviewHost/);
});
