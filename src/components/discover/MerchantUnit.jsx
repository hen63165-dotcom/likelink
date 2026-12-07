// 🧮 The merchant unit inside the radar's product window (src/lib/merchant/merchantUnit.js): the price solved from
// the merchant's own costs, the profit of one sale, the most she can pay for an ad per sale, the common ×2 rule
// beside it, the radar's timing, and the store file for Shopify or Wix in one click. Her numbers stay on her device.
// Live (the owner, 6.12: "dynamic, synced to the moment, and reliable"): opened in the radar's product window, it
// reads the store's price at that moment through the magic button's own door (the official API; the answer carries
// the time the store was read) and the radar's daily price record, and judges today's price against the usual one.
// A read that fails keeps the morning price with its day; a live check that flags the item hides the store files.
import { useMemo, useRef, useState } from "react";
import { Calculator, Download } from "lucide-react";
import { DEFAULTS, VAT_IL, VERDICT_LABEL, buyMoment, dealScale, decide, markupPrice, plainAnswer, planPrice, shopifyCsv, timingOf, wixPlannedCsv } from "../../lib/merchant/merchantUnit.js";
import { useL } from "./kit";
import { PRICES_HOME, dealVerdict, priceShard } from "../../lib/growth/realDeal.js";
import { keepCosts, loadCosts } from "./StorePack.jsx";
import "./merchantUnit.css";

const money = (x, lang) => (Number.isFinite(x) ? `₪${x.toLocaleString(lang === "en" ? "en-US" : "he-IL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "—");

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

/** product: { id, title, cost, image, images?, checkedAt?, kind? } · signal: the radar's kind (stage, gateWhy) · deal: the price record's verdict */
export function MerchantUnit({ product, signal, deal = null, live = false, confirmed: checkedNow = false }) {
  const { L, lang } = useL();
  const [now, setNow] = useState(null); // { cost, at, verdict, deal } from the moment the unit was opened
  const asked = useRef(false);
  const readNow = async () => {
    if (!live || asked.current || !product?.id) return;
    asked.current = true;
    try {
      const link = `https://www.aliexpress.com/item/${product.id}.html`;
      const res = await fetch(`/api/store?mode=magic&u=${encodeURIComponent(link)}`, { headers: { accept: "application/json" } });
      const j = res.ok ? await res.json() : null;
      const it = j?.item;
      if (!(it && String(it.id) === String(product.id) && it.currency === "ILS" && it.price > 0)) return;
      let verdict = null;
      try {
        const shard = await fetch(`${PRICES_HOME}/${priceShard(product.id)}.json`).then((r) => (r.ok ? r.json() : {}));
        const series = Array.isArray(shard?.[product.id]) ? shard[product.id] : [];
        verdict = dealVerdict(series, { price: it.price, today: new Date().toISOString().slice(0, 10) });
      } catch { /* the record stays unread */ }
      setNow({ cost: Number(it.price), at: it.checkedAt || null, verdict: j.verdict || null, deal: verdict });
    } catch { /* the morning price stays, with its day */ }
  };
  // The merchant's costs are one setting for the whole page (the ready store and every unit), kept on her device only.
  const saved = useMemo(() => loadCosts(), []);
  const [margin, setMarginRaw] = useState(String(saved.marginPct ?? DEFAULTS.marginPct));
  const [shipping, setShippingRaw] = useState(String(saved.shipping ?? 0));
  const [ads, setAdsRaw] = useState(String(saved.adPerSale ?? 0));
  const [fee, setFeeRaw] = useState(String(saved.feePct ?? 0));
  const [vat, setVatRaw] = useState(saved.vat === true);
  const keep = (patch) => keepCosts({ marginPct: Number(margin), shipping: Number(shipping), adPerSale: Number(ads), feePct: Number(fee), vat, ...patch });
  const setMargin = (x) => { setMarginRaw(x); keep({ marginPct: Number(x) }); };
  const setShipping = (x) => { setShippingRaw(x); keep({ shipping: Number(x) }); };
  const setAds = (x) => { setAdsRaw(x); keep({ adPerSale: Number(x) }); };
  const setFee = (x) => { setFeeRaw(x); keep({ feePct: Number(x) }); };
  const setVat = (x) => { setVatRaw(x); keep({ vat: x }); };
  const cost = now?.cost || product?.cost;
  const input = { cost, marginPct: Number(margin), shipping: Number(shipping), adPerSale: Number(ads), feePct: Number(fee), vat };
  const plan = useMemo(() => planPrice(input), [cost, margin, shipping, ads, fee, vat]); // eslint-disable-line react-hooks/exhaustive-deps
  const times2 = useMemo(() => markupPrice(input, 2), [cost, shipping, ads, fee, vat]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!(cost > 0)) return null;
  const timing = signal ? timingOf(signal) : null;
  const moment = buyMoment(now?.deal || deal);
  const flagged = now?.verdict && now.verdict !== "OK";
  const answer = plainAnswer(plan);
  const row = plan.ok && !flagged ? { ...product, cost, price: plan.price } : null;
  const scale = dealScale({ signal, deal: now?.deal || deal, plan, times2, input, flagged });
  // Two readings must agree before a yes: the radar's (or the check's) and the store's at this moment.
  const decision = decide({ signal, deal: now?.deal || deal, plan, input, flagged, confirmed: Boolean(now) || checkedNow });
  const SRC = { radar: L("מדידת הרדאר", "Radar measurement"), prices: L("רישום המחירים", "Price record"), math: L("החישוב", "The math"), magic: L("כפתור הקסם", "Magic button") };
  const loc = lang === "en" ? "en-GB" : "he-IL";
  const day = product.checkedAt ? new Date(product.checkedAt).toLocaleDateString(loc, { day: "numeric", month: "numeric" }) : null;
  const liveAt = now?.at ? new Date(now.at).toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit" }) : null;
  return (
    <details className="ll-cmp-fold mu" onToggle={(e) => { if (e.currentTarget.open) readNow(); }}>
      <summary className="ll-cmp-fold-sum"><Calculator size={17} aria-hidden="true" /> {L("יחידת הסוחר: מחיר, רווח וקובץ לחנות", "The merchant unit: price, profit and a store file")}</summary>
      <div className="mu-body">
        {now ? (
          <p className="mu-cost">{L(`המחיר בחנות, נקרא מהחנות${liveAt ? ` ב־${liveAt}` : " עכשיו"}: `, `Store price, read from the store${liveAt ? ` at ${liveAt}` : " now"}: `)}<b>{money(cost, lang)}</b>{now.cost !== product.cost ? <span className="mu-was">{L(` (בבוקר: ${money(product.cost, lang)})`, ` (this morning: ${money(product.cost, lang)})`)}</span> : null}</p>
        ) : (
          <p className="mu-cost">{L(`המחיר בחנות${day ? ` (נבדק ב־${day})` : ""}: `, `Store price${day ? ` (checked ${day})` : ""}: `)}<b>{money(product.cost, lang)}</b></p>
        )}
        {flagged ? <p className="mu-timing mu-check">{L("בדיקת הרגע של כפתור הקסם סימנה את הפריט הזה. כדאי לפתוח אותו בבדיקה המלאה לפני שמעלים לחנות.", "The magic button's check of this moment flagged this item. Worth opening the full check before listing it.")}</p> : null}
        {timing ? <p className={`mu-timing mu-${timing.tone}`}>{L(timing.he, timing.en)}</p> : null}
        {moment ? <p className={`mu-timing mu-${moment.tone}`}>{L(moment.he, moment.en)}</p> : null}
        <div className={`mu-decision mu-d-${decision.verdict.toLowerCase()}`} role="status">
          <p className="mu-d-title">{L(VERDICT_LABEL[decision.verdict].he, VERDICT_LABEL[decision.verdict].en)}</p>
          <ul className="mu-d-why">{decision.reasons.slice(0, 3).map((x) => <li key={x.he}>{L(x.he, x.en)}</li>)}</ul>
          {decision.fix ? <p className="mu-d-fix">{L(`מה הופך את זה ל"כן": ${decision.fix.he}`, `What turns it into a yes: ${decision.fix.en}`)}</p> : null}
        </div>
        <div className="mu-grid">
          <Field label={L("רווח יעד", "Target margin")} tip={L("כמה אחוז מההכנסה (אחרי מע״מ) יישאר לכם אחרי כל העלויות", "The share of revenue (after VAT) you keep after every cost")} value={margin} onChange={setMargin} suffix="%" />
          <Field label={L("משלוח שאתם משלמים", "Shipping you pay")} tip={L("אם המשלוח בחנות בחינם, השאירו 0", "Leave 0 when the store ships free")} value={shipping} onChange={setShipping} suffix="₪" />
          <Field label={L("פרסום למכירה", "Ad cost per sale")} tip={L("כמה עולה לכם בממוצע להביא מכירה אחת בפרסום ממומן", "What one sale costs you in paid ads, on average")} value={ads} onChange={setAds} suffix="₪" />
          <Field label={L("עמלות סליקה ופלטפורמה", "Payment and platform fees")} tip={L("האחוז שהסליקה והחנות לוקחות מכל מכירה", "The share payment and the store take from each sale")} value={fee} onChange={setFee} suffix="%" />
        </div>
        <label className="mu-vat"><input type="checkbox" checked={vat} onChange={(e) => setVat(e.target.checked)} /> {L(`עוסק מורשה: המחיר כולל מע״מ ${VAT_IL}%`, `VAT-registered: the price includes ${VAT_IL}% VAT`)}</label>
        {answer ? <p className="mu-answer">{L(answer.he, answer.en)}</p> : null}
        {plan.ok ? (
          <dl className="mu-out">
            <div className="mu-hero"><dt>{L("המחיר המומלץ", "Recommended price")}</dt><dd>{money(plan.price, lang)}</dd></div>
            <div><dt>{L("רווח בכל מכירה", "Profit per sale")}</dt><dd>{money(plan.profit, lang)} ({plan.marginPct}%)</dd></div>
            <div><dt>{L("פרסום מקסימלי למכירה, בלי הפסד", "Most you can pay for ads per sale, break-even")}</dt><dd>{money(plan.breakEvenAd, lang)}</dd></div>
            {times2 ? <div className={times2.profit < 0 ? "mu-warn" : ""}><dt>{L("לשם השוואה: מחיר כפול 2", "For comparison: price × 2")}</dt><dd>{money(times2.price, lang)} · {L("רווח", "profit")} {money(times2.profit, lang)}</dd></div> : null}
          </dl>
        ) : (
          <p className="mu-warn">{L("רווח היעד הזה גבוה מדי ביחס לעמלות ולמע״מ. כדאי להוריד אותו.", "That margin is out of reach with these fees and VAT. Try a lower target.")}</p>
        )}
        {scale.pros.length || scale.watch.length ? (
          <div className="mu-scale">
            <h4 className="mu-h4">{L("על כף המאזניים", "On the scale")}</h4>
            <div className="mu-cols">
              {scale.pros.length ? (
                <ul className="mu-list mu-pros" aria-label={L("בעד העסקה", "For the deal")}>
                  <li className="mu-col-title">{L("בעד העסקה", "For the deal")}</li>
                  {scale.pros.map((x) => <li key={x.he}><span>{L(x.he, x.en)}</span> <span className="mu-src">{SRC[x.src]}</span></li>)}
                </ul>
              ) : null}
              {scale.watch.length ? (
                <ul className="mu-list mu-watch" aria-label={L("לשים לב", "Watch out")}>
                  <li className="mu-col-title">{L("לשים לב", "Watch out")}</li>
                  {scale.watch.map((x) => <li key={x.he}><span>{L(x.he, x.en)}</span> <span className="mu-src">{SRC[x.src]}</span></li>)}
                </ul>
              ) : null}
            </div>
          </div>
        ) : null}
        {row ? (
          <div className="mu-files">
            <button type="button" className="mu-btn" onClick={() => save(`likelink-radar-shopify-${product.id}.csv`, shopifyCsv([row]).csv)}><Download size={15} aria-hidden="true" /> {L("קובץ לשופיפיי", "Shopify file")}</button>
            <button type="button" className="mu-btn mu-btn-ghost" onClick={() => save(`likelink-radar-wix-${product.id}.csv`, wixPlannedCsv([row]).csv)}><Download size={15} aria-hidden="true" /> {L("קובץ לוויקס", "Wix file")}</button>
          </div>
        ) : null}
        <p className="mu-note">{L("המחירים בשקלים, לפי משלוח לישראל, כמו שהחנות עונה לרדאר. ", "Prices are in shekels, for shipping to Israel, as the store answers the radar. ")}{L("המוצר נכנס לחנות כטיוטה מוסתרת, עם עלות המוצר, מק״ט שמוביל לפריט שהרדאר מדד, והתמונות של המוכר. בשופיפיי: מוצרים ← ייבוא. בוויקס: מוצרים בחנות ← ייבוא. המספרים שהוזנו נשארים רק במכשיר שלכם.", "The product goes in as a hidden draft, with its cost, a SKU that leads to the item the radar measured, and the seller's photos. Shopify: Products → Import. Wix: Store Products → Import. Your numbers stay on your device.")}</p>
      </div>
    </details>
  );
}
