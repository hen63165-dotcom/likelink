// The site's daily price sync, read in batches of 20 (6.12). Built beside the frozen sync script, which stays exactly
// as pinned until 29.12 (Radar V1 imports it; tests/fixtures/v1-freeze.json): this file imports its helpers read only
// and changes one thing — how the store is asked.
//
// Why: the frozen script asks aliexpress.affiliate.productdetail.get for every product in ONE request. The store
// answers at most 20 items a request, so on 5.12 it returned 45 of the catalog's 145 and 100 products kept prices
// older than 48 hours ("NOT_RETURNED"; the build's price-freshness check flagged them, and an outside audit read it).
// The radar's own reads already use batches of 20. Everything else is the same: shekels, shipping to Israel, only what
// the store reports, a product the store does not return keeps its old data and is reported, nothing invented.
//
//   node scripts/catalog/price-sync.mjs            # report only
//   node scripts/catalog/price-sync.mjs --write    # update the catalog copy
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { aeCall, aeEnv, aeErrorCode, aeStatus } from "../../api/_utils/aliexpressAffiliate.mjs";
import { aliItemId, applyFacts, previousPrice, resolveFromLink, storeFacts } from "./sync-aliexpress.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const SNAPSHOT = join(ROOT, "public/snapshot/kv.json");
export const SYNC_BATCH = 20;

/** Text on an image, by OCR (tesseract), or null when OCR is not installed (the same rule as the frozen script). */
function textAmount(url, dir) {
  try {
    const file = join(dir, `${Math.random().toString(36).slice(2)}.img`);
    execFileSync("curl", ["-sSL", "--max-time", "20", "-o", file, url]);
    const out = execFileSync("tesseract", [file, "-", "--psm", "11"], { stdio: ["ignore", "pipe", "ignore"], timeout: 60000 }).toString();
    return out.replace(/[^A-Za-z0-9֐-׿]/g, "").length;
  } catch {
    return null;
  }
}

function cleanestPhoto(images, current, ocr = true) {
  if (!ocr) return "";
  const dir = mkdtempSync(join(tmpdir(), "ae-ocr-"));
  try {
    const scored = images.map((u) => ({ u, t: textAmount(u, dir) })).filter((x) => x.t !== null);
    if (!scored.length) return "";
    scored.sort((a, b) => a.t - b.t);
    const cur = scored.find((x) => x.u === current);
    // Switch only when the current photo carries clearly more text than the best one.
    return !cur || cur.t - scored[0].t >= 12 ? scored[0].u : "";
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// 18.12: the store answered one batch "ServiceTimeout" and the whole day's sync stopped, so no price was refreshed
// (also 16.12, twice). A store-side timeout is asked again, the same batch only, at most SYNC_RETRIES times a run,
// after a pause: the same reads the run meant to make, never more items. Any other refusal still stops the sync.
// Transient means exactly what was seen or what this code itself causes: the store's own "ServiceTimeout" (18.12, 16.12)
// and this request's own 15 s timeout (AbortSignal.timeout rejects with a TimeoutError). Nothing else is retried: no
// ServiceUnavailable, no AbortError (nothing here aborts a request any other way), no http_5xx, no frequency ban
// (aeCall already waits out a ban of <= 2 s once, unchanged). Calls this loop makes are counted (`calls`) and bounded:
// batches + SYNC_RETRIES at most (149 products today: 8 batches, 10 calls at most).
export const SYNC_RETRIES = 2;
export const transientStoreError = (err) => aeErrorCode(err) === "ServiceTimeout" || err?.name === "TimeoutError";

export async function sync({ env: rawEnv = process.env, write = false, now = Date.now(), fetchImpl = globalThis.fetch, ocr = true, snapshot = SNAPSHOT, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const env = aeEnv(rawEnv);
  const st = aeStatus(env);
  if (!st.configured) return { outcome: "REQUIRES_CONNECTION", missing: st.missing };
  const doc = JSON.parse(readFileSync(snapshot, "utf8"));
  const products = doc.keys["marketplace:products"];
  const ids = new Map();
  for (const p of products) {
    const id = aliItemId(p) || (await resolveFromLink(p.affiliateUrl, fetchImpl));
    if (id) ids.set(p.id, id);
  }
  const unique = [...new Set(ids.values())];
  const found = new Map();
  let retried = 0, calls = 0;
  for (let i = 0; i < unique.length; i += SYNC_BATCH) {
    let json;
    for (;;) {
      try {
        calls += 1;
        json = await aeCall("aliexpress.affiliate.productdetail.get", {
          product_ids: unique.slice(i, i + SYNC_BATCH).join(","), target_currency: "ILS", target_language: "HE", country: "IL", tracking_id: env.ALIEXPRESS_TRACKING_ID,
        }, { env, now, fetchImpl });
        break;
      } catch (err) {
        if (!transientStoreError(err) || retried >= SYNC_RETRIES) throw err;
        retried += 1;
        await sleep(20_000);
      }
    }
    const result = json?.aliexpress_affiliate_productdetail_get_response?.resp_result;
    const code = result ? Number(result.resp_code) : 200;
    // 405 is the store's "none of these": an empty batch. Any other refusal stops the sync before anything is written.
    if (code !== 200 && code !== 405) return { outcome: "PROVIDER_ERROR", code: result.resp_code, message: String(result.resp_msg || "").slice(0, 120) };
    for (const x of result?.result?.products?.product || []) found.set(String(x.product_id), x);
  }
  const report = [];
  doc.keys["marketplace:products"] = products.map((p) => {
    const facts = storeFacts(found.get(ids.get(p.id) || ""), now);
    if (!facts) {
      report.push({ id: p.id, item: ids.get(p.id) || null, status: "NOT_RETURNED" });
      return p;
    }
    const cleanest = cleanestPhoto(facts.images, p.image, ocr);
    const next = applyFacts(p, facts, { cleanest, now });
    report.push({ id: p.id, item: ids.get(p.id), status: "UPDATED", price: `${previousPrice(p.price)} → ₪${next.price}`, original: next.originalPrice || null, photo: next.image !== p.image ? "cleaner gallery photo" : "kept", video: Boolean(facts.sellerVideo) });
    return next;
  });
  if (write && report.some((r) => r.status === "UPDATED")) {
    writeFileSync(snapshot, `${JSON.stringify(doc, null, 1)}\n`);
  }
  const counts = report.reduce((m, r) => ({ ...m, [r.status]: (m[r.status] || 0) + 1 }), {});
  return { outcome: "OK", written: write, batches: Math.ceil(unique.length / SYNC_BATCH), retried, calls, counts, report };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = await sync({ write: process.argv.includes("--write") }).catch((e) => ({ outcome: "FAILED", error: String(e?.message || e).slice(0, 200) }));
  console.log(JSON.stringify(r, null, 1));
  if (r.outcome === "REQUIRES_CONNECTION") console.log(`::notice::AliExpress API not connected: add the repository secrets ${r.missing.join(", ")} (Settings → Secrets and variables → Actions).`);
  if (r.outcome === "FAILED" || r.outcome === "PROVIDER_ERROR") process.exitCode = 1;
}
