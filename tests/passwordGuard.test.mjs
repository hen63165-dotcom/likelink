// A new password is checked against known breaches in the visitor's own browser (6.12): only the first 5 hex characters
// of its SHA-1 leave the device (k-anonymity), the match is made locally, a breached password is refused, and a list
// that cannot be read never blocks. Pure; no network.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { MIN_NEW_PASSWORD, PWNED_RANGE, breachCount, checkNewPassword, weakPasswordHe } from "../src/lib/passwordGuard.js";

const sha1 = (s) => createHash("sha1").update(s).digest("hex").toUpperCase();
function rangeApi(breached = {}) {
  const sent = [];
  const fetchImpl = async (url, init = {}) => {
    sent.push({ url: String(url), headers: init.headers || {} });
    const prefix = String(url).slice(PWNED_RANGE.length);
    const lines = Object.entries(breached).filter(([pw]) => sha1(pw).startsWith(prefix)).map(([pw, n]) => `${sha1(pw).slice(5)}:${n}`);
    lines.push("0000000000000000000000000000000000A:0"); // padding rows the API adds
    return { ok: true, text: async () => lines.join("\r\n") };
  };
  return { fetchImpl, sent };
}

test("only five characters of the fingerprint leave the device, with padding asked", async () => {
  const { fetchImpl, sent } = rangeApi({});
  await breachCount("a-long-private-sentence", { fetchImpl });
  assert.equal(sent.length, 1);
  const prefix = sent[0].url.slice(PWNED_RANGE.length);
  assert.equal(prefix, sha1("a-long-private-sentence").slice(0, 5));
  assert.ok(!sent[0].url.includes("a-long-private-sentence"), "the password itself is never sent");
  assert.equal(sent[0].headers["Add-Padding"], "true");
});

test("a breached password is refused with its count; an unseen one passes", async () => {
  const { fetchImpl } = rangeApi({ "password1234": 2_400_000 });
  const bad = await checkNewPassword("password1234", { fetchImpl });
  assert.equal(bad.ok, false);
  assert.match(bad.message, /דלפו/);
  const good = await checkNewPassword("שלוש מילים שלי בלבד", { fetchImpl });
  assert.equal(good.ok, true);
  assert.equal(good.checked, true);
});

test("a list that cannot be read never blocks, and the length rule always holds", async () => {
  const down = async () => { throw new Error("offline"); };
  assert.equal(await breachCount("whatever-it-is", { fetchImpl: down }), null);
  const r = await checkNewPassword("a-long-private-sentence", { fetchImpl: down });
  assert.equal(r.ok, true);
  assert.equal(r.checked, false);
  assert.equal(MIN_NEW_PASSWORD, 10);
  assert.ok(weakPasswordHe("short"));
  assert.ok(weakPasswordHe("aaaaaaaaaaaa"), "one repeated character is refused");
  assert.equal(weakPasswordHe("a-long-private-sentence"), "");
});

test("sign-up and the password reset both check a new password; signing in is never refused by it", () => {
  const gate = readFileSync(new URL("../src/components/sell/AuthGate.jsx", import.meta.url), "utf8");
  assert.match(gate, /if \(mode === "signup"\) \{\s*const pw = await checkNewPassword\(password\.trim\(\)\);/);
  const reset = readFileSync(new URL("../src/components/auth/PasswordRecovery.jsx", import.meta.url), "utf8");
  assert.match(reset, /const pw = await checkNewPassword\(password\);/);
  const vercel = readFileSync(new URL("../vercel.json", import.meta.url), "utf8");
  assert.match(vercel, /https:\/\/api\.pwnedpasswords\.com/, "the page policy names the range API");
});
