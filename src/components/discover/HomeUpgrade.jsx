// The home's upgrade from the owner's prototype (src/lib/v2/homeUpgrade.js): the trust strip, the buyers / merchants
// switch, one collection with tabs and a quick-view drawer, and the hottest envelope's timeline. Every product, line and
// number is the site's own (public graph, board, pulse); nothing here is a sample.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { cardKind, Go, PriceLine, SaveButton, useGraph, useL } from "./kit";
import { EditorialProductImage } from "./EditorialImage.jsx";
import { Eye } from "lucide-react";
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
  return (
    <div className="hu-strip">
      <div className="hu-strip-in">
        <span className="hu-strip-dot" aria-hidden="true" />
        <span>{items.map((t) => L(t.he, t.en)).join(" · ")}</span>
      </div>
    </div>
  );
}

/** Buyers / the radar and merchants: which half of the home opens first. */
export function ModeSwitch({ mode, onChange }) {
  const { L } = useL();
  const opts = [["buyers", L("קונים", "Buyers")], ["merchants", L("רדאר וסוחרים", "Radar & sellers")]];
  return (
    <div className="hu-switch" role="radiogroup" aria-label={L("למי הדף", "Who the page is for")}>
      {opts.map(([id, label]) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={mode === id}
          className={`hu-switch-btn${mode === id ? " is-on" : ""}`}
          onClick={() => onChange(id)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** Quick-view drawer (bottom sheet on mobile, left side drawer on desktop). */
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
    <dialog
      ref={ref}
      className="hu-qv"
      aria-labelledby="hu-qv-title"
      onClick={(e) => { if (e.target === ref.current) ref.current.close(); }}
    >
      <div className="hu-qv-head">
        <span className="hu-qv-kicker">{L("הצצה מהירה", "Quick look")}</span>
        <button type="button" className="hu-qv-close" onClick={() => ref.current?.close()} aria-label={L("סגירה", "Close")}>✕</button>
      </div>
      <div className="hu-qv-body">
        <div>
          <div className="hu-qv-pic">
            <EditorialProductImage candidates={imageCandidates(product)} alt={title} ratio="1 / 1" cover="plain" />
          </div>
          {(product.deal || isNewOnShelf(product)) ? (
            <div className="hu-qv-badges">
              <span className={`hu-qv-badge${product.deal ? " is-ok" : ""}`}>
                {product.deal ? L("● מבצע אמיתי לפי רישום הרדאר", "● Verified radar deal") : L("✓ חדש באתר", "✓ New in")}
              </span>
            </div>
          ) : null}
          <h3 id="hu-qv-title" className="hu-qv-title">{title}</h3>
          <div className="hu-qv-price"><PriceLine product={product} large /></div>
          {why.length ? (
            <div className="hu-qv-why-box">
              <p className="hu-qv-why-h">{L("למה זה כאן", "Why it is here")}</p>
              <ul className="hu-qv-why">{why.filter(Boolean).map((w) => <li key={w}>{w}</li>)}</ul>
            </div>
          ) : null}
        </div>
        <div className="hu-qv-actions">
          <Go to={productPath(product.id)} className="hu-qv-go">{L("לפרטים ולקנייה ↗", "Details and buying ↗")}</Go>
          <SaveButton productId={product.id} className="hu-qv-save" />
          <p className="hu-qv-fine">{L("#פרסומת · קישור שותפים — המחיר עבורכם נשאר זהה", "#ad · affiliate link — your price stays the same")}</p>
        </div>
      </div>
    </dialog>
  );
}

/** One collection with tabs: every product, new in, real deals and each category, in the shop's own order. */
export function Collection({ onHowRadar = null, sub = false }) {
  const { L } = useL();
  const graph = useGraph();
  const tabs = useMemo(() => collectionTabs({ products: graph?.products }), [graph?.products]);
  const [tab, setTab] = useState("all");
  const [quick, setQuick] = useState(null);

  if (!graph || !tabs.length) return null;
  const cur = tabs.find((t) => t.id === tab) || tabs[0];

  return (
    <section className="hu-shop" aria-labelledby="hu-coll-title">
      {/* Minimalist Editorial Hero */}
      <div className="hu-hero">
        <div className="hu-hero-in">
          <div className="hu-hero-copy">
            {/* Under the storefront (whose campaign title is the page's h1) this title is an h2. */}
            {sub ? (
              <h2 id="hu-coll-title" className="hu-coll-title">
                {L("מוצרים שנבדקו. מחירים שנקראים מהחנות.", "Checked products. Prices read from the store.")}
              </h2>
            ) : (
              <h1 id="hu-coll-title" className="hu-coll-title">
                {L("מוצרים שנבדקו. מחירים שנקראים מהחנות.", "Checked products. Prices read from the store.")}
              </h1>
            )}
            <p className="hu-coll-sub">
              {L("קונים ישר מהחנות · בלי הרשמה · המחיר נבדק כל בוקר", "Buy straight from the store · no sign-up · checked every morning")}
            </p>
          </div>
          {onHowRadar ? (
            <button type="button" className="hu-hero-cta" onClick={onHowRadar}>
              {L("איך הרדאר בוחר אותם? ←", "How does the radar pick them? ←")}
            </button>
          ) : null}
        </div>
      </div>

      {/* Category Filter Pills & 2/4-Col Product Grid */}
      <div className="hu-coll">
        <div className="hu-tabs" role="tablist" aria-label={L("קטגוריות", "Categories")}>
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={t.id === cur.id}
              className={`hu-tab${t.id === cur.id ? " is-on" : ""}`}
              onClick={() => setTab(t.id)}
            >
              {L(t.he, t.en)}
            </button>
          ))}
        </div>

        <ul className="hu-grid" role="tabpanel" aria-label={L(cur.he, cur.en)}>
          {cur.items.map((p, i) => {
            const title = editorialTitle(p);
            const isDeal = Boolean(p.deal);
            const isNew = !isDeal && isNewOnShelf(p);
            // The grey line under the picture names the kind of thing (the status lives in the pill on the picture).
            const kind = cardKind(p);
            const kicker = kind && kind.he !== title ? L(kind.he, kind.en) : L(cur.he, cur.en);

            return (
              <li key={p.id} className="hu-cell">
                <article className="hu-card">
                  <div className="hu-card-media">
                    <button
                      type="button"
                      className="hu-card-imgbtn"
                      onClick={() => setQuick(p)}
                      aria-label={L(`תצוגה מהירה: ${title}`, `Quick view: ${title}`)}
                    >
                      <EditorialProductImage
                        candidates={imageCandidates(p)}
                        alt={title}
                        ratio="1 / 1"
                        minWidth={200}
                        eager={i < 4}
                        cover="plain"
                      />
                    </button>
                    {/* A status pill only from the data: a real deal by the radar's price record, or new on the site. */}
                    {isDeal || isNew ? (
                      <span className={`hu-card-pill${isDeal ? " is-deal" : ""}`}>
                        <span className="hu-card-pill-dot" aria-hidden="true" />
                        {isDeal ? L("מבצע אמיתי", "Real deal") : L("חדש באתר", "New in")}
                      </span>
                    ) : null}
                    <div className="hu-card-fabs">
                      <SaveButton productId={p.id} className="hu-card-save" />
                      <button type="button" className="hu-card-eye" onClick={() => setQuick(p)} aria-label={L(`הצצה מהירה: ${title}`, `Quick look: ${title}`)}>
                        <Eye size={17} strokeWidth={1.8} aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="hu-card-body" onClick={() => setQuick(p)}>
                    <div className="hu-card-kicker">{kicker}</div>
                    <h3 className="hu-card-title">{title}</h3>
                    <div className="hu-card-price"><PriceLine product={p} /></div>
                  </div>
                </article>
              </li>
            );
          })}
        </ul>

        {cur.count > cur.items.length ? (
          <div className="hu-more-wrap">
            <Go to={cur.to} className="hu-more">
              {L(`לכל ה־${heCount(cur.count, "products")} ←`, `See all ${cur.count} products ←`)}
            </Go>
          </div>
        ) : null}
      </div>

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
      <summary>{L("ציר הזמן המלא של המעטפה ←", "Full envelope timeline ←")}</summary>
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
