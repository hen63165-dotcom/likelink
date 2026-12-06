// Visitors' writes, connected and quiet (the owner, 4.12: "connect, fix, verify, find every weakness — everything
// working and connected, no failures"). What the logs and an intercepted browser showed that day:
//  1. Every visitor's browser wrote the shared reels list back on load (VideoContext). A returning visitor's old
//     list (60 reels, 38,197 bytes) carried reels an audit had taken down; the server refused it every time
//     (401, "rejected 44", then 51), and the visitor kept seeing them. Now only a creator's device or the admin
//     panel writes it; a shopper follows the cloud.
//  2. A product view sent all 183 stored clicks back (37,898 bytes), and a tap on "to the store" also sent the
//     whole products list (about 1 MB) to raise one counter. Now each sends its own event only.
//  3. The single-event writers (funnel, engagement, the radar's and the magic page's exits) carried the admin
//     token when a tab had /admin unlocked; an admin write skips the merge and would have replaced the whole
//     list with one event. Now they go without identity and the server appends them.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { followCloud, hasWriterSession } from "../src/lib/videoSync.js";
import { applyStoreWritePolicy } from "../api/_utils/storeWritePolicy.mjs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const reel = (id, extra = {}) => ({ id, public: true, videoUrl: `https://hen63165-dotcom.github.io/likelink/media/reels/${id}.mp4`, createdAt: 1, ...extra });

test("only a signed-in creator or the unlocked admin panel may write the shared reels list", () => {
  assert.equal(hasWriterSession([], false), false);
  assert.equal(hasWriterSession(["likelink_videos_v1", "ll.compass.persona"], false), false, "a shopper's own keys");
  assert.equal(hasWriterSession(["sb-vjitiuirqfysexsxdxqx-auth-token"], false), true, "a Supabase session on this device");
  assert.equal(hasWriterSession([], true), true, "the admin panel");
  assert.equal(hasWriterSession(null, false), false);
});

test("a shopper's reels follow the cloud: a taken-down reel leaves, the cloud's copy wins, a draft stays", () => {
  const local = [reel("a", { views: 9 }), reel("gone"), { id: "draft", public: false, videoUrl: "blob:x" }];
  const cloud = [reel("a", { views: 2 }), reel("b")];
  const out = followCloud(local, cloud);
  assert.deepEqual(out.map((v) => v.id).sort(), ["a", "b", "draft"]);
  assert.equal(out.find((v) => v.id === "a").views, 2, "the cloud's record, never a stale local count");
  assert.deepEqual(followCloud(local, []), local, "an empty or failed read is never a takedown");
});

test("the reels list is mirrored only from a writer's device, and a shopper follows the cloud", () => {
  const ctx = read("src/context/VideoContext.jsx");
  assert.match(ctx, /if \(!videos\.length \|\| !writerHere\(\)\) return;/);
  assert.match(ctx, /writerHere\(\) \? mergeVideos\(prev, safeList\) : followCloud\(prev, safeList\)/);
});

test("a view and a store tap send their own event only, never a whole list", () => {
  const ctx = read("src/context/MarketplaceContext.jsx");
  const click = ctx.slice(ctx.indexOf("const recordClick = useCallback("), ctx.indexOf("const recordProductView = useCallback("));
  const view = ctx.slice(ctx.indexOf("const recordProductView = useCallback("), ctx.indexOf("const recordProductView = useCallback(") + 1600);
  for (const part of [click, view]) {
    assert.doesNotMatch(part, /persistClicks\(|persistProducts\(|persistNotifications\(/, "no whole-list write on a visitor's event");
  }
  assert.match(click, /appendShared\(K\.clicks, \[c\]/);
  assert.match(click, /appendShared\(K\.products, \[\{ id: current\.id, marketerId: current\.marketerId, clicks:/);
  assert.match(click, /appendShared\(K\.notifications, \[note\]\)/);
  assert.match(view, /appendShared\(K\.clicks, \[v\]/);
  assert.match(ctx, /const appendShared = useCallback\(\(key, items, opts = \{\}\) => setJSON\(key, items, true, \{ \.\.\.opts, anonymous: true \}\), \[\]\);/);
});

test("appended events go without identity, so the admin token can never replace a list with one event", () => {
  const storage = read("src/lib/storage.js");
  assert.match(storage, /const token = opts\.anonymous \? "" : \(readAdminToken\(\) \|\|/);
  assert.match(storage, /anonymous: Boolean\(opts\?\.anonymous\)/);
  for (const [file, re] of [
    ["src/lib/funnel.js", /storage\.set\(FUNNEL_KEY, JSON\.stringify\(\[ev\]\), true, \{ anonymous: true \}\)/],
    ["src/lib/engagement.js", /storage\.set\(ENGAGEMENT_KEY, JSON\.stringify\(\[ev\]\), true, \{ anonymous: true \}\)/],
    ["src/components/discover/radar.jsx", /storage\.set\("marketplace:clicks", JSON\.stringify\(\[ev\]\), true, \{ keepalive: true, anonymous: true \}\)/],
    ["src/components/discover/magic.jsx", /storage\.set\("marketplace:clicks", JSON\.stringify\(\[ev\]\), true, \{ keepalive: true, anonymous: true \}\)/],
  ]) assert.match(read(file), re, file);
});

test("the server appends each single event and keeps every record a visitor did not send", () => {
  const now = Date.parse("2026-12-05T10:00:00Z");
  const ctx = { ownedMarketerIds: new Set(), now };
  // A view: appended to the stored clicks, nothing else touched.
  const clicks = [{ id: "c1", productId: "p1", ts: now - 5 * 864e5 }];
  const v = applyStoreWritePolicy("marketplace:clicks", JSON.stringify(clicks), JSON.stringify([{ id: "v1", type: "view", productId: "p2", ts: now - 1000 }]), ctx);
  assert.equal(v.ok, true);
  assert.equal(v.rejectedCreates, 0);
  assert.deepEqual(v.value.map((x) => x.id), ["c1", "v1"]);
  // The counter: one product's id and next count; the other products stay exactly as stored.
  const products = [{ id: "p1", marketerId: "m1", title: "a", clicks: 4 }, { id: "p2", marketerId: "m1", title: "b", clicks: 0 }];
  const p = applyStoreWritePolicy("marketplace:products", JSON.stringify(products), JSON.stringify([{ id: "p1", marketerId: "m1", clicks: 5 }]), ctx);
  assert.equal(p.ok, true);
  assert.equal(p.rejectedCreates, 0);
  assert.deepEqual(p.value, [{ ...products[0], clicks: 5 }, products[1]]);
  // A "click" notification for the product's creator: created; the stored ones kept.
  const notes = [{ id: "n0", marketerId: "m1", kind: "click", productId: "p1", ts: now - 864e5 }];
  const n = applyStoreWritePolicy("marketplace:notifications", JSON.stringify(notes), JSON.stringify([{ id: "n1", marketerId: "m1", kind: "click", productId: "p1", ts: now - 1000 }]), ctx);
  assert.equal(n.ok, true);
  assert.equal(n.rejectedCreates, 0);
  assert.deepEqual(n.value.map((x) => x.id).sort(), ["n0", "n1"]);
});

test("a shopper's old reels list is what the server refused (the 401 of 4.12), and a shopper now sends none", () => {
  const ctx = { ownedMarketerIds: new Set(), now: Date.now() };
  const stored = [reel("a", { marketerId: "m1" })];
  const stale = [reel("a", { marketerId: "m1" }), reel("taken-down", { marketerId: "m1" })];
  const r = applyStoreWritePolicy("marketplace:videos", JSON.stringify(stored), JSON.stringify(stale), ctx);
  assert.equal(r.rejectedCreates, 1, "an anonymous create is refused (401): the reason a shopper must not write it");
});
