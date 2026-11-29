// 🔐 V2's ledger (radar-v2/lib/ledger.js): books → root → a hash chain; a day sealed once; texts
// public only after their claims are due; anyone recomputes every hash.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { BOOKS, GENESIS, appendDay, bookText, publicLedger, revealable, rootText, sealDay, verifyLedger } from "../radar-v2/lib/ledger.js";
import { V2 } from "../radar-v2/lib/config.js";

const sha = (t) => createHash("sha256").update(t).digest("hex");
const texts = (d, n = 2) => Object.fromEntries(BOOKS.map((b) => [b, bookText(d, b, Array.from({ length: n }, (_, i) => `${b}|line|${i}`))]));

test("a sealed day: every book hashed, a fixed-order root, a chain link after the previous day", () => {
  const s = sealDay("2026-11-30", texts("2026-11-30"), GENESIS, sha);
  assert.equal(Object.keys(s.entry.books).length, BOOKS.length);
  assert.equal(s.entry.books.g7.lines, 2);
  assert.equal(s.entry.root, sha(rootText("2026-11-30", Object.fromEntries(Object.entries(s.entry.books).map(([b, x]) => [b, x.sha])))));
  assert.match(rootText("2026-11-30", {}), /^v2root\|2026-11-30\|v2\ng3=-\ng7=-\n/, "format 2 from the first seal: a book with no text is a dash, never left out");
  assert.equal(s.entry.prev, GENESIS);
  assert.throws(() => sealDay("not a day", {}, GENESIS, sha));
});

test("append only: a day stands once; the chain refuses a wrong previous link or an earlier day", () => {
  let ledger = {};
  const a = sealDay("2026-11-30", texts("2026-11-30"), GENESIS, sha);
  ({ ledger } = appendDay(ledger, a));
  const again = appendDay(ledger, sealDay("2026-11-30", texts("2026-11-30", 5), a.entry.chain, sha));
  assert.equal(again.appended, false);
  assert.equal(again.why, "day_sealed", "the first seal of a day is never replaced");
  assert.equal(appendDay(ledger, sealDay("2026-12-01", texts("2026-12-01"), GENESIS, sha)).why, "prev_mismatch");
  const b = sealDay("2026-12-01", texts("2026-12-01"), a.entry.chain, sha);
  ({ ledger } = appendDay(ledger, b));
  assert.equal(ledger.days.length, 2);
  assert.equal(appendDay(ledger, sealDay("2026-11-29", texts("2026-11-29"), b.entry.chain, sha)).why, "before_last");
});

test("commit, then reveal: an open sheet's text stays private until its due day + revealAfter", () => {
  assert.equal(revealable("2026-11-30", "w", "2026-11-30"), true, "the weights at once");
  assert.equal(revealable("2026-11-30", "v1", "2026-11-30"), true, "V1's root at once");
  assert.equal(revealable("2026-11-30", "g7", "2026-12-09"), false);
  assert.equal(revealable("2026-11-30", "g7", "2026-12-10"), true, `7 + ${V2.revealAfter} days`);
  assert.equal(revealable("2026-11-30", "a30", "2026-12-31"), false);
  let ledger = {};
  ({ ledger } = appendDay(ledger, sealDay("2026-11-30", texts("2026-11-30"), GENESIS, sha)));
  const pub = publicLedger(ledger, "2026-12-01");
  assert.deepEqual(Object.keys(pub.days[0].revealed).sort(), ["i", "k", "m", "r", "v1", "w"], "the input gate's decision, the key, the Merkle root, the release, V1's root and the weights commitment at once");
  assert.equal(revealable("2026-11-30", "t3", "2026-12-05"), false, "a trap is revealed like its growth twin");
  assert.equal(revealable("2026-11-30", "t3", "2026-12-06"), true);
  assert.ok(!JSON.stringify(pub).includes("g7|line|0"), "no open sheet's line in the public file");
});

test("anyone's check: intact passes; a changed past text, root or link is found", () => {
  let ledger = {};
  const a = sealDay("2026-11-30", texts("2026-11-30"), GENESIS, sha);
  ({ ledger } = appendDay(ledger, a));
  ({ ledger } = appendDay(ledger, sealDay("2026-12-01", texts("2026-12-01"), a.entry.chain, sha)));
  const pub = publicLedger(ledger, "2027-02-01");
  const ok = verifyLedger(pub, sha);
  assert.equal(ok.ok, true);
  assert.equal(ok.checked, 2);
  assert.equal(ok.revealed, 2 * BOOKS.length);
  const tampered = JSON.parse(JSON.stringify(pub));
  tampered.days[0].revealed.g7 += "\ng|7|v2|21|lk_added";
  assert.deepEqual(verifyLedger(tampered, sha).broken, [{ d: "2026-11-30", why: "text:g7" }]);
  const rewritten = JSON.parse(JSON.stringify(pub));
  rewritten.days[0].books.g7.sha = sha("another sheet");
  const r = verifyLedger(rewritten, sha);
  assert.ok(r.broken.some((x) => x.why === "root"));
  const relinked = JSON.parse(JSON.stringify(pub));
  relinked.days[0].chain = sha("x");
  assert.ok(verifyLedger(relinked, sha).broken.some((x) => x.d === "2026-12-01" && x.why === "prev"), "a changed day breaks the next link");
});

test("V2's own signing key: made once, never V1's, and its signature checks with the public half alone", async () => {
  const { v2Signer } = await import("../scripts/radar-v2/run.mjs");
  const { createPublicKey, verify } = await import("node:crypto");
  const { signMessage } = await import("../radar-v2/lib/ledger.js");
  const s = v2Signer(null, "2026-11-30");
  assert.match(s.kid, /^[0-9a-f]{16}$/);
  assert.equal(s.doc.since, "2026-11-30");
  const again = v2Signer(s.doc, "2026-12-01");
  assert.equal(again.kid, s.kid, "kept, never remade");
  assert.equal(again.doc.since, "2026-11-30");
  const { RADAR_KEY } = await import("../src/lib/growth/radarKey.js");
  assert.notEqual(s.pub, RADAR_KEY?.pub, "never V1's key");
  const msg = signMessage("2026-11-30", "c".repeat(64));
  const b64 = s.sign(msg);
  const pub = createPublicKey({ key: Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), Buffer.from(s.pub, "base64")]), format: "der", type: "spki" });
  assert.equal(verify(null, Buffer.from(msg), pub, Buffer.from(b64, "base64")), true);
  assert.equal(verify(null, Buffer.from(msg.replace("2026-11-30", "2026-12-01")), pub, Buffer.from(b64, "base64")), false);
  assert.throws(() => v2Signer({ ...s.doc, kid: "0000000000000000" }, "2026-12-01"), /does not match/);
});
