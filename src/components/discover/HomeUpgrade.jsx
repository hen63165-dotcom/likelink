// The home's upgrade from the owner's prototype (src/lib/v2/homeUpgrade.js): the trust strip, the buyers / merchants
// switch, one collection with tabs and a quick look, and the hottest envelope's timeline. Every product, line and
// number is the site's own (public graph, board, pulse); nothing here is a sample.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Go, PriceLine, ProductCard, SaveButton, useGraph, useL } from "./kit";
import { EditorialProductImage } from "./EditorialImage.jsx";
import { editorialTitle, imageCandidates } from "../../lib/v2/editorial.js";
import { dealLine } from "../../lib/growth/dealTruth.js";
import { isNewOnShelf } from "../../lib/storeShelf.js";
import { productPath } from "../../lib/acquisition.js";
import { collectionTabs, envelopeTimeline, MODE_KEY, modeOf, trustStrip } from "../../lib/v2/homeUpgrade.js";
import { heCount } from "../../lib/publicDiscovery.js";
import "./homeUpgrade.css";

const dm = (d) => (d ? `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}` : "");

/** The visitor's choice of switch, kept on her device only. */
export function useHomeMode() {
  const [mode, setMode] = useState(() => {
    try { return modeOf(window.localStorage.getItem(MODE_KEY)); } catch { return "buyers"; }
  });
  const choose = (m) => {
    const v = modeOf(m);
    setMode(v);
    try { window.localStorage.setItem(MODE_KEY, v); } catch { /* private mode: the choice lasts this visit */ }
  };
  return [mode, choose];
}

/** The black strip at the top: only what is true this morning. */
export function TrustStrip({ pulse, board }) {
  const { L } = useL();
  const items = trustStrip({ pulse, board });
  return <p className="hu-strip">{items.map((t) => L(t.he, t.en)).join(" · ")}</p>;
}

/** Buyers / the radar and merchants: which half of the home opens first. */
export function ModeSwitch({ mode, onChange }) {
  const { L } = useL();
  const opts = [["buyers", L("קונים", "Buyers")], ["merchants", L("רדאר וסוחרים", "Radar & sellers")]];
  return (
    <div className="hu-switch" role="radiogroup" aria-label={L("למי הדף", "Who the page is for")}>
      {opts.map(([id, label]) => (
        <button key={id} type="button" role="radio" aria-checked={mode === id} className={`hu-switch-btn${mode === id ? " is-on" : ""}`} onClick={() => onChange(id)}>{label}</button>
      ))}
    </div>
  );
}

/** A quick look at one product, without leaving the collection. */
function QuickView({ product, onClose }) {
  const { L, lang } = useL();
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return undefined;
    if (typeof d.showModal === "function" && !d.open) d.showModal();
    const close = () => onClose();
    d.addEventListener("close", close);
    return () => d.removeEventListener("close", close);
  }, [onClose]);
  if (!product) return null;
  const title = editorialTitle(product);
  const why = [];
  if (product.deal) why.push(dealLine(product.deal, lang));
  if (isNewOnShelf(product)) why.push(L("נוסף לאתר בשבועיים האחרונים", "Added to the site in the last two weeks"));
  return (
    <dialog ref={ref} className="hu-qv" aria-labelledby="hu-qv-title" onClick={(e) => { if (e.target === ref.current) ref.current.close(); }}>
      <div className="hu-qv-body">
        <button type="button" className="hu-qv-close" onClick={() => ref.current?.close()} aria-label={L("סגירה", "Close")}>×</button>
        <div className="hu-qv-pic"><EditorialProductImage candidates={imageCandidates(product)} alt={title} ratio="3 / 4" cover="plain" /></div>
        <div className="hu-qv-text">
          <h3 id="hu-qv-title" className="hu-qv-title">{title}</h3>
          <PriceLine product={product} large />
          {why.length ? (
            <>
              <p className="hu-qv-why-h">{L("למה זה כאן", "Why it is here")}</p>
              <ul className="hu-qv-why">{why.filter(Boolean).map((w) => <li key={w}>{w}</li>)}</ul>
            </>
          ) : null}
          <div className="hu-qv-actions">
            <Go to={productPath(product.id)} className="hu-qv-go">{L("לפרטים ולקנייה", "Details and buying")}</Go>
            <SaveButton productId={product.id} className="hu-qv-save" />
          </div>
          <p className="hu-qv-fine">{L("#פרסומת · הקנייה בחנות עצמה, בקישור שותפים", "#ad · you buy at the store itself, through an affiliate link")}</p>
        </div>
      </div>
    </dialog>
  );
}

/** One collection with tabs: every product, new in, real deals and each place, in the shop's own order. */
export function Collection() {
  const { L } = useL();
  const graph = useGraph();
  const tabs = useMemo(() => collectionTabs({ products: graph?.products }), [graph?.products]);
  const [tab, setTab] = useState("all");
  const [quick, setQuick] = useState(null);
  if (!graph || !tabs.length) return null;
  const cur = tabs.find((t) => t.id === tab) || tabs[0];
  return (
    <section className="hu-coll" aria-labelledby="hu-coll-title">
      <p className="hu-coll-kicker">{L("קולקציה", "Collection")}</p>
      <h2 id="hu-coll-title" className="hu-coll-title">{L("מוצרים שנבדקו. מחירים שנקראים מהחנות.", "Checked products. Prices read from the store.")}</h2>
      <div className="hu-tabs" role="tablist" aria-label={L("קטגוריות", "Categories")}>
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={t.id === cur.id} className={`hu-tab${t.id === cur.id ? " is-on" : ""}`} onClick={() => setTab(t.id)}>{L(t.he, t.en)}</button>
        ))}
      </div>
      <ul className="hu-grid" role="tabpanel" aria-label={L(cur.he, cur.en)}>
        {cur.items.map((p, i) => (
          <li key={p.id} className="hu-cell">
            <ProductCard product={p} creator={graph.creatorById.get(p.marketerId)} showCreator={false} eager={i < 4} />
            <button type="button" className="hu-quick" onClick={() => setQuick(p)}>{L("תצוגה מהירה", "Quick view")}</button>
          </li>
        ))}
      </ul>
      {cur.count > cur.items.length ? (
        <Go to={cur.to} className="hu-more">{L(`לכל ה־${heCount(cur.count, "products")}`, `See all ${cur.count} products`)}</Go>
      ) : null}
      {quick ? <QuickView product={quick} onClose={() => setQuick(null)} /> : null}
    </section>
  );
}

/** The hottest envelope's timeline: sealed, measured now, opens. Three real stops, nothing drawn between them. */
export function EnvelopeTimeline({ env, measuredOn }) {
  const { L } = useL();
  const stops = envelopeTimeline(env, measuredOn);
  if (!stops) return null;
  const label = (s) => {
    if (s.id === "sealed") return L(`נחתם ב־${dm(s.d)} · נקודת הבסיס`, `Sealed ${s.d} · the base`);
    if (s.id === "now") return L(`${s.dayN ? `יום ${s.dayN} מתוך 14` : "המדידה האחרונה"}${s.d ? ` · נמדד ב־${dm(s.d)}` : ""}`, `${s.dayN ? `Day ${s.dayN} of 14` : "The latest measurement"}${s.d ? ` · measured ${s.d}` : ""}`);
    return L(`נפתח לכולם ב־${dm(s.d)}, פגיעה או החטאה`, `Opens to everyone ${s.d}, hit or miss`);
  };
  return (
    <details className="hu-tl">
      <summary>{L("ציר הזמן של המעטפה", "The envelope's timeline")}</summary>
      <ol className="hu-tl-list">
        {stops.map((s) => (
          <li key={s.id} className={`hu-tl-stop is-${s.id}`}>
            <span className="hu-tl-dot" aria-hidden="true" />
            <span className="hu-tl-label">{label(s)}</span>
            {s.change !== null ? <bdi dir="ltr" className="hu-tl-change">{s.change > 0 ? "+" : ""}{s.change}%</bdi> : null}
          </li>
        ))}
      </ol>
      <p className="hu-tl-fine">{L("השינוי בהזמנות בחנות מאז הנעילה. התוכן חתום עד יום הפתיחה.", "The change in the store's orders since the seal. What is inside stays sealed until it opens.")}</p>
    </details>
  );
}
