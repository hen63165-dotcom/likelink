// 🗄️ Radar V2's hourly snapshot backup (radar-v2/edge/backup.js; the owner, 29.11: "גיבוי שעתי נפרד
// ומוצפן… עם שמירת היסטוריית גיבויים נקייה ואפשרות שחזור מתוך חדר הבקרה"). The file is encrypted and
// signed, a changed byte or another key is refused by name, the history keeps 48 hourly and one a day for
// 30 days, and a restore only adds missing rows: never an account its owner deleted, never the owner's key.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

process.env.AUTOPILOT_SECRET = "test-machine-secret-for-v2-backup";
process.env.SUPABASE_URL = "https://db.test";
process.env.SUPABASE_SERVICE_ROLE_KEY = "srk-" + "x".repeat(60);

const B = await import("../radar-v2/edge/backup.js");
const { handle } = await import("../radar-v2/edge/index.js");
const { leaks } = await import("../radar-v2/edge/public.js");

const SECRET = "a-long-random-backup-secret-of-more-than-32-chars";
const sample = () => ({
  days: [{ d: "2026-11-30", root: "a".repeat(64), prev: "0".repeat(64), chain: "b".repeat(64), books: {}, ots: [], sig: {}, revealed: {}, created_at: "2026-11-30T16:00:00Z" }],
  config: [{ name: "billing", value: { on: true }, updated_at: "2026-11-29T08:26:30Z" }],
  accounts: [{ id: "11111111-1111-4111-8111-111111111111", goal: "store" }, { id: "22222222-2222-4222-8222-222222222222", goal: "creator" }],
  keys: [{ credential_id: "cred-a", account_id: "11111111-1111-4111-8111-111111111111", owner: false }, { credential_id: "cred-b", account_id: "22222222-2222-4222-8222-222222222222", owner: false }, { credential_id: "cred-owner", account_id: null, owner: true }],
  subs: [{ id: 7, account_id: "22222222-2222-4222-8222-222222222222", tier: "pro", provider: "paypal", provider_ref: "I-ABCDEF12", status: "ACTIVE" }],
});

test("backup: the file opens only with its own key, and a changed byte is refused by name", async () => {
  const box = await B.boxKey(SECRET);
  const sign = await B.newSignKey();
  assert.equal(await B.boxKey("short"), null, "a secret under 32 characters makes no key");
  const id = B.backupId(new Date("2026-11-29T09:17:00Z"), new Uint8Array([1, 2, 3, 4]));
  assert.match(id, B.ID_RE);
  assert.equal(id, "v2b-20261129T0917Z-bcde");
  const at = "2026-11-29T09:17:00.000Z";
  const made = await B.encodeBackup(sample(), { id, at, box, sign });
  assert.equal(made.sha256, createHash("sha256").update(made.file).digest("hex"));
  assert.deepEqual(made.counts, { days: 1, reveals: 0, entities: 0, predictions: 0, outcomes: 0, vault: 0, config: 1, accounts: 2, keys: 3, subs: 1, refunds: 0, gold: 0, credit: 0 });
  // Nothing of a row is readable in the file; the head carries counts only.
  assert.doesNotMatch(made.file, /billing|store|creator|cred-a|I-ABCDEF12|11111111/);
  assert.equal(leaks(JSON.parse(made.file)), false);
  const back = await B.decodeBackup(made.file, { box, pub: sign.pub });
  assert.deepEqual(back.tables, sample());
  assert.equal(back.id, id);

  const f = JSON.parse(made.file);
  const flip = (s) => s.slice(0, 10) + (s[10] === "A" ? "B" : "A") + s.slice(11);
  await assert.rejects(B.decodeBackup(JSON.stringify({ ...f, ct: flip(f.ct) }), { box, pub: sign.pub }), { code: "backup_damaged" });
  await assert.rejects(B.decodeBackup(JSON.stringify({ ...f, counts: { ...f.counts, accounts: 9 } }), { box, pub: sign.pub }), { code: "backup_signature" }, "the head is signed");
  await assert.rejects(B.decodeBackup(JSON.stringify({ ...f, at: "2026-11-29T10:00:00.000Z" }), { box, pub: sign.pub }), { code: "backup_signature" });
  const other = await B.newSignKey();
  await assert.rejects(B.decodeBackup(made.file, { box, pub: other.pub }), { code: "backup_signature" }, "the record's key decides, not the file's");
  await assert.rejects(B.decodeBackup(made.file, { box: await B.boxKey(SECRET + "-other"), pub: sign.pub }), { code: "backup_other_key" });
  await assert.rejects(B.decodeBackup("not json", { box }), { code: "backup_unreadable" });
});

test("backup: the clean history keeps the newest 48 and one a day for 30 days, and nothing else", () => {
  const now = Date.parse("2026-12-31T12:00:00Z");
  const list = [];
  for (let h = 0; h < 24 * 40; h++) {
    const t = new Date(now - h * 3_600_000);
    list.push({ name: `${B.backupId(t, new Uint8Array([0, 0, 0, 0]))}.json`, at: t.toISOString() });
  }
  list.push({ name: "state.enc", at: new Date(now - 99 * 86_400_000).toISOString() });
  const { keep, drop } = B.prunePlan(list, { now });
  assert.equal(keep.length + drop.length, 24 * 40, "a file that is not a snapshot is never touched");
  assert.ok(!keep.includes("state.enc") && !drop.includes("state.enc"));
  for (const n of list.slice(0, 48).map((x) => x.name)) assert.ok(keep.includes(n), "the newest 48 stay");
  const days = new Set(keep.map((n) => n.slice(4, 12)));
  assert.ok(days.size >= 30 && days.size <= 31, `one a day for 30 days (${days.size})`);
  assert.ok(keep.length <= 48 + 31);
  assert.equal(B.prunePlan(list.slice(0, 10), { now }).drop.length, 0);
});

test("backup: a restore adds back only what is missing, never a deleted account and never the owner's key", () => {
  const snap = sample();
  const current = { days: new Set(["2026-11-30"]), config: new Set(), accounts: new Set(["11111111-1111-4111-8111-111111111111"]), keys: new Set(), subs: new Set() };
  const gone = new Set(["22222222-2222-4222-8222-222222222222"]);
  const { add, summary } = B.restorePlan(snap, current, gone);
  assert.deepEqual(add.days, [], "a sealed day already there is left as it is");
  assert.deepEqual(add.config.map((r) => r.name), ["billing"]);
  assert.deepEqual(add.accounts, [], "the deleted account stays deleted");
  assert.deepEqual(add.keys.map((r) => r.credential_id), ["cred-a"], "the deleted account's key and the owner's key stay out");
  assert.deepEqual(add.subs, []);
  assert.deepEqual(summary.keys, { inBackup: 3, present: 0, add: 1, skipped: 2 });
  assert.deepEqual(summary.accounts, { inBackup: 2, present: 1, add: 0, skipped: 1 });
});

// ── the doors, through the deployed handler, against a stand-in database and release ───────────────
const T = { v2_flags: [], v2_config: [], v2_backups: [], v2_deleted_accounts: [], v2_security_audits: [], v2_ledger: [], v2_ledger_reveals: [], v2_entities: [], v2_predictions: [], v2_outcomes: [], v2_brain_vault: [], v2_accounts: [], v2_passkeys: [], v2_subscriptions: [], v2_refund_requests: [], v2_gold_claims: [], v2_credit_flags: [] };
const release = new Map();
const KEYS = Object.fromEntries(B.BACKUP.tables.map((x) => [x.t, x.pk]));
function cond(row, col, expr) {
  const i = expr.indexOf(".");
  const op = expr.slice(0, i);
  const val = expr.slice(i + 1);
  if (op === "eq") return String(row[col]) === val;
  if (op === "neq") return String(row[col]) !== val;
  if (op === "is") return val === "true" ? row[col] === true : val === "false" ? row[col] === false : row[col] == null;
  if (op === "in") return val.slice(1, -1).split(",").includes(String(row[col]));
  if (op === "lt") return Date.parse(row[col]) < Date.parse(val);
  throw new Error(`op ${op}`);
}
const SKIP = new Set(["select", "order", "limit", "offset", "on_conflict"]);
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input));
  if (url.hostname === "github.com") {
    const name = url.pathname.split("/").pop();
    return release.has(name) ? new Response(release.get(name), { status: 200 }) : new Response("Not Found", { status: 404 });
  }
  assert.equal(url.hostname, "db.test", `no other host: ${url.hostname}`);
  const [, , , table] = url.pathname.split("/");
  if (table === "rpc") return new Response(null, { status: 204 });
  const rows = T[table];
  assert.ok(rows, `table ${table}`);
  const q = [...url.searchParams].filter(([k]) => !SKIP.has(k));
  const hit = (r) => q.every(([k, v]) => cond(r, k, v));
  const method = init.method || "GET";
  if (method === "GET") {
    const off = Number(url.searchParams.get("offset") || 0);
    const lim = Number(url.searchParams.get("limit") || 1000);
    return new Response(JSON.stringify(rows.filter(hit).slice(off, off + lim)), { status: 200 });
  }
  if (method === "POST") {
    const body = JSON.parse(init.body);
    const list = Array.isArray(body) ? body : [body];
    const pk = (url.searchParams.get("on_conflict") || (KEYS[table] || []).join(",")).split(",").filter(Boolean);
    const merge = /merge-duplicates/.test(init.headers?.prefer || "");
    for (const r of list) {
      const i = pk.length ? rows.findIndex((x) => pk.every((c) => String(x[c]) === String(r[c]))) : -1;
      if (i >= 0) { if (merge) rows[i] = { ...rows[i], ...r }; else if (!/ignore-duplicates/.test(init.headers?.prefer || "")) return new Response("dup", { status: 409 }); continue; }
      rows.push({ at: new Date().toISOString(), ...r });
    }
    return new Response("", { status: 201 });
  }
  if (method === "PATCH") { for (const r of rows.filter(hit)) Object.assign(r, JSON.parse(init.body)); return new Response(null, { status: 204 }); }
  if (method === "DELETE") { T[table] = rows.filter((r) => !hit(r)); return new Response(null, { status: 204 }); }
  throw new Error(method);
};
const call = (path, { auth = true, body = {}, method = "POST" } = {}) => handle(new Request(`https://fn.test/functions/v1/radar-v2${path}`, { method, headers: { "content-type": "application/json", ...(auth ? { authorization: `Bearer ${process.env.AUTOPILOT_SECRET}` } : {}) }, body: method === "GET" ? undefined : JSON.stringify(body) }));

test("backup: the machine's doors are a 404 without the secret, and a snapshot is made, recorded and stored", async () => {
  Object.assign(T, { v2_ledger: sample().days, v2_config: [{ name: "billing", value: { on: true } }], v2_accounts: sample().accounts.slice(0, 1), v2_passkeys: sample().keys.filter((k) => k.credential_id !== "cred-b") });
  for (const p of ["/api/v2/backup/make", "/api/v2/backup/stored", "/api/v2/backup/pruned"]) {
    const r = await call(p, { auth: false });
    assert.equal(r.status, 404, `${p} without the secret`);
  }
  const r = await call("/api/v2/backup/make");
  assert.equal(r.status, 200);
  const made = await r.json();
  assert.match(made.name, B.NAME_RE);
  assert.equal(createHash("sha256").update(made.file).digest("hex"), made.sha256);
  assert.equal(made.counts.keys, 1, "the owner's passkey is never in a snapshot");
  assert.equal(T.v2_backups.length, 1);
  assert.equal(T.v2_backups[0].state, "made");
  assert.ok(T.v2_config.find((c) => c.name === "backup_sign")?.value?.sealed, "the signing key's private half is sealed");
  assert.doesNotMatch(JSON.stringify(T.v2_config.find((c) => c.name === "backup_sign").value), /"d":/, "never in the clear");
  release.set(made.name, made.file);
  assert.equal((await call("/api/v2/backup/stored", { body: { id: made.id, sha256: "0".repeat(64) } })).status, 200);
  assert.equal(T.v2_backups[0].state, "made", "a hash that is not the record's changes nothing");
  await call("/api/v2/backup/stored", { body: { id: made.id, sha256: made.sha256 } });
  assert.equal(T.v2_backups[0].state, "stored");

  // The room's check and restore (her session is checked by owner.js before backupRoom runs).
  const ok = (body) => new Response(JSON.stringify(body), { status: 200 });
  const room = (path, body) => B.backupRoom(new Request(`https://fn.test${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), path, { ok, renew: {} });
  T.v2_config = T.v2_config.filter((c) => c.name !== "billing");
  T.v2_deleted_accounts.push({ account_hash: createHash("sha256").update("11111111-1111-4111-8111-111111111111").digest("hex") });
  T.v2_accounts = [];
  T.v2_passkeys = [];
  const check = await (await room("/api/v2/admin/backups/check", { id: made.id })).json();
  assert.equal(check.plan.config.add, 1);
  assert.equal(check.plan.accounts.skipped, 1, "the deleted account is not brought back");
  assert.equal(T.v2_config.some((c) => c.name === "billing"), false, "a check writes nothing");
  assert.equal((await room("/api/v2/admin/backups/restore", { id: made.id })).status, 400, "a restore needs the word");
  const done = await (await room("/api/v2/admin/backups/restore", { id: made.id, confirm: "restore" })).json();
  assert.equal(done.added.config, 1);
  assert.equal(done.added.accounts, 0);
  assert.equal(done.added.keys, 0);
  assert.ok(T.v2_config.some((c) => c.name === "billing"));
  assert.ok(T.v2_security_audits.some((a) => a.check_name === "backup_restore"));

  release.set(made.name, made.file.replace(/"ct":"(.)/, (m, c) => `"ct":"${c === "A" ? "B" : "A"}`));
  const damaged = await room("/api/v2/admin/backups/check", { id: made.id });
  assert.equal(damaged.status, 409);
  assert.equal((await damaged.json()).error, "backup_damaged");
  const pr = await (await call("/api/v2/backup/pruned", { body: { names: [made.name, "../etc/passwd"] } })).json();
  assert.equal(pr.pruned, 1, "only snapshot names");
  assert.equal(T.v2_backups[0].state, "pruned");
});

test("backup: the SQL keeps the records to the service role, and the sentinel stores them outside the database", () => {
  const sql = readFileSync(new URL("../radar-v2/supabase/v2_backups.sql", import.meta.url), "utf8");
  for (const t of ["v2_backups", "v2_deleted_accounts"]) {
    assert.match(sql, new RegExp(`alter table public\\.${t} force row level security`));
    assert.match(sql, new RegExp(`revoke all on public\\.${t} from public, anon, authenticated`));
  }
  const wf = readFileSync(new URL("../.github/workflows/radar-v2-sentinel.yml", import.meta.url), "utf8");
  assert.match(wf, /node scripts\/radar-v2\/backup\.mjs/);
  assert.match(wf, /contents: write/);
  const script = readFileSync(new URL("../scripts/radar-v2/backup.mjs", import.meta.url), "utf8");
  assert.match(script, /prunePlan/);
  assert.match(script, /sha256/);
  assert.doesNotMatch(script, /console\.log\([^)]*d\.file/, "the file itself is never printed");
});
