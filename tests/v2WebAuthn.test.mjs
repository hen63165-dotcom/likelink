// 🔑 Passkeys: a simulated authenticator with real keys (ES256 as on iPhone / Android, RS256 as on
// Windows Hello, Ed25519) registers and signs in; every forgery the server must refuse is tried.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign as nodeSign } from "node:crypto";
import { RP, b64u, cbor, coseToJwk, derToRaw, loginOptions, registrationOptions, verifyAssertion, verifyRegistration } from "../radar-v2/edge/webauthn.js";

const sha = (b) => createHash("sha256").update(b).digest();
// A minimal CBOR writer for the test authenticator.
function enc(v) {
  const head = (major, n) => (n < 24 ? Buffer.from([(major << 5) | n]) : n < 256 ? Buffer.from([(major << 5) | 24, n]) : Buffer.from([(major << 5) | 25, n >> 8, n & 255]));
  if (typeof v === "number") return v >= 0 ? head(0, v) : head(1, -1 - v);
  if (typeof v === "string") { const b = Buffer.from(v); return Buffer.concat([head(3, b.length), b]); }
  if (Buffer.isBuffer(v) || v instanceof Uint8Array) return Buffer.concat([head(2, v.length), Buffer.from(v)]);
  if (v instanceof Map) return Buffer.concat([head(5, v.size), ...[...v].flatMap(([k, x]) => [enc(k), enc(x)])]);
  throw new Error("enc");
}

function authenticator(kind = "es256", { uv = true, up = true, rpId = RP.id } = {}) {
  let keys; let cose; let alg;
  if (kind === "es256") {
    keys = generateKeyPairSync("ec", { namedCurve: "P-256" });
    const j = keys.publicKey.export({ format: "jwk" });
    alg = -7; cose = new Map([[1, 2], [3, -7], [-1, 1], [-2, Buffer.from(j.x, "base64url")], [-3, Buffer.from(j.y, "base64url")]]);
  } else if (kind === "ed25519") {
    keys = generateKeyPairSync("ed25519");
    const j = keys.publicKey.export({ format: "jwk" });
    alg = -8; cose = new Map([[1, 1], [3, -8], [-1, 6], [-2, Buffer.from(j.x, "base64url")]]);
  } else {
    keys = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const j = keys.publicKey.export({ format: "jwk" });
    alg = -257; cose = new Map([[1, 3], [3, -257], [-1, Buffer.from(j.n, "base64url")], [-2, Buffer.from(j.e, "base64url")]]);
  }
  const credId = Buffer.from(`cred-${kind}-${Math.random()}`);
  let count = 0;
  const flags = (at) => (up ? 0x01 : 0) | (uv ? 0x04 : 0) | (at ? 0x40 : 0);
  const counter = () => { const b = Buffer.alloc(4); b.writeUInt32BE(count); return b; };
  const cd = (type, challenge, origin = RP.origins[0]) => Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false }));
  return {
    alg,
    create(challenge, origin) {
      const ad = Buffer.concat([sha(rpId), Buffer.from([flags(true)]), counter(), Buffer.alloc(16), Buffer.from([credId.length >> 8, credId.length & 255]), credId, enc(cose)]);
      return { clientDataJSON: b64u(cd("webauthn.create", challenge, origin)), attestationObject: b64u(enc(new Map([["fmt", "none"], ["attStmt", new Map()], ["authData", ad]]))) };
    },
    get(challenge, { origin, bumpCount = true } = {}) {
      if (bumpCount) count++;
      const ad = Buffer.concat([sha(rpId), Buffer.from([flags(false)]), counter()]);
      const c = cd("webauthn.get", challenge, origin);
      const sig = nodeSign(kind === "ed25519" ? null : "sha256", Buffer.concat([ad, sha(c)]), keys.privateKey);
      return { credentialId: b64u(credId), clientDataJSON: b64u(c), authenticatorData: b64u(ad), signature: b64u(sig) };
    },
  };
}

for (const kind of ["es256", "rs256", "ed25519"]) {
  test(`a ${kind} passkey registers and signs in; its counter only moves forward`, async () => {
    const a = authenticator(kind);
    const reg = await verifyRegistration(a.create("reg-challenge-1"), { challenge: "reg-challenge-1" });
    assert.equal(reg.alg, a.alg);
    const stored = { alg: reg.alg, jwk: reg.jwk, signCount: reg.signCount };
    const first = await verifyAssertion(a.get("login-1"), stored, { challenge: "login-1" });
    assert.equal(first.signCount, 1);
    stored.signCount = first.signCount;
    assert.equal((await verifyAssertion(a.get("login-2"), stored, { challenge: "login-2" })).signCount, 2);
    await assert.rejects(verifyAssertion(a.get("login-3", { bumpCount: false }), { ...stored, signCount: 2 }, { challenge: "login-3" }), /counter/, "a counter that does not move forward is a cloned authenticator");
  });
}

test("every forgery is refused with a short code", async () => {
  const a = authenticator("es256");
  await assert.rejects(verifyRegistration(a.create("c1"), { challenge: "other" }), /challenge/);
  await assert.rejects(verifyRegistration(a.create("c1", "https://evil.example"), { challenge: "c1" }), /origin/);
  await assert.rejects(verifyRegistration(authenticator("es256", { uv: false }).create("c1"), { challenge: "c1" }), /user_verified/, "Face ID / fingerprint / device lock is required");
  await assert.rejects(verifyRegistration(authenticator("es256", { up: false }).create("c1"), { challenge: "c1" }), /user_present/);
  await assert.rejects(verifyRegistration(authenticator("es256", { rpId: "evil.example" }).create("c1"), { challenge: "c1" }), /rp_id/);
  const reg = await verifyRegistration(a.create("c2"), { challenge: "c2" });
  const stored = { alg: reg.alg, jwk: reg.jwk, signCount: 0 };
  const good = a.get("c3");
  await assert.rejects(verifyAssertion({ ...good, signature: b64u(Buffer.alloc(72, 1)) }, stored, { challenge: "c3" }), /signature|der_/);
  await assert.rejects(verifyAssertion(good, { ...stored, jwk: (await verifyRegistration(authenticator("es256").create("c4"), { challenge: "c4" })).jwk }, { challenge: "c3" }), /signature/, "another key's signature");
  await assert.rejects(verifyAssertion(a.get("c5", { origin: "https://likelink2.vercel.app.evil.example" }), stored, { challenge: "c5" }), /origin/);
  await assert.rejects(verifyAssertion(authenticator("es256", { uv: false }).get("c6"), stored, { challenge: "c6" }), /user_verified/);
  await assert.rejects(verifyAssertion({ ...good, clientDataJSON: "@@@" }, stored, { challenge: "c3" }), /bad_b64/);
  assert.throws(() => cbor(Uint8Array.from([0x9b, 0, 0, 0, 0, 0, 0, 0, 1])), /cbor_length/);
  assert.throws(() => coseToJwk(new Map([[1, 2], [3, -35]])), /cose_alg/, "only the three allowed algorithms");
  assert.throws(() => derToRaw(Uint8Array.from([0x31, 0])), /der_shape/);
});

test("the options ask for a discoverable passkey, verified by the device, on this site only", () => {
  const r = registrationOptions({ challenge: "c", userId: "dXNlcg", userName: "LikeLink" });
  assert.equal(r.rp.id, "likelink2.vercel.app");
  assert.equal(r.authenticatorSelection.userVerification, "required");
  assert.equal(r.authenticatorSelection.residentKey, "required");
  assert.equal(r.attestation, "none");
  assert.deepEqual(r.pubKeyCredParams.map((p) => p.alg), [-7, -8, -257]);
  assert.equal(loginOptions({ challenge: "c" }).userVerification, "required");
});
