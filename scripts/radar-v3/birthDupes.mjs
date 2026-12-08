// 👶→🛍️ The hunter's dupe search for its births (radar-v3/lib/birthDupe.js), on the runner: each recent birth's words
// are searched in the store (the owner's affiliate account, shekels, ship to Israel), with the plain version too; the
// kept look-alikes are read again every morning by item number; the ready ones (measured rising) go to the channel's
// queue (op=birth-dupes) from main only. The log prints counts only, never a name.
import { aeCall, aeEnv } from "../../api/_utils/aliexpressAffiliate.mjs";
import { BIRTH_DUPE, dupeQueryOf, pickDupes, readyDupes, trackDupes } from "../../radar-v3/lib/birthDupe.js";

const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

export async function birthDupePass({ mine, today, env = process.env, fetchImpl = globalThis.fetch, log = () => {}, rules = BIRTH_DUPE } = {}) {
  const e = aeEnv(env);
  const tally = { births: 0, searched: 0, found: 0, reread: 0, tracked: 0, ready: 0, sent: null };
  if (!e.ALIEXPRESS_APP_KEY || !e.ALIEXPRESS_APP_SECRET) { log("birth dupes: the store's keys are missing on this run (nothing searched)"); return { tally, ready: [] }; }
  const call = (method, biz) => aeCall(method, { target_currency: "ILS", target_language: "EN", tracking_id: e.ALIEXPRESS_TRACKING_ID, ...biz }, { env: e, fetchImpl, now: Date.now() });
  const book = mine.birth?.book || {};
  const st = (mine.birthDupes ||= { book: {}, searched: {} });
  const recent = Object.entries(book).filter(([, v]) => v.role !== "control" && daysBetween(v.born, today) <= 7).slice(0, rules.maxBirths);
  tally.births = recent.length;
  const found = [];
  for (const [key] of recent) {
    if (st.searched[key] === today) continue;
    const q = dupeQueryOf(key);
    if (!q) continue;
    const rows = [];
    for (const words of [q, `${q} no logo`, `${q} plain`]) {
      try {
        const res = await call("aliexpress.affiliate.product.query", { keywords: words, ship_to_country: "IL", page_size: "50", sort: "LAST_VOLUME_DESC" });
        const rr = res?.aliexpress_affiliate_product_query_response?.resp_result;
        if (Number(rr?.resp_code) === 200) rows.push(...(rr.result?.products?.product || []));
      } catch { /* one search's failure leaves the others */ }
    }
    st.searched[key] = today;
    tally.searched++;
    for (const d of pickDupes(rows, { rules })) found.push({ ...d, birth: key });
  }
  tally.found = found.length;
  // Every tracked item not found today is read again by its number (20 a request).
  const ids = Object.keys(st.book).filter((id) => !found.some((f) => f.itemId === id));
  const readings = {};
  for (let i = 0; i < ids.length; i += 20) {
    try {
      const res = await call("aliexpress.affiliate.productdetail.get", { product_ids: ids.slice(i, i + 20).join(","), country: "IL" });
      for (const x of res?.aliexpress_affiliate_productdetail_get_response?.resp_result?.result?.products?.product || []) {
        const n = Number(x?.lastest_volume);
        if (Number.isFinite(n)) { readings[String(x.product_id)] = n; tally.reread++; }
      }
    } catch { /* an unread item waits for the next morning */ }
  }
  st.book = trackDupes(st.book, found, readings, today, { rules });
  for (const [k, d] of Object.entries(st.searched)) if (daysBetween(d, today) > 14) delete st.searched[k];
  const ready = readyDupes(st.book, today, { rules });
  tally.tracked = Object.keys(st.book).length;
  tally.ready = ready.length;
  // The channel's queue, from main only (a branch run measures and keeps nothing outside the hunter's own state).
  if (env.GITHUB_REF === "refs/heads/main" && env.AUTOPILOT_SECRET) {
    try {
      const r = await fetchImpl("https://vjitiuirqfysexsxdxqx.supabase.co/functions/v1/api/store?mode=growth-engine&op=birth-dupes", {
        method: "POST", headers: { authorization: `Bearer ${env.AUTOPILOT_SECRET}`, "content-type": "application/json" },
        body: JSON.stringify({ items: ready.slice(0, 20).map((d) => ({ itemId: d.itemId, title: d.title, image: d.image, birth: d.birth, weekPct: d.weekPct, orders: d.orders })) }),
        signal: AbortSignal.timeout(20_000),
      });
      tally.sent = r.ok ? ready.length : `http_${r.status}`;
    } catch (err) { tally.sent = String(err?.message || err).slice(0, 40); }
  }
  log(`birth dupes (each birth's look-alike in the store, no brand or copy claim, ≥ ${rules.minPositive}% satisfied, ≥ ${rules.minOrders} orders; ready once rising ≥ ${rules.minWeekPct}% a week over ${rules.minDays}+ days): births ${tally.births}, searched ${tally.searched}, kept ${tally.found}, re-read ${tally.reread}, tracked ${tally.tracked}, ready ${tally.ready}${tally.sent === null ? " (the channel's queue is written from main only)" : ` · sent to the channel's queue: ${tally.sent}`}`);
  return { tally, ready };
}
