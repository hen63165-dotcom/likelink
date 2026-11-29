// 🔑 The browser side of Radar V2's passkeys (the V2 function checks them on the server).
// The page never sees a password, an e-mail or a key: the browser's own Face ID / Touch ID / Windows
// Hello prompt makes or uses the passkey, and only its public answers go to the server. The session
// is an HttpOnly cookie the page cannot read. Every call is same-origin through /api/v2.
const toBytes = (s) => Uint8Array.from(atob(String(s).replace(/-/g, "+").replace(/_/g, "/") + "===".slice((String(s).length + 3) % 4)), (c) => c.charCodeAt(0));
const toB64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export const passkeysSupported = () => typeof window !== "undefined" && Boolean(window.PublicKeyCredential && navigator.credentials);

export async function conditionalAvailable() {
  try { return passkeysSupported() && (await window.PublicKeyCredential.isConditionalMediationAvailable?.()) === true; } catch { return false; }
}

export async function api(path, { method = "GET", body, token } = {}) {
  const headers = { accept: "application/json" };
  if (body !== undefined) headers["content-type"] = "application/json";
  if (token) headers.authorization = `Bearer ${token}`;
  let res;
  try {
    res = await fetch(`/api/v2${path}`, { method, headers, credentials: "same-origin", cache: "no-store", body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    return { status: 0, data: null };
  }
  let data = null;
  try { data = await res.json(); } catch { data = null; }
  return { status: res.status, data };
}

/** Makes a passkey from the server's options; returns the JSON the server verifies. */
export async function createPasskey(publicKey) {
  const cred = await navigator.credentials.create({
    publicKey: {
      ...publicKey,
      challenge: toBytes(publicKey.challenge),
      user: { ...publicKey.user, id: toBytes(publicKey.user.id) },
      excludeCredentials: (publicKey.excludeCredentials || []).map((c) => ({ ...c, id: toBytes(c.id) })),
    },
  });
  return { id: cred.id, clientDataJSON: toB64u(cred.response.clientDataJSON), attestationObject: toB64u(cred.response.attestationObject) };
}

/** Uses a passkey; `conditional` lets the browser offer it from a field's autofill. */
export async function usePasskey(publicKey, { conditional = false, signal } = {}) {
  const cred = await navigator.credentials.get({
    mediation: conditional ? "conditional" : "optional",
    signal,
    publicKey: { ...publicKey, challenge: toBytes(publicKey.challenge), allowCredentials: (publicKey.allowCredentials || []).map((c) => ({ ...c, id: toBytes(c.id) })) },
  });
  return { id: cred.id, clientDataJSON: toB64u(cred.response.clientDataJSON), authenticatorData: toB64u(cred.response.authenticatorData), signature: toB64u(cred.response.signature) };
}
