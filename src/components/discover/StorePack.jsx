// 🛍️ A ready store from the radar (src/lib/merchant/storePack.js), above today's signals: one setting of the
// merchant's costs for the whole store, every product of the kinds that passed every one of the radar's checks this
// morning, each with its price, its profit and its decision, and one file for Shopify and one for Wix. A quiet morning
// says so and fills nothing. Each product's yes waits for the live read in its own window (the merchant unit).
import { useMemo, useState } from "react";
import { Download, Store } from "lucide-react";
import { COSTS_KEY, cleanCosts, packFiles, packOf } from "../../lib/merchant/storePack.js";
import { VAT_IL } from "../../lib/merchant/merchantUnit.js";
import { useL } from "./kit";
import "./merchantUnit.css";

export function loadCosts() {
  try { return cleanCosts(JSON.parse(localStorage.getItem(COSTS_KEY) || "{}")); } catch { return cleanCosts(); }
}
export function keepCosts(c) {
  try { localStorage.setItem(COSTS_KEY, JSON.stringify(cleanCosts(c))); } catch { /* a private window keeps them for the visit */ }
}

function save(name, csv) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Field({ label, tip, value, onChange, suffix }) {
  return (
    <label className="mu-field" data-tip={tip}>
      <span className="mu-label">{label}</span>
      <span className="mu-input">
        <input type="number" inputMode="decimal" min="0" step="any" value={value} onChange={(e) => onChange(e.target.value)} />
        <span className="mu-suffix">{suffix}</span>
      </span>
    </label>
  );
}

const SHORT = {
  GO: { he: "כן", en: "Yes" },
  CHECK: { he: "בדיקה חיה לפני החלטה", en: "Live check before deciding" },
  WAIT: { he: "עדיף לחכות", en: "Better to wait" },
};

export function StorePack({ list, day, onOpen }) {
  const { L, lang } = useL();
  const start = useMemo(() => loadCosts(), []);
  const [v, setV] = useState(() => ({ marginPct: String(start.marginPct), shipping: String(start.shipping), adPerSale: String(start.adPerSale), feePct: String(start.feePct), vat: start.vat }));
  const costs = cleanCosts({ marginPct: Number(v.marginPct), shipping: Number(v.shipping), adPerSale: Number(v.adPerSale), feePct: Number(v.feePct), vat: v.vat });
  const pack = useMemo(() => packOf(list, costs), [list, v]); // eslint-disable-line react-hooks/exhaustive-deps
  const files = packFiles(pack);
  const set = (k) => (x) => setV((old) => { const next = { ...old, [k]: x }; keepCosts({ ...next, marginPct: Number(next.marginPct), shipping: Number(next.shipping), adPerSale: Number(next.adPerSale), feePct: Number(next.feePct) }); return next; });
  const money = (x) => (Number.isFinite(x) ? `₪${x.toLocaleString(lang === "en" ? "en-US" : "he-IL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "—");
  const stamp = typeof day === "string" ? day : "";

  return (
    <section className="sp" id="store" aria-labelledby="sp-title">
      <div className="sp-head">
        <h3 id="sp-title" className="sp-title"><Store size={20} aria-hidden="true" /> {L("חנות מוכנה מהרדאר", "A ready store from the radar")}</h3>
        {pack.items.length ? <span className="sp-pill">{L(`${pack.items.length} מוצרים עברו את כל הבדיקות`, `${pack.items.length} products passed every check`)}</span> : null}
      </div>
      <p className="sp-lead">{L(
        "בקליק אחד: המוצרים מכל הסוגים שעברו הבוקר את כל הבדיקות של הרדאר, כל אחד עם מחיר שמחושב מהעלויות שלכם, הרווח וההחלטה, בקובץ אחד לשופיפיי ואחד לוויקס.",
        "One click: the products of every kind that passed all of the radar's checks this morning, each with a price worked out from your own costs, its profit and its decision, in one file for Shopify and one for Wix.",
      )}</p>

      {pack.items.length === 0 ? (
        <p className="sp-quiet" role="status">{L(
          `בקריאה של ${stamp} נמדדו ${pack.measured.toLocaleString("he-IL")} סוגי מוצרים, וכולם עוד בבדיקה מלאה. החנות מתמלאת לבד ביום שסוג עובר את כל הבדיקות: ביקוש שצומח, עולם שעוד שקט, עלייה אמיתית ושוק עם מקום. עד אז הרדאר אומר: עוד שקט.`,
          `The ${stamp} reading measured ${pack.measured.toLocaleString("en-US")} product kinds, and every one is still under full review. The store fills itself on the day a kind passes every check: growing demand, a world still quiet, a real rise and room in the market. Until then the radar says: still quiet.`,
        )}</p>
      ) : (
        <div className="sp-body">
          <div className="mu-grid">
            <Field label={L("רווח יעד", "Target margin")} tip={L("כמה אחוז מההכנסה (אחרי מע״מ) יישאר לכם אחרי כל העלויות", "The share of revenue (after VAT) you keep after every cost")} value={v.marginPct} onChange={set("marginPct")} suffix="%" />
            <Field label={L("משלוח שאתם משלמים", "Shipping you pay")} tip={L("אם המשלוח בחנות בחינם, השאירו 0", "Leave 0 when the store ships free")} value={v.shipping} onChange={set("shipping")} suffix="₪" />
            <Field label={L("פרסום למכירה", "Ad cost per sale")} tip={L("כמה עולה לכם בממוצע להביא מכירה אחת בפרסום ממומן", "What one sale costs you in paid ads, on average")} value={v.adPerSale} onChange={set("adPerSale")} suffix="₪" />
            <Field label={L("עמלות סליקה ופלטפורמה", "Payment and platform fees")} tip={L("האחוז שהסליקה והחנות לוקחות מכל מכירה", "The share payment and the store take from each sale")} value={v.feePct} onChange={set("feePct")} suffix="%" />
          </div>
          <label className="mu-vat"><input type="checkbox" checked={v.vat} onChange={(e) => set("vat")(e.target.checked)} /> {L(`עוסק מורשה: המחיר כולל מע״מ ${VAT_IL}%`, `VAT-registered: the price includes ${VAT_IL}% VAT`)}</label>
          <ul className="sp-list">
            {pack.items.map((it) => (
              <li key={it.product.id} className="sp-item">
                <img src={it.product.image} alt="" loading="lazy" decoding="async" />
                <div>
                  <p className="sp-name">{it.r.name}</p>
                  <p className="sp-meta">{L(`עלות ${money(it.product.cost)}`, `Cost ${money(it.product.cost)}`)}{it.plan.ok ? L(` · רווח ${money(it.plan.profit)} למכירה`, ` · profit ${money(it.plan.profit)} a sale`) : ""}</p>
                </div>
                <div className="sp-side">
                  <span className="sp-price sp-num">{it.plan.ok ? money(it.plan.price) : "—"}</span>
                  <span className={`sp-verdict sp-v-${it.decision.verdict.toLowerCase()}`}>{L(SHORT[it.decision.verdict].he, SHORT[it.decision.verdict].en)}</span>
                  {onOpen ? <button type="button" className="sp-open" onClick={() => onOpen(it.r)}>{L("לבדיקה החיה", "Open the live check")}</button> : null}
                </div>
              </li>
            ))}
          </ul>
          {files ? (
            <div className="mu-files">
              <button type="button" className="mu-btn" onClick={() => save("likelink-radar-store-shopify.csv", files.shopify)}><Download size={15} aria-hidden="true" /> {L(`קובץ לשופיפיי · ${files.count} מוצרים`, `Shopify file · ${files.count} products`)}</button>
              <button type="button" className="mu-btn mu-btn-ghost" onClick={() => save("likelink-radar-store-wix.csv", files.wix)}><Download size={15} aria-hidden="true" /> {L(`קובץ לוויקס · ${files.count} מוצרים`, `Wix file · ${files.count} products`)}</button>
            </div>
          ) : (
            <p className="mu-warn">{L("בעלויות האלה כל מכירה יוצאת בהפסד. כדאי להוריד את רווח היעד או את עלות הפרסום.", "With these costs every sale ends in a loss. Try a lower target margin or ad cost.")}</p>
          )}
          <p className="mu-note">{L(
            "המוצרים נכנסים לחנות כטיוטות מוסתרות, עם עלות המוצר, מק״ט שמוביל לפריט שהרדאר מדד, והתמונות של המוכר. המחירים בשקלים, לפי משלוח לישראל, מהקריאה של הבוקר; ה״כן״ של כל מוצר מגיע בבדיקה החיה בחלון שלו. העלויות שהזנתם נשמרות רק במכשיר שלכם, ומשמשות גם את יחידת הסוחר של כל מוצר.",
            "Products go in as hidden drafts, with their cost, a SKU that leads to the item the radar measured, and the seller's photos. Prices are in shekels, for shipping to Israel, from this morning's reading; each product's yes comes with the live check in its own window. Your costs stay on your device and also feed each product's merchant unit.",
          )}</p>
        </div>
      )}
    </section>
  );
}
