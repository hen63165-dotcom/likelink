import { readKvResponse, assertKvWritable } from "./kvReadGuard.js";

// Read a single scan's product history in bounded PostgREST batches. Only
// complete responses may establish absence. A truncated page must not make
// an existing asset look like a first-time write.
export async function productReads(keys, { url, headers, fetchImpl = fetch, single, deadline = Date.now() + 30000 }) {
  const values = new Map();
  const unique = [...new Set(keys)];
  const chunks = [];
  let batch = [];
  for (const k of unique) {
    if (!/^(?:ugc:assets|discovery:assets|discovery:passport):[a-zA-Z0-9_-]{1,96}$/.test(k)) {
      chunks.push([k]);
      continue;
    }
    batch.push(k);
    if (batch.length === 24) { chunks.push(batch); batch = []; }
  }
  if (batch.length) chunks.push(batch);
  let cursor = 0, failed = false;
  async function worker() {
    while (!failed && cursor < chunks.length) {
      const group = chunks[cursor++];
      try {
        const left = deadline - Date.now();
        if (left <= 0 || !url || !headers?.apikey) throw Error("scan_unavailable");
        if (group.length === 1) {
          const value = await single(group[0], null);
          assertKvWritable(group[0]);
          values.set(group[0], value);
          continue;
        }
        const query = new URLSearchParams({key:"in.("+group.join(",")+")",select:"key,value"});
        const res = await fetchImpl(url+"/rest/v1/kv?"+query, {
          headers:{...headers, Prefer:"count=exact"}, signal:AbortSignal.timeout(Math.min(10000,left))
        });
        if (!res.ok) throw Error("scan_http");
        const rows = await res.json();
        const range = res.headers.get("content-range");
        if (!Array.isArray(rows) || range !== (rows.length ? "0-"+(rows.length-1)+"/"+rows.length : "*/0"))
          throw Error("scan_incomplete");
        const found = new Map();
        for (const row of rows) {
          if (!group.includes(row?.key) || found.has(row.key) || typeof row.value !== "string" || !row.value)
            throw Error("scan_bad_row");
          found.set(row.key,row);
        }
        for (const key of group) {
          const item = await readKvResponse(key, {ok:true, json:async()=>found.has(key)?[found.get(key)]:[]});
          if (item.failed) throw Error("scan_corrupt");
          values.set(key,item.found ? item.value : null);
        }
      } catch { failed = true; }
    }
  }
  await Promise.all(Array.from({length:Math.min(3,chunks.length)},worker));
  if (failed || values.size !== unique.length || Date.now() > deadline) throw Error("product_history_incomplete");
  return async (key, fallback) => {
    if (!values.has(key)) throw Error("unrequested_product_history");
    return values.get(key) ?? fallback;
  };
}
