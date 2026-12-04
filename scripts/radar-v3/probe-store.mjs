// 🔎 Does the store's official API search by picture? Asked once from a runner with the owner's own
// affiliate keys (the hunter's workflow, a working branch only). The log prints the method, the store's
// own answer code and counts: never a key, a title or an item id.
//   node scripts/radar-v3/probe-store.mjs
// Why: a name is the sellers' words. "The same object" is decided by its picture, so the hunter first
// asks whether the store itself can be searched by one (then no name is needed at all), and falls back
// to reading the name's listings and comparing their photos itself (radar-v3/lib/eye.js).
import { AE_GATEWAY, aeCall, aeEnv, signParams } from "../../api/_utils/aliexpressAffiliate.mjs";

const e = aeEnv(process.env);
const base = { tracking_id: e.ALIEXPRESS_TRACKING_ID, target_currency: "ILS", target_language: "EN", ship_to_country: "IL" };
const code = (err) => String(err?.message || err).replace(/aliexpress_provider_/, "").slice(0, 140);

/** One multipart call: every field signed but the file itself (the platform's own rule for uploads). */
async function callWithFile(method, biz, field, bytes, name = "photo.jpg") {
  const params = { app_key: e.ALIEXPRESS_APP_KEY, method, sign_method: "sha256", timestamp: String(Date.now()), format: "json", v: "2.0", ...biz };
  params.sign = signParams(params, e.ALIEXPRESS_APP_SECRET);
  const form = new FormData();
  for (const [k, v] of Object.entries(params)) form.set(k, String(v));
  form.set(field, new Blob([bytes], { type: "image/jpeg" }), name);
  const res = await fetch(AE_GATEWAY, { method: "POST", body: form, signal: AbortSignal.timeout(30_000) });
  const json = await res.json().catch(() => null);
  return { status: res.status, json };
}
const shapeOf = (json) => {
  if (!json) return "no json";
  if (json.error_response) return `error ${json.error_response.code}: ${String(json.error_response.msg || "").slice(0, 120)}`;
  const top = Object.keys(json)[0];
  const rr = json[top]?.resp_result || json[top]?.result || json[top];
  const list = rr?.result?.products?.product || rr?.products?.product || rr?.result?.products || rr?.products || [];
  return `${top} · code ${rr?.resp_code ?? rr?.code ?? "-"} · msg ${String(rr?.resp_msg ?? rr?.msg ?? "-").slice(0, 60)} · total ${rr?.result?.total_record_count ?? rr?.total_record_count ?? "-"} · rows ${Array.isArray(list) ? list.length : "-"}`;
};

if (!e.ALIEXPRESS_APP_KEY || !e.ALIEXPRESS_APP_SECRET) { console.log("store probe: no keys on this runner"); process.exit(0); }

// A photo to search by: the first listing of an ordinary search, from the store's own CDN.
let sample = null;
try {
  const res = await aeCall("aliexpress.affiliate.product.query", { ...base, keywords: "squishy toy", page_size: "5", sort: "LAST_VOLUME_DESC" }, { env: e });
  const raw = res?.aliexpress_affiliate_product_query_response?.resp_result?.result?.products?.product;
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const p = list[0];
  const fields = p ? Object.keys(p).sort().join(", ") : "-";
  console.log(`product.query: ${list.length} rows · fields: ${fields}`);
  const url = String(p?.product_main_image_url || "").replace(/^\/\//, "https://");
  if (/^https:\/\//.test(url)) {
    const r = await fetch(`${url}_350x350.jpg`, { signal: AbortSignal.timeout(15_000) });
    if (r.ok) sample = { id: String(p.product_id), bytes: new Uint8Array(await r.arrayBuffer()), type: r.headers.get("content-type") };
    console.log(`sample photo: ${r.status} · ${sample ? sample.bytes.length : 0} bytes · ${sample?.type || "-"}`);
  }
} catch (err) { console.log(`product.query: ${code(err)}`); }

console.log("\n=== the picture search: what does it ask for? (each answer names the next thing it wants)");
const M = "aliexpress.affiliate.image.search";
for (const extra of [{ app_signature: "likelink2" }, { app_signature: "likelink2", product_cnt: "20" }, { app_signature: "likelink2", image_file_bytes: "x" }, { app_signature: "likelink2", image_url: "https://ae01.alicdn.com/kf/x.jpg" }]) {
  try { console.log(`${M} ${Object.keys(extra).join("+")}: ${shapeOf(await aeCall(M, { ...base, ...extra }, { env: e, retries: 0 }))}`); }
  catch (err) { console.log(`${M} ${Object.keys(extra).join("+")}: ${code(err)}`); }
  await new Promise((r) => setTimeout(r, 600));
}

if (sample) {
  console.log("\n=== with the sample photo (does the store find the listing it came from?)");
  for (const [m, field, extra] of [
    ["aliexpress.affiliate.image.search", "image_file_bytes", { app_signature: "likelink2", product_cnt: "20" }],
    ["aliexpress.affiliate.image.search", "image_file_bytes", { app_signature: "likelink2", product_cnt: "20", sort: "LAST_VOLUME_DESC", fields: "product_id,product_title,shop_id,lastest_volume,target_sale_price,product_main_image_url" }],
    ["aliexpress.affiliate.image.search", "image", { app_signature: "likelink2", product_cnt: "20" }],
  ]) {
    try {
      const r = await callWithFile(m, { ...base, ...extra }, field, sample.bytes);
      const text = JSON.stringify(r.json || {});
      const top = r.json && !r.json.error_response ? Object.keys(r.json)[0] : null;
      const rr = top ? (r.json[top]?.resp_result || r.json[top]) : null;
      const raw = rr?.result?.products?.product || rr?.result?.products || [];
      const rows = Array.isArray(raw) ? raw : raw ? [raw] : [];
      console.log(`${m} (${field}, ${Object.keys(extra).join("+")}): http ${r.status} · ${shapeOf(r.json)} · holds the sample's own listing ${text.includes(sample.id) ? "yes" : "no"}${rows[0] ? ` · row fields: ${Object.keys(rows[0]).sort().join(", ")} · rows with a store id ${rows.filter((x) => x.shop_id).length}` : ""}${rr && !rows.length ? ` · result keys: ${Object.keys(rr.result || rr).join(", ")}` : ""}`);
    } catch (err) { console.log(`${m}: ${code(err)}`); }
    await new Promise((r) => setTimeout(r, 800));
  }
}
