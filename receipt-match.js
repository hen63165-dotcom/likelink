// Only the commitment to the original selection is checked here. Subsequent
// counts come from the public record, never from the commitment itself.
const validDay = d => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) &&
  Number.isFinite(Date.parse(d)) && new Date(d).toISOString().startsWith(d);

export async function openReceipt(book, id) {
  if (book?.kind !== "likelink-early-receipts/1" || !Array.isArray(book.sheets) ||
      !validDay(book.generatedAt) || !/^\d{6,20}$/.test(id)) return { state:"unavailable" };
  const days = book.sheets.filter(s => s.opened === true && validDay(s.d) &&
    Date.parse(book.generatedAt) - Date.parse(s.d) >= 7*86400000 && Array.isArray(s.rows))
    .sort((a,b) => b.d.localeCompare(a.d));
  for (const s of days) {
    const p = s.rows.find(r => r.side === "radar" && r.item === id);
    if (!p) continue;
    if (!Number.isSafeInteger(p.base) || p.base <= 0 || typeof s.text !== "string" ||
        !s.text.startsWith("race|" + s.d + "|v") ||
        !s.text.split("\n").includes(`radar|${id}|${p.base}|${p.early === true ? "early" : p.early === false ? "not" : "unread"}`))
      return { state:"mismatch" };
    const digest = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s.text));
    const hex = Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2,"0")).join("");
    if (hex !== s.sha256) return { state:"mismatch" };
    const readings = [];
    for (const h of [3,7,14]) {
      const g = p.store?.[h];
      if (validDay(g?.read) && g.read <= book.generatedAt &&
          Date.parse(g.read) >= Date.parse(s.d) + h*86400000 &&
          Number.isSafeInteger(g.orders) && g.orders >= 0) readings.push({ h, day:g.read, orders:g.orders });
    }
    return { state:"matched", day:s.d, base:p.base, readings };
  }
  return { state:"absent", asOf:book.generatedAt };
}

export function checkedTime(item, locale) {
  if (item?.priceSource !== "aliexpress_api" || !Number.isFinite(Date.parse(item.checkedAt))) return "";
  return new Date(item.checkedAt).toLocaleString(locale,{dateStyle:"medium",timeStyle:"short"});
}
