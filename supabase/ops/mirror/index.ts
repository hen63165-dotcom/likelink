// 🪞 ops-mirror: the second home of the radars' memory (see core.js for why). Deployed as the Supabase Edge Function
// `ops-mirror` with verify_jwt off: it checks its own token (the SHA-256 of the caller's x-ops-mirror header against
// public.ops_mirror_conf 'cron_sha256'; the token itself lives only in Vault, sent by pg_cron, ops_mirror_tick()).
// An unknown caller gets 404 like any unknown address. It downloads only the listed files from their own public
// GitHub address, checks the bytes against GitHub's SHA-256, stores them in parts in the private bucket, reads the
// sizes back and keeps a few days and weeks of copies. It never decrypts, never writes to GitHub and never changes
// anything of the radars. One more read, for the restore drill only (fetchCopy below): the caller holding the site's
// machine secret gets the newest copy's manifest and short-lived addresses of its parts.
import { MIRROR, checkRequest, copyFolder, hex, isListed, manifestOf, partPlan, readBackOk, retention } from "./core.js";

const URL_ = Deno.env.get("SUPABASE_URL") ?? "";
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const svc = { apikey: KEY, Authorization: `Bearer ${KEY}` };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
const notFound = () => new Response("not_found", { status: 404 });
const sha = async (b: ArrayBuffer | Uint8Array) => hex(await crypto.subtle.digest("SHA-256", b));

async function rest(path: string, init: RequestInit = {}) {
  return fetch(`${URL_}/rest/v1/${path}`, { ...init, headers: { ...svc, "content-type": "application/json", Prefer: "return=minimal", ...(init.headers || {}) } });
}
async function log(row: Record<string, unknown>) {
  try { await rest("ops_mirror", { method: "POST", body: JSON.stringify(row) }); } catch { /* the answer still says it */ }
}
async function authorised(req: Request) {
  const tok = req.headers.get("x-ops-mirror") || "";
  if (tok.length < 32) return false;
  const r = await rest("ops_mirror_conf?k=eq.cron_sha256&select=v", { headers: { Prefer: "" } });
  if (!r.ok) return false;
  const rows = await r.json().catch(() => []);
  const want = Array.isArray(rows) && rows[0]?.v;
  return typeof want === "string" && want.length === 64 && (await sha(new TextEncoder().encode(tok))) === want;
}
async function list(prefix: string) {
  const r = await fetch(`${URL_}/storage/v1/object/list/${MIRROR.bucket}`, { method: "POST", headers: { ...svc, "content-type": "application/json" }, body: JSON.stringify({ prefix, limit: 1000, offset: 0, sortBy: { column: "name", order: "asc" } }) });
  if (!r.ok) throw new Error(`list_${r.status}`);
  return await r.json();
}
async function put(path: string, body: Uint8Array | string, type = "application/octet-stream") {
  const r = await fetch(`${URL_}/storage/v1/object/${MIRROR.bucket}/${path}`, { method: "POST", headers: { ...svc, "content-type": type, "x-upsert": "true" }, body });
  if (!r.ok) throw new Error(`upload_${r.status}`);
}
async function remove(paths: string[]) {
  if (!paths.length) return;
  const r = await fetch(`${URL_}/storage/v1/object/${MIRROR.bucket}`, { method: "DELETE", headers: { ...svc, "content-type": "application/json" }, body: JSON.stringify({ prefixes: paths }) });
  if (!r.ok) throw new Error(`delete_${r.status}`);
}
async function already(name: string, digest: string) {
  const r = await rest(`ops_mirror?name=eq.${encodeURIComponent(name)}&digest=eq.${encodeURIComponent(digest)}&ok=is.true&step=eq.copy&select=id&limit=1`, { headers: { Prefer: "" } });
  const rows = r.ok ? await r.json().catch(() => []) : [];
  return Array.isArray(rows) && rows.length > 0;
}

async function copy(body: Record<string, unknown>) {
  const req = checkRequest(body);
  if (!req.ok) return json({ ok: false, why: req.why }, 400);
  if (await already(req.name, req.digest)) return json({ ok: true, skipped: "same_digest" });
  const base = { tag: req.tag, name: req.name, digest: req.digest, size: req.size, step: "copy" };
  try {
    const got = await fetch(req.url, { redirect: "follow" });
    if (!got.ok) throw new Error(`download_${got.status}`);
    const bytes = new Uint8Array(await got.arrayBuffer());
    if (bytes.byteLength !== req.size) throw new Error(`size_${bytes.byteLength}`);
    const whole = await sha(bytes);
    // GitHub may have replaced the file since it was listed: then it is copied on the next tick, never mislabelled.
    if (`sha256:${whole}` !== req.digest) throw new Error("digest_changed");
    const folder = copyFolder(req);
    const parts = [];
    for (const p of partPlan(req.size)) {
      const chunk = bytes.subarray(p.start, p.end);
      await put(`${folder}/${p.name}`, chunk);
      parts.push({ name: p.name, size: chunk.byteLength, sha256: await sha(chunk) });
    }
    const manifest = manifestOf(req, parts);
    await put(`${folder}/manifest.json`, JSON.stringify(manifest, null, 1), "application/json");
    if (!readBackOk(manifest, await list(`${folder}/`))) throw new Error("read_back");
    // Retention, only after this copy stands: the newest few, one a week for a few weeks.
    const stamps = (await list(`${req.tag}/${req.name}/`)).map((o: { name: string }) => o.name);
    const { drop } = retention(stamps);
    for (const s of drop) {
      const inside = await list(`${req.tag}/${req.name}/${s}/`);
      await remove(inside.map((o: { name: string }) => `${req.tag}/${req.name}/${s}/${o.name}`));
    }
    await log({ ...base, ok: true, path: folder, parts: parts.length, detail: { dropped: drop } });
    return json({ ok: true, path: folder, parts: parts.length, dropped: drop.length });
  } catch (e) {
    const why = String((e as Error)?.message || e).slice(0, 80);
    await log({ ...base, ok: false, detail: { why } });
    // The caller gets a fixed code; the reason stays only in the private log (never an error's text in an answer).
    return json({ ok: false, why: "copy_failed" }, 502);
  }
}

// A restore drill, by hand only: the newest copy of one file is read back whole and its SHA-256 compared with GitHub's.
async function drill(body: Record<string, unknown>) {
  if (!isListed(body.tag as string, body.name as string)) return json({ ok: false, why: "not_listed" }, 400);
  const f = { tag: String(body.tag), name: String(body.name) };
  const base = { tag: f.tag, name: f.name, step: "drill" };
  try {
    const stamps = (await list(`${f.tag}/${f.name}/`)).map((o: { name: string }) => o.name);
    const newest = retention(stamps).keep[0];
    if (!newest) throw new Error("no_copy");
    const folder = `${f.tag}/${f.name}/${newest}`;
    const get = async (p: string) => {
      const r = await fetch(`${URL_}/storage/v1/object/authenticated/${MIRROR.bucket}/${folder}/${p}`, { headers: svc });
      if (!r.ok) throw new Error(`get_${r.status}`);
      return new Uint8Array(await r.arrayBuffer());
    };
    const manifest = JSON.parse(new TextDecoder().decode(await get("manifest.json")));
    const all = new Uint8Array(manifest.size);
    let at = 0;
    for (const p of manifest.parts) { const b = await get(p.name); all.set(b, at); at += b.byteLength; }
    const ok = at === manifest.size && `sha256:${await sha(all)}` === manifest.githubDigest;
    await log({ ...base, ok, digest: manifest.githubDigest, size: manifest.size, path: folder, parts: manifest.parts.length });
    return json({ ok, path: folder, size: manifest.size });
  } catch (e) {
    const why = String((e as Error)?.message || e).slice(0, 80);
    await log({ ...base, ok: false, detail: { why } });
    return json({ ok: false, why: "drill_failed" }, 502);
  }
}

// The machine secret the site's own jobs already use (the restore drill's runner holds it; the Vault token never
// leaves the database). Compared as SHA-256, never echoed.
async function machine(req: Request) {
  const want = Deno.env.get("AUTOPILOT_SECRET") ?? "";
  const got = (req.headers.get("authorization") || "").replace(/^Bearer /, "");
  const enc = new TextEncoder();
  return want.length >= 8 && got.length === want.length && (await sha(enc.encode(got))) === (await sha(enc.encode(want)));
}

// 🛟 For the full restore drill (14.12): the newest copy's manifest and a short-lived address for each part, so a
// runner can download the copy FROM THE SECOND HOME (not from GitHub), compare it with the source and open it with
// the key. The files are the same encrypted bytes GitHub serves publicly; nothing is decrypted here.
async function fetchCopy(body: Record<string, unknown>) {
  if (!isListed(body.tag as string, body.name as string)) return json({ ok: false, why: "not_listed" }, 400);
  const f = { tag: String(body.tag), name: String(body.name) };
  try {
    const stamps = (await list(`${f.tag}/${f.name}/`)).map((o: { name: string }) => o.name);
    const newest = retention(stamps).keep[0];
    if (!newest) return json({ ok: false, why: "no_copy" }, 404);
    const folder = `${f.tag}/${f.name}/${newest}`;
    const m = await fetch(`${URL_}/storage/v1/object/authenticated/${MIRROR.bucket}/${folder}/manifest.json`, { headers: svc });
    if (!m.ok) throw new Error(`manifest_${m.status}`);
    const manifest = await m.json();
    const parts = [];
    for (const p of manifest.parts) {
      const r = await fetch(`${URL_}/storage/v1/object/sign/${MIRROR.bucket}/${folder}/${p.name}`, { method: "POST", headers: { ...svc, "content-type": "application/json" }, body: JSON.stringify({ expiresIn: 600 }) });
      if (!r.ok) throw new Error(`sign_${r.status}`);
      const signed = (await r.json())?.signedURL;
      if (typeof signed !== "string") throw new Error("sign_shape");
      parts.push({ name: p.name, size: p.size, sha256: p.sha256, url: `${URL_}/storage/v1${signed}` });
    }
    return json({ ok: true, folder, manifest: { githubDigest: manifest.githubDigest, size: manifest.size, mirroredAt: manifest.mirroredAt }, parts });
  } catch {
    return json({ ok: false, why: "fetch_failed" }, 502);
  }
}

Deno.serve(async (req) => {
  if (req.method === "POST" && URL_ && KEY && (req.headers.get("authorization") || "") && (await machine(req))) {
    const body = await req.json().catch(() => ({}));
    // The machine secret opens only the read for the restore drill; copies and drills stay with the Vault token.
    return body?.fetch ? fetchCopy(body) : notFound();
  }
  if (req.method !== "POST" || !URL_ || !KEY || !(await authorised(req))) return notFound();
  const body = await req.json().catch(() => ({}));
  return body?.drill ? drill(body) : copy(body);
});
