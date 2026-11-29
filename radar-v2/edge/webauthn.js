// 🔑 Passkeys (WebAuthn) for radar-v2 — the owner's command room and every user's account, with no
// password, no e-mail and no outside service (the owner, 29.11: "Zero-Dependency"; Supabase's built-in
// e-mail sends only to the project team's own addresses, so a code by e-mail cannot reach a user).
// Verified here with Web Crypto only: the browser's clientData (type, the one-time challenge, the
// site's own origin), the authenticator data (the site's RP ID hash, user present AND user verified =
// Face ID / Touch ID / Windows Hello / the phone's lock), and the signature with the key saved at
// registration (ES256, RS256, Ed25519). Attestation is "none": the key is trusted from the moment it
// is registered under a session the server already trusts (the owner's verified login, or a new
// anonymous account). A sign counter that goes backwards is refused (a cloned authenticator). Pure.
export const RP = Object.freeze({ id: "likelink2.vercel.app", name: "LikeLink", origins: Object.freeze(["https://likelink2.vercel.app"]) });
export const ALGS = Object.freeze([-7, -8, -257]); // ES256, Ed25519, RS256

const enc = new TextEncoder();
const dec = new TextDecoder();
export const b64u = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export function fromB64u(s) {
  const t = String(s || "").replace(/-/g, "+").replace(/_/g, "/");
  if (!/^[A-Za-z0-9+/]*$/.test(t)) throw new Error("bad_b64");
  return Uint8Array.from(atob(t + "===".slice((t.length + 3) % 4)), (c) => c.charCodeAt(0));
}
const sha256 = async (bytes) => new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
const eq = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

/** A minimal CBOR reader (RFC 8949): the types an authenticator sends. Returns { value, end }. */
export function cbor(bytes, at = 0, depth = 0) {
  if (depth > 8) throw new Error("cbor_depth");
  const b = bytes[at];
  if (b === undefined) throw new Error("cbor_eof");
  const major = b >> 5;
  const info = b & 31;
  let p = at + 1;
  let n = info;
  if (info === 24) { n = bytes[p]; p += 1; } else if (info === 25) { n = (bytes[p] << 8) | bytes[p + 1]; p += 2; } else if (info === 26) { n = ((bytes[p] << 24) >>> 0) + (bytes[p + 1] << 16) + (bytes[p + 2] << 8) + bytes[p + 3]; p += 4; } else if (info > 26) throw new Error("cbor_length");
  if (p > bytes.length) throw new Error("cbor_eof");
  switch (major) {
    case 0: return { value: n, end: p };
    case 1: return { value: -1 - n, end: p };
    case 2: if (p + n > bytes.length) throw new Error("cbor_eof"); return { value: bytes.slice(p, p + n), end: p + n };
    case 3: if (p + n > bytes.length) throw new Error("cbor_eof"); return { value: dec.decode(bytes.slice(p, p + n)), end: p + n };
    case 4: { if (n > 64) throw new Error("cbor_size"); const out = []; for (let i = 0; i < n; i++) { const r = cbor(bytes, p, depth + 1); out.push(r.value); p = r.end; } return { value: out, end: p }; }
    case 5: { if (n > 64) throw new Error("cbor_size"); const out = new Map(); for (let i = 0; i < n; i++) { const k = cbor(bytes, p, depth + 1); const v = cbor(bytes, k.end, depth + 1); out.set(k.value, v.value); p = v.end; } return { value: out, end: p }; }
    case 7: if (info === 20) return { value: false, end: p }; if (info === 21) return { value: true, end: p }; if (info === 22) return { value: null, end: p }; throw new Error("cbor_simple");
    default: throw new Error("cbor_type");
  }
}

/** The authenticator data: RP ID hash, flags, counter and (at registration) the new credential. */
export function authData(bytes) {
  if (bytes.length < 37) throw new Error("auth_data_short");
  const flags = bytes[32];
  const out = { rpIdHash: bytes.slice(0, 32), up: Boolean(flags & 0x01), uv: Boolean(flags & 0x04), be: Boolean(flags & 0x08), bs: Boolean(flags & 0x10), at: Boolean(flags & 0x40), signCount: ((bytes[33] << 24) >>> 0) + (bytes[34] << 16) + (bytes[35] << 8) + bytes[36] };
  if (out.at) {
    const len = (bytes[53] << 8) | bytes[54];
    out.credentialId = bytes.slice(55, 55 + len);
    const key = cbor(bytes, 55 + len);
    out.cose = key.value;
  }
  return out;
}

/** A COSE public key → a JWK and its algorithm. Anything else is refused. */
export function coseToJwk(cose) {
  if (!(cose instanceof Map)) throw new Error("cose_shape");
  const kty = cose.get(1); const alg = cose.get(3);
  if (kty === 2 && alg === -7 && cose.get(-1) === 1) return { alg, jwk: { kty: "EC", crv: "P-256", x: b64u(cose.get(-2)), y: b64u(cose.get(-3)), ext: true } };
  if (kty === 1 && alg === -8 && cose.get(-1) === 6) return { alg, jwk: { kty: "OKP", crv: "Ed25519", x: b64u(cose.get(-2)), ext: true } };
  if (kty === 3 && alg === -257) return { alg, jwk: { kty: "RSA", n: b64u(cose.get(-1)), e: b64u(cose.get(-2)), ext: true } };
  throw new Error("cose_alg");
}

// An ECDSA signature from an authenticator is ASN.1 DER; Web Crypto verifies the raw r||s form.
export function derToRaw(der) {
  if (der[0] !== 0x30) throw new Error("der_shape");
  let p = 2;
  const part = () => { if (der[p] !== 0x02) throw new Error("der_shape"); const len = der[p + 1]; let v = der.slice(p + 2, p + 2 + len); p += 2 + len; while (v.length > 32 && v[0] === 0) v = v.slice(1); if (v.length > 32) throw new Error("der_int"); const o = new Uint8Array(32); o.set(v, 32 - v.length); return o; };
  const r = part(); const s = part();
  const out = new Uint8Array(64); out.set(r, 0); out.set(s, 32);
  return out;
}

async function verifySig(alg, jwk, signature, data) {
  if (alg === -7) {
    const k = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    return crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, k, derToRaw(signature), data);
  }
  if (alg === -8) {
    const k = await crypto.subtle.importKey("jwk", jwk, { name: "Ed25519" }, false, ["verify"]);
    return crypto.subtle.verify({ name: "Ed25519" }, k, signature, data);
  }
  if (alg === -257) {
    const k = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    return crypto.subtle.verify({ name: "RSASSA-PKCS1-v1_5" }, k, signature, data);
  }
  return false;
}

function client(json, type, challenge, origins) {
  let c;
  try { c = JSON.parse(dec.decode(json)); } catch { throw new Error("client_data"); }
  if (c.type !== type) throw new Error("client_type");
  if (c.challenge !== challenge) throw new Error("challenge");
  if (!origins.includes(c.origin)) throw new Error("origin");
  if (c.crossOrigin === true) throw new Error("cross_origin");
  return c;
}

/** The options the browser needs to create a passkey (the challenge is the server's, one use only). */
export function registrationOptions({ challenge, userId, userName, rp = RP, exclude = [] }) {
  return {
    challenge, rp: { id: rp.id, name: rp.name }, user: { id: userId, name: userName, displayName: userName },
    pubKeyCredParams: ALGS.map((alg) => ({ type: "public-key", alg })),
    authenticatorSelection: { residentKey: "required", requireResidentKey: true, userVerification: "required" },
    attestation: "none", timeout: 120_000, excludeCredentials: exclude.map((id) => ({ type: "public-key", id })),
  };
}
export const loginOptions = ({ challenge, rp = RP, allow = [] }) => ({ challenge, rpId: rp.id, userVerification: "required", timeout: 120_000, allowCredentials: allow.map((id) => ({ type: "public-key", id })) });

/** Checks a new passkey. Returns { credentialId, alg, jwk, signCount, synced } or throws a short code. */
export async function verifyRegistration({ clientDataJSON, attestationObject }, { challenge, rp = RP }) {
  const cd = fromB64u(clientDataJSON);
  client(cd, "webauthn.create", challenge, rp.origins);
  const att = cbor(fromB64u(attestationObject)).value;
  if (!(att instanceof Map) || !(att.get("authData") instanceof Uint8Array)) throw new Error("attestation_shape");
  const a = authData(att.get("authData"));
  if (!eq(a.rpIdHash, await sha256(enc.encode(rp.id)))) throw new Error("rp_id");
  if (!a.up) throw new Error("user_present");
  if (!a.uv) throw new Error("user_verified");
  if (!a.at || !a.credentialId?.length) throw new Error("no_credential");
  const { alg, jwk } = coseToJwk(a.cose);
  return { credentialId: b64u(a.credentialId), alg, jwk, signCount: a.signCount, synced: a.bs };
}

/** Checks a login with a saved passkey. Returns { signCount } or throws a short code. */
export async function verifyAssertion({ clientDataJSON, authenticatorData, signature }, stored, { challenge, rp = RP }) {
  const cd = fromB64u(clientDataJSON);
  client(cd, "webauthn.get", challenge, rp.origins);
  const ad = fromB64u(authenticatorData);
  const a = authData(ad);
  if (!eq(a.rpIdHash, await sha256(enc.encode(rp.id)))) throw new Error("rp_id");
  if (!a.up) throw new Error("user_present");
  if (!a.uv) throw new Error("user_verified");
  const signed = new Uint8Array(ad.length + 32);
  signed.set(ad, 0); signed.set(await sha256(cd), ad.length);
  if (!(await verifySig(stored.alg, stored.jwk, fromB64u(signature), signed))) throw new Error("signature");
  if (a.signCount !== 0 && Number(stored.signCount) !== 0 && a.signCount <= Number(stored.signCount)) throw new Error("counter");
  return { signCount: a.signCount };
}
