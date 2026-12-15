// 🛟 ops-restore-read: the one read the full restore drill needs, as its OWN Edge Function (verify_jwt off; it
// checks the caller itself). The copy worker (index.ts, the function `ops-mirror`) is not touched by it: a fault
// here can never stop a backup, and removing this function removes nothing else.
// The caller holding the site's machine secret gets, for one listed file, the newest copy's manifest and a
// short-lived address (10 minutes) for each of its parts in the private bucket, so a runner can download the copy
// FROM THE SECOND HOME, compare it with the source and open it with the key. The files are the same encrypted bytes
// GitHub serves publicly; nothing is decrypted here, nothing is written, and an unknown caller gets 404.
import { MIRROR, completeStamps, hex, isListed, retention } from "./core.js";

const URL_ = Deno.env.get("SUPABASE_URL") ?? "";
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const svc = { apikey: KEY, Authorization: `Bearer ${KEY}` };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
const notFound = () => new Response("not_found", { status: 404 });
const sha = async (b: ArrayBuffer | Uint8Array) => hex(await crypto.subtle.digest("SHA-256", b));

// The machine secret the site's own jobs already use. Compared as SHA-256, never echoed.
async function machine(req: Request) {
  const want = Deno.env.get("AUTOPILOT_SECRET") ?? "";
  const got = (req.headers.get("authorization") || "").replace(/^Bearer /, "");
  const enc = new TextEncoder();
  return want.length >= 8 && got.length === want.length && (await sha(enc.encode(got))) === (await sha(enc.encode(want)));
}
async function list(prefix: string) {
  const r = await fetch(`${URL_}/storage/v1/object/list/${MIRROR.bucket}`, { method: "POST", headers: { ...svc, "content-type": "application/json" }, body: JSON.stringify({ prefix, limit: 1000, offset: 0, sortBy: { column: "name", order: "asc" } }) });
  if (!r.ok) throw new Error(`list_${r.status}`);
  return await r.json();
}

Deno.serve(async (req) => {
  if (req.method !== "POST" || !URL_ || !KEY || !(await machine(req))) return notFound();
  const body = await req.json().catch(() => ({}));
  if (!isListed(body?.tag as string, body?.name as string)) return json({ ok: false, why: "not_listed" }, 400);
  const f = { tag: String(body.tag), name: String(body.name) };
  try {
    const stamps = (await list(`${f.tag}/${f.name}/`)).map((o: { name: string }) => o.name);
    // The newest FINISHED copy (its manifest stored): a write cut in the middle is never handed to a restore.
    const folders: Record<string, unknown[]> = {};
    for (const s of stamps) { try { folders[s] = await list(`${f.tag}/${f.name}/${s}/`); } catch { folders[s] = []; } }
    const newest = retention(stamps, { complete: completeStamps(folders) }).keep[0];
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
    return json({ ok: false, why: "read_failed" }, 502);
  }
});
