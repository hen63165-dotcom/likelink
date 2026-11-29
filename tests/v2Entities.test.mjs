// 🧬 Entity resolution (radar-v2/lib/entities.js): one product, one id, from V1's own titles,
// photos and vectors; ids stable, never moved.
import test from "node:test";
import assert from "node:assert/strict";
import { decodeVector, entityId, isEntityId, registryStats, resolveEntities, vectorsOf } from "../radar-v2/lib/entities.js";

const unit = (xs) => { const n = Math.hypot(...xs); return Float32Array.from(xs, (x) => x / n); };
const L = (id, title, extra = {}) => ({ id, title, image: "https://ae01.alicdn.com/x.jpg", link: "https://s.click.aliexpress.com/e/x", price: 20, category: "home", orders: 100, ...extra });

test("ids: lk_ + 10 letters, deterministic from the founding listing", () => {
  const a = entityId("ae", "1005001");
  assert.ok(isEntityId(a));
  assert.equal(a, entityId("ae", "1005001"));
  assert.notEqual(a, entityId("ae", "1005002"));
  assert.notEqual(a, entityId("ae", "1005001", 1), "a salt only on a collision");
});

test("the same photo from two sellers is one product; a different look is another", () => {
  const pool = { 1000001: L("1000001", "cloud lamp humidifier"), 1000002: L("1000002", "humidifier with cloud light"), 1000003: L("1000003", "ceramic mug", { orders: 50 }) };
  const photoVecs = { 1000001: unit([1, 0, 0]), 1000002: unit([1, 0.02, 0]), 1000003: unit([0, 1, 0]) };
  const { registry, today } = resolveEntities({}, pool, { photoVecs, today: "2026-11-30" });
  assert.equal(registryStats(registry).entities, 2);
  assert.equal(registry.of["1000002"].how, "photo");
  assert.equal(registry.of["1000002"].e, registry.of["1000001"].e);
  assert.equal(today.founded, 2);
  assert.equal(today.joined.photo, 1);
});

test("a near-identical title by meaning joins only within the price range and the same area", () => {
  const titleVecs = { 1: unit([1, 0.01, 0]), 2: unit([1, 0.02, 0]), 3: unit([1, 0.015, 0]), 4: unit([1, 0.01, 0]) };
  const pool = {
    1: L("1000001", "mini garlic chopper"), 2: L("1000002", "garlic chopper mini", { price: 25 }),
    3: L("1000003", "garlic chopper electric", { price: 200 }), 4: L("1000004", "mini garlic chopper", { category: "kitchen" }),
  };
  const fixed = Object.fromEntries(Object.entries(pool).map(([k, v]) => [v.id, v]));
  const vecs = Object.fromEntries(Object.entries(titleVecs).map(([k, v]) => [pool[k].id, v]));
  const { registry } = resolveEntities({}, fixed, { titleVecs: vecs, today: "2026-11-30" });
  const e = (id) => registry.of[id].e;
  assert.equal(e("1000002"), e("1000001"), "same product, price within ×3");
  assert.notEqual(e("1000003"), e("1000001"), "the price says it is another product");
  assert.notEqual(e("1000004"), e("1000001"), "another shop area is never merged");
});

test("without vectors only an identical title joins; an id once given never moves", () => {
  const day1 = { 2000001: L("2000001", "Jelly Shoes, Women!"), 2000002: L("2000002", "jelly shoes women") };
  const r1 = resolveEntities({}, day1, { today: "2026-11-30" }).registry;
  assert.equal(r1.of["2000002"].how, "exact title");
  const photoVecs = { 2000001: unit([1, 0]), 2000003: unit([1, 0]) };
  const day2 = { ...day1, 2000003: L("2000003", "beach sandals") };
  const r2 = resolveEntities(r1, day2, { photoVecs, today: "2026-12-01" }).registry;
  assert.equal(r2.of["2000001"].e, r1.of["2000001"].e, "kept");
  assert.equal(r2.of["2000001"].at, "2026-11-30");
  assert.equal(r2.of["2000003"].e, r1.of["2000001"].e, "a new seller of the same photo joins the existing product");
});

test("V1's int8 vectors decode as V1 wrote them", () => {
  const v = new Int8Array([127, -127, 0, 64]);
  const b64 = Buffer.from(v.buffer).toString("base64");
  const d = decodeVector(b64);
  assert.equal(d.length, 4);
  assert.ok(Math.abs(d[0] - 1) < 1e-6 && Math.abs(d[1] + 1) < 1e-6);
  assert.equal(decodeVector(""), null);
  const vs = vectorsOf({ model: "m", vecs: { 1: b64, 2: "" } });
  assert.deepEqual(Object.keys(vs), ["1"]);
  assert.ok(Math.abs(Math.hypot(...vs[1]) - 1) < 1e-5, "normalized");
});

test("titles that read alike but photos that look different are two products (the photo veto)", () => {
  const pool = { 3000001: L("3000001", "phone case clear"), 3000002: L("3000002", "phone case clear shockproof") };
  const titleVecs = { 3000001: unit([1, 0.01]), 3000002: unit([1, 0.02]) };
  const photoVecs = { 3000001: unit([1, 0, 0]), 3000002: unit([0.2, 1, 0]) };
  const { registry, today } = resolveEntities({}, pool, { titleVecs, photoVecs, today: "2026-11-30" });
  assert.notEqual(registry.of["3000002"].e, registry.of["3000001"].e);
  assert.equal(today.vetoed, 1);
  const ok = resolveEntities({}, pool, { titleVecs, photoVecs: { 3000001: unit([1, 0, 0]), 3000002: unit([1, 0.6, 0]) }, today: "2026-11-30" });
  assert.equal(ok.registry.of["3000002"].how, "title");
  assert.equal(ok.today.check.titleJoinsPhoto.n, 1, "the quality check counts it");
});

test("a title join that the photos read later contradict is split out, as a logged event", () => {
  const pool = { 4000001: L("4000001", "led strip lights"), 4000002: L("4000002", "led strip lights usb") };
  const titleVecs = { 4000001: unit([1, 0.01]), 4000002: unit([1, 0.02]) };
  const day1 = resolveEntities({}, pool, { titleVecs, today: "2026-11-30" }).registry;
  assert.equal(day1.of["4000002"].e, day1.of["4000001"].e, "joined by the title (no photo read yet)");
  const photoVecs = { 4000001: unit([1, 0, 0]), 4000002: unit([0, 1, 0]) };
  const { registry, today } = resolveEntities(day1, pool, { titleVecs, photoVecs, today: "2026-12-01" });
  assert.equal(today.split, 1);
  assert.notEqual(registry.of["4000002"].e, registry.of["4000001"].e);
  assert.deepEqual(registry.entities[registry.of["4000001"].e].members, ["4000001"]);
  assert.equal(registry.events.at(-1).kind, "split");
  assert.equal(registry.events.at(-1).member, "4000002");
});
