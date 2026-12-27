import { assertKvWritable } from "./kvReadGuard.js";

// The first three must be the same as a complete, stable oldest-first scan.
// Parallelize only the reads. Never select on an incomplete ranking.
export async function oldestUgcProducts(pool, kvGet, clock = Date.now) {
  const deadline = clock() + 30000;
  if (kvGet.productReads) {
    try { kvGet = await kvGet.productReads(pool.map(p => "ugc:assets:" + p.id)); }
    catch { return { ok:false, reason:"history_unavailable", batch:[] }; }
  }
  const ranked = new Array(pool.length);
  let cursor = 0;
  let failure = "";
  async function worker() {
    while (!failure && cursor < pool.length) {
      if (clock() >= deadline) { failure = "scan_budget"; break; }
      const index = cursor++;
      const product = pool[index];
      const key = "ugc:assets:" + product.id;
      try {
        const assets = await kvGet(key, []);
        // svKvGet also returns [] for a marked failed read. Only a genuine
        // missing row is a new product eligible for the head of this queue.
        assertKvWritable(key);
        const latest = Number(assets?.[0]?.createdAt || 0);
        if (!Array.isArray(assets) || !Number.isFinite(latest) || latest < 0) {
          failure = "invalid_history";
          break;
        }
        ranked[index] = { product, latest };
      } catch {
        failure = "history_unavailable";
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(6, pool.length) }, worker));
  if (failure || clock() >= deadline) return { ok:false, reason:failure || "scan_budget", batch:[] };
  ranked.sort((a,b) => a.latest - b.latest);
  return { ok:true, batch:ranked.slice(0,3) };
}
