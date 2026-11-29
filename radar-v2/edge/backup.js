// 🗄️ Radar V2's hourly snapshot backup (the owner, 29.11: "גיבוי שעתי נפרד ומוצפן… של ספר החתימות,
// הגדרות הכספת ונתוני המנויים, עם שמירת היסטוריית גיבויים נקייה ואפשרות שחזור מתוך חדר הבקרה").
//
// Every hour the sentinel asks the function for one snapshot of:
//   - the sealed book: v2_ledger, v2_ledger_reveals, v2_entities, v2_predictions, v2_outcomes;
//   - the vault: v2_config (its secrets are already sealed there) and v2_brain_vault;
//   - the subscribers: v2_accounts, their passkeys (never the owner's own), v2_subscriptions,
//     v2_refund_requests.
// The function compresses it, encrypts it (AES-256-GCM; the key is derived with HKDF from a secret of at
// least 32 characters that is never stored in the database: V2_BACKUP_KEY when set, else the function's
// own service key) and signs it (Ed25519; a random key made on the first backup, its private half sealed in
// v2_config, its public half printed in every file and in the record). The sentinel keeps the file outside
// the database, on the repository's `radar-v2-backups` release, 48 hourly and one a day for 30 days.
//
// A restore only adds back rows that are missing. It never overwrites a row, never deletes one, never brings
// back an account its owner deleted (v2_deleted_accounts keeps only the SHA-256 of the id) and never brings
// back the owner's passkey (a key she replaced stays replaced). Everything else in this file is pure.
import { config, cron, db, enc, env, fail, hex, out, patch, post, setConfig, sealText, openText, sha256hex, bodyJson } from "./io.js";

export const BACKUP = Object.freeze({
  kind: "likelink-radar-v2-backup",
  release: "radar-v2-backups",
  repo: "hen63165-dotcom/likelink",
  hourly: 48,
  daily: 30,
  maxRows: 200_000,
  maxFile: 40 * 1024 * 1024,
  tombstoneDays: 45,
  salt: "likelink-radar-v2|backup|2026-11-29",
  // In restore order: every parent before its children.
  tables: Object.freeze([
    { key: "days", t: "v2_ledger", pk: ["d"], order: "d", group: "book" },
    { key: "reveals", t: "v2_ledger_reveals", pk: ["d", "book"], order: "d,book", group: "book" },
    { key: "entities", t: "v2_entities", pk: ["canonical_id"], order: "canonical_id", group: "book" },
    { key: "predictions", t: "v2_predictions", pk: ["id"], order: "id", group: "book" },
    { key: "outcomes", t: "v2_outcomes", pk: ["prediction_id"], order: "prediction_id", group: "book" },
    { key: "vault", t: "v2_brain_vault", pk: ["version"], order: "created_at", group: "vault" },
    { key: "config", t: "v2_config", pk: ["name"], order: "name", group: "vault" },
    { key: "accounts", t: "v2_accounts", pk: ["id"], order: "id", group: "subs" },
    { key: "keys", t: "v2_passkeys", pk: ["credential_id"], order: "credential_id", group: "subs", filter: "owner=is.false" },
    { key: "subs", t: "v2_subscriptions", pk: ["id"], order: "id", group: "subs" },
    { key: "refunds", t: "v2_refund_requests", pk: ["id"], order: "id", group: "subs" },
    { key: "gold", t: "v2_gold_claims", pk: ["prediction_id"], order: "prediction_id", group: "subs" },
    { key: "credit", t: "v2_credit_flags", pk: ["id"], order: "id", group: "subs" },
  ]),
});

export const ID_RE = /^v2b-\d{8}T\d{4}Z-[a-z0-9]{4}$/;
export const NAME_RE = /^v2b-\d{8}T\d{4}Z-[a-z0-9]{4}\.json$/;

const bad = (code) => Object.assign(new Error(code), { code });

/** URL-safe base64 without padding, in chunks (a large array never overflows the call stack). */
export function b64u(u8) {
  let s = "";
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function fromB64u(t) {
  const v = String(t || "");
  if (!/^[A-Za-z0-9_-]*$/.test(v)) throw bad("backup_unreadable");
  const s = atob(v.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((v.length + 3) % 4));
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u;
}

async function pipe(bytes, stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}
export const gzip = (bytes) => pipe(bytes, new CompressionStream("gzip"));
export const gunzip = (bytes) => pipe(bytes, new DecompressionStream("gzip"));

/** The snapshot's id: the hour it was made (UTC) and 4 random letters. */
export function backupId(now = new Date(), rnd = crypto.getRandomValues(new Uint8Array(4))) {
  const d = new Date(now);
  const p = (n, w = 2) => String(n).padStart(w, "0");
  const abc = "abcdefghijkmnpqrstuvwxyz23456789"; // 32 letters: a byte's low five bits are uniform (no bias)
  const tail = [...rnd].slice(0, 4).map((b) => abc[b & 31]).join("");
  return `v2b-${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}T${p(d.getUTCHours())}${p(d.getUTCMinutes())}Z-${tail}`;
}

/** Rows per part, with the part names a reader sees (never a table or column name). */
export function countsOf(tables = {}) {
  return Object.fromEntries(BACKUP.tables.map((x) => [x.key, Array.isArray(tables[x.key]) ? tables[x.key].length : 0]));
}
const countsText = (counts = {}) => Object.keys(counts).sort().map((k) => `${k}=${Number(counts[k]) || 0}`).join(",");
/** What the encryption binds to (the additional data) and what the signature covers. */
export const headText = (h) => `likelink-radar-v2|backup|v${h.v}|${h.id}|${h.at}|${h.kid}|${h.pub}|${countsText(h.counts)}`;
export const sigText = (h, ctSha) => `${headText(h)}|${ctSha}`;

/** The key that encrypts the snapshots: HKDF from a secret of at least 32 characters, never stored in the
 *  database (so a wiped or damaged database never takes the key with it). `kid` names the key in every
 *  file; a file made under another key says so instead of failing in silence. */
export async function boxKey(secret) {
  const s = String(secret || "");
  if (s.length < 32) return null;
  const base = await crypto.subtle.importKey("raw", enc.encode(s), "HKDF", false, ["deriveKey", "deriveBits"]);
  const p = (info) => ({ name: "HKDF", hash: "SHA-256", salt: enc.encode(BACKUP.salt), info: enc.encode(info) });
  const aes = await crypto.subtle.deriveKey(p("box"), base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  return { aes, kid: hex(await crypto.subtle.deriveBits(p("kid"), base, 64)) };
}

/** A new signing key: { pub (raw, base64url), priv (CryptoKey), jwk (to seal) }. */
export async function newSignKey() {
  const k = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  return { pub: b64u(new Uint8Array(await crypto.subtle.exportKey("raw", k.publicKey))), priv: k.privateKey, jwk: await crypto.subtle.exportKey("jwk", k.privateKey) };
}

/** One snapshot file (text): the head in the clear (counts only, never a row), the rows compressed and
 *  encrypted, the ciphertext's SHA-256, and the signature over the head and that hash. */
export async function encodeBackup(tables, { id, at, box, sign }) {
  const counts = countsOf(tables);
  const head = { kind: BACKUP.kind, v: 1, id, at, kid: box.kid, pub: sign.pub, counts };
  const plain = await gzip(enc.encode(JSON.stringify({ kind: BACKUP.kind, v: 1, id, at, tables })));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(headText(head)) }, box.aes, plain));
  const ctSha = hex(await crypto.subtle.digest("SHA-256", ct));
  const sig = b64u(new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, sign.priv, enc.encode(sigText(head, ctSha)))));
  const file = JSON.stringify({ ...head, iv: b64u(iv), ct: b64u(ct), ctSha, sig });
  return { file, sha256: await sha256hex(file), size: enc.encode(file).length, counts };
}

/** Opens a snapshot file. `pub`: the signing key the record names (the file's own key only when no record
 *  survives). Every failure is a fixed code: unreadable, damaged, signature, other_key. */
export async function decodeBackup(file, { box, pub = null }) {
  let f;
  try { f = JSON.parse(String(file || "")); } catch { throw bad("backup_unreadable"); }
  if (!f || f.kind !== BACKUP.kind || f.v !== 1 || !ID_RE.test(String(f.id)) || typeof f.at !== "string" || typeof f.ct !== "string" || typeof f.iv !== "string" || typeof f.sig !== "string" || typeof f.pub !== "string" || typeof f.kid !== "string") throw bad("backup_unreadable");
  const head = { kind: f.kind, v: f.v, id: f.id, at: f.at, kid: f.kid, pub: f.pub, counts: f.counts && typeof f.counts === "object" ? f.counts : {} };
  if (pub && pub !== f.pub) throw bad("backup_signature");
  const ct = fromB64u(f.ct);
  if (hex(await crypto.subtle.digest("SHA-256", ct)) !== f.ctSha) throw bad("backup_damaged");
  let okSig = false;
  try {
    const key = await crypto.subtle.importKey("raw", fromB64u(f.pub), { name: "Ed25519" }, false, ["verify"]);
    okSig = await crypto.subtle.verify({ name: "Ed25519" }, key, fromB64u(f.sig), enc.encode(sigText(head, f.ctSha)));
  } catch { okSig = false; }
  if (!okSig) throw bad("backup_signature");
  if (!box || f.kid !== box.kid) throw bad("backup_other_key");
  let snap;
  try {
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64u(f.iv), additionalData: enc.encode(headText(head)) }, box.aes, ct);
    snap = JSON.parse(new TextDecoder().decode(await gunzip(new Uint8Array(plain))));
  } catch { throw bad("backup_damaged"); }
  if (!snap || snap.id !== f.id || snap.at !== f.at || typeof snap.tables !== "object") throw bad("backup_damaged");
  return { id: f.id, at: f.at, kid: f.kid, pub: f.pub, counts: head.counts, tables: snap.tables };
}

/** The clean history: the newest `hourly` files and the newest file of each of the last `daily` days (UTC);
 *  everything else goes. `list`: [{ name, at }]. Files whose names are not snapshots are never touched. */
export function prunePlan(list = [], { now = Date.now(), hourly = BACKUP.hourly, daily = BACKUP.daily } = {}) {
  const files = list.filter((x) => NAME_RE.test(String(x?.name || "")) && !Number.isNaN(Date.parse(x.at))).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const keep = new Set(files.slice(0, hourly).map((x) => x.name));
  const days = new Set();
  const since = now - daily * 86_400_000;
  for (const x of files) {
    const t = Date.parse(x.at);
    const day = new Date(t).toISOString().slice(0, 10);
    if (t >= since && !days.has(day)) { days.add(day); keep.add(x.name); }
  }
  return { keep: files.filter((x) => keep.has(x.name)).map((x) => x.name), drop: files.filter((x) => !keep.has(x.name)).map((x) => x.name) };
}

const pkOf = (row, pk) => pk.map((c) => String(row?.[c])).join("|");

/** What a restore would add back: per part, the rows whose key is missing now — never an account its owner
 *  deleted or anything of it, never the owner's own passkey. `current`: { [part]: Set of keys }; `gone`: Set
 *  of the account ids whose deletion is recorded. Pure. */
export function restorePlan(tables = {}, current = {}, gone = new Set()) {
  const add = {};
  const summary = {};
  for (const x of BACKUP.tables) {
    const rows = Array.isArray(tables[x.key]) ? tables[x.key] : [];
    const have = current[x.key] instanceof Set ? current[x.key] : new Set();
    const s = { inBackup: rows.length, present: 0, add: 0, skipped: 0 };
    const list = [];
    for (const r of rows) {
      if (!r || typeof r !== "object") { s.skipped++; continue; }
      const ofGone = (x.key === "accounts" && gone.has(String(r.id))) || (["keys", "subs", "refunds", "gold", "credit"].includes(x.key) && r.account_id != null && gone.has(String(r.account_id)));
      if (ofGone || (x.key === "keys" && r.owner === true)) { s.skipped++; continue; }
      if (have.has(pkOf(r, x.pk))) { s.present++; continue; }
      list.push(r);
      s.add++;
    }
    add[x.key] = list;
    summary[x.key] = s;
  }
  return { add, summary };
}

/* ------------------------------------------------------------- the function's I/O */

async function readAll(x, select = "*") {
  const rows = [];
  for (let off = 0; off < BACKUP.maxRows; off += 1000) {
    const page = (await db(`${x.t}?select=${select}&order=${x.order}${x.filter ? `&${x.filter}` : ""}&limit=1000&offset=${off}`)) || [];
    rows.push(...page);
    if (page.length < 1000) break;
  }
  return rows;
}

const secretKey = () => (env("V2_BACKUP_KEY").length >= 32 ? env("V2_BACKUP_KEY") : env("SUPABASE_SERVICE_ROLE_KEY"));

async function signKey(create = false) {
  const v = await config("backup_sign");
  if (v?.pub && v?.sealed) return { pub: v.pub, priv: await crypto.subtle.importKey("jwk", JSON.parse(await openText(v.sealed)), { name: "Ed25519" }, false, ["sign"]) };
  if (!create) return null;
  const k = await newSignKey();
  await setConfig("backup_sign", { pub: k.pub, sealed: await sealText(JSON.stringify(k.jwk)), created: new Date().toISOString() });
  return { pub: k.pub, priv: k.priv };
}

export const assetUrl = (name) => `https://github.com/${BACKUP.repo}/releases/download/${BACKUP.release}/${name}`;

async function fetchFile(name, fetchImpl = fetch) {
  const r = await fetchImpl(assetUrl(name), { redirect: "follow" });
  if (!r.ok) throw bad("backup_missing");
  const t = await r.text();
  if (t.length > BACKUP.maxFile) throw bad("backup_unreadable");
  return t;
}

/** Opens a recorded snapshot from the release and checks it against its record (hash and signing key). */
async function openRecorded(id) {
  if (!ID_RE.test(String(id || ""))) throw bad("bad_request");
  const [row] = (await db(`v2_backups?id=eq.${id}&select=id,name,sha256,pub,state`)) || [];
  if (!row || row.state === "pruned") throw bad("backup_missing");
  const file = await fetchFile(row.name);
  if ((await sha256hex(file)) !== row.sha256) throw bad("backup_damaged");
  return decodeBackup(file, { box: await boxKey(secretKey()), pub: row.pub });
}

async function plan(snap) {
  const current = {};
  for (const x of BACKUP.tables) current[x.key] = new Set((await readAll(x, x.pk.join(","))).map((r) => pkOf(r, x.pk)));
  const graves = new Set(((await db("v2_deleted_accounts?select=account_hash&limit=100000")) || []).map((r) => r.account_hash));
  const gone = new Set();
  for (const a of Array.isArray(snap.tables.accounts) ? snap.tables.accounts : []) if (graves.has(await sha256hex(String(a.id)))) gone.add(String(a.id));
  return restorePlan(snap.tables, current, gone);
}

async function addRows(x, rows) {
  let added = 0;
  let refused = 0;
  const put = (list) => db(`${x.t}?on_conflict=${x.pk.join(",")}`, { method: "POST", body: JSON.stringify(list), headers: { prefer: "resolution=ignore-duplicates,return=minimal" } });
  for (let i = 0; i < rows.length; i += 200) {
    const batch = rows.slice(i, i + 200);
    try { await put(batch); added += batch.length; } catch {
      for (const r of batch) { try { await put([r]); added++; } catch { refused++; } }
    }
  }
  return { added, refused };
}

/** The machine's doors (cron auth; a 404 to everyone else): make one snapshot, mark it stored once the
 *  sentinel put it on the release, mark the ones the clean history let go. */
export async function backupRoute(req, path) {
  if (!path.startsWith("/api/v2/backup/")) return null;
  const route = "backup";
  if (req.method !== "POST" || !cron(req)) return fail(route, "not_found", 404);
  if (path === "/api/v2/backup/make") {
    const box = await boxKey(secretKey());
    if (!box) return fail(route, "unavailable", 503);
    const sign = await signKey(true);
    const tables = {};
    for (const x of BACKUP.tables) tables[x.key] = await readAll(x);
    const now = new Date();
    const id = backupId(now);
    const at = now.toISOString();
    const made = await encodeBackup(tables, { id, at, box, sign });
    await post("v2_backups", { id, at, name: `${id}.json`, sha256: made.sha256, size: made.size, counts: made.counts, kid: box.kid, pub: sign.pub, state: "made" });
    try { await db(`v2_deleted_accounts?at=lt.${encodeURIComponent(new Date(Date.now() - BACKUP.tombstoneDays * 86_400_000).toISOString())}`, { method: "DELETE" }); } catch { /* a tombstone kept longer harms nothing */ }
    return out({ ok: true, id, name: `${id}.json`, at, size: made.size, sha256: made.sha256, counts: made.counts, kid: box.kid, pub: sign.pub, file: made.file });
  }
  const b = await bodyJson(req, 16_384);
  if (path === "/api/v2/backup/stored") {
    if (!ID_RE.test(String(b?.id || "")) || !/^[0-9a-f]{64}$/.test(String(b?.sha256 || ""))) return fail(route, "bad_request", 400);
    await patch(`v2_backups?id=eq.${b.id}&sha256=eq.${b.sha256}&state=eq.made`, { state: "stored", stored_at: new Date().toISOString() });
    return out({ ok: true });
  }
  if (path === "/api/v2/backup/pruned") {
    const names = Array.isArray(b?.names) ? b.names.filter((n) => NAME_RE.test(String(n))).slice(0, 200) : [];
    if (names.length) await patch(`v2_backups?name=in.(${names.join(",")})&state=neq.pruned`, { state: "pruned", pruned_at: new Date().toISOString() });
    return out({ ok: true, pruned: names.length });
  }
  return fail(route, "not_found", 404);
}

/** The command room's part (her session is checked before this is called): the history, a check that opens
 *  a snapshot and says what a restore would add, and the restore itself (only with confirm: "restore"). */
export async function backupRoom(req, path, { ok, renew }) {
  const route = "admin";
  if (path === "/api/v2/admin/backups" && req.method === "GET") {
    const rows = (await db("v2_backups?select=id,at,size,counts,state,sha256,kid&order=at.desc&limit=120")) || [];
    const box = await boxKey(secretKey());
    const sign = await config("backup_sign");
    return ok({ backups: rows, kid: box?.kid || null, pub: sign?.pub || null, release: `https://github.com/${BACKUP.repo}/releases/tag/${BACKUP.release}`, policy: { hourly: BACKUP.hourly, daily: BACKUP.daily } });
  }
  if ((path === "/api/v2/admin/backups/check" || path === "/api/v2/admin/backups/restore") && req.method === "POST") {
    const b = await bodyJson(req, 512);
    const restore = path.endsWith("/restore");
    if (restore && b?.confirm !== "restore") return fail(route, "bad_request", 400, renew);
    let snap;
    try { snap = await openRecorded(b?.id); } catch (e) { return fail(route, e.code || "unavailable", e.code === "bad_request" ? 400 : 409, renew); }
    const p = await plan(snap);
    if (!restore) return ok({ ok: true, id: snap.id, at: snap.at, counts: snap.counts, plan: p.summary });
    const added = {};
    const refused = {};
    for (const x of BACKUP.tables) {
      const r = await addRows(x, p.add[x.key]);
      added[x.key] = r.added;
      refused[x.key] = r.refused;
    }
    if ((added.subs || 0) > 0) { try { await db("rpc/v2_backup_reseq", { method: "POST", body: "{}" }); } catch { /* the next new subscription would retry its number */ } }
    await post("v2_security_audits", { check_name: "backup_restore", ok: Object.values(refused).every((n) => n === 0), detail: { id: snap.id, added, refused }, action: "backup_restore" });
    return ok({ ok: true, id: snap.id, added, refused });
  }
  return null;
}
