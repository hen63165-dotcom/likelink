import { StyleFinder } from "./StyleFinder.jsx";
// The home's storefront in a big fashion store's line (the owner, 6.12, with eleven Terminal X screenshots: a campaign
// picture across the top, the categories as big picture tiles, what just landed, a jewellery collection with its kinds,
// ON SALE). Every picture, count and badge comes from the public graph through src/lib/v2/storeHome.js; the store's own
// card (kit.jsx ProductCard) draws every product, so a product looks the same here and on /products.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Go, ProductCard, useGraph, useL } from "./kit";
import { EditorialProductImage } from "./EditorialImage.jsx";
import { storeHome, trendsFront } from "../../lib/v2/storeHome.js";
import { heCount } from "../../lib/publicDiscovery.js";
import { activeSeasons, salePath, seasonName } from "../../lib/saleSeason.js";
import { DupeClock } from "./DupeClock.jsx";
import { StyleEdit } from "./StyleEdit.jsx";
import "./storeFront.css";

/**
 * Pictures that change by themselves, like a short video (the owner, 7.12, Terminal X's tiles): the first picture is
 * the frame's own, the next ones cross-fade in every `interval` ms with a slow zoom. It runs only while the frame is on
 * the screen, starts at its own offset so the tiles never turn together, holds still for "reduce motion", and loads a
 * picture only when its turn comes (the next one is mounted just before). A picture that fails is skipped.
 */
function Rotator({ slides = [], ratio = "4 / 5", minWidth = 240, eager = false, className = "", interval = 4200, offset = 0, onGiveUp = null }) {
  const list = slides.filter((x) => Array.isArray(x) && x.length);
  const [i, setI] = useState(0);
  const [dead, setDead] = useState(() => new Set());
  const box = useRef(null);
  useEffect(() => {
    if (list.length < 2 || typeof window === "undefined") return undefined;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;
    let timer = 0;
    let started = 0;
    let visible = false;
    const tick = () => setI((x) => x + 1);
    const start = () => { if (timer || started) return; started = window.setTimeout(() => { started = 0; tick(); timer = window.setInterval(tick, interval); }, Math.max(800, interval - 600 + offset)); };
    const stop = () => { window.clearTimeout(started); started = 0; window.clearInterval(timer); timer = 0; };
    const io = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); else stop(); }, { threshold: 0.25 }) : null;
    if (io && box.current) io.observe(box.current); else start();
    return () => { stop(); io?.disconnect(); };
  }, [list.length, interval, offset]);
  const alive = list.map((_, k) => k).filter((k) => !dead.has(k));
  if (!alive.length) return null;
  const cur = alive[i % alive.length];
  const nxt = alive[(i + 1) % alive.length];
  const drop = (k) => setDead((d) => { const n = new Set(d); n.add(k); if (n.size >= list.length && onGiveUp) onGiveUp(); return n; });
  return (
    <span ref={box} className={`txh-rot ${className}`} style={{ aspectRatio: ratio }}>
      {list.map((cands, k) => (k === cur || k === nxt) && !dead.has(k) ? (
        <span key={k} className={`txh-rot-slide${k === cur ? " is-on" : ""}`} aria-hidden={k === cur ? undefined : "true"}>
          <EditorialProductImage candidates={cands} alt="" ratio={ratio} minWidth={minWidth} eager={eager && k === 0} cover="plain" onGiveUp={() => drop(k)} />
        </span>
      ) : null)}
    </span>
  );
}

/** A picture tile that leaves the page when none of its pictures loads at a real size. */
function Tile({ to, images, slides = null, label, count, ratio = "3 / 4", className = "", eager = false, offset = 0, L }) {
  const [gone, setGone] = useState(false);
  const giveUp = useCallback(() => setGone(true), []);
  if (gone) return null;
  return (
    <li className={`txh-tile ${className}`}>
      <Go to={to} className="txh-tile-link">
        {slides && slides.length > 1
          ? <Rotator slides={slides} ratio={ratio} minWidth={200} eager={eager} offset={offset} interval={5200} onGiveUp={giveUp} className="txh-tile-pic" />
          : <EditorialProductImage candidates={images} alt="" ratio={ratio} minWidth={200} eager={eager} cover="plain" onGiveUp={giveUp} className="txh-tile-pic" />}
        <span className="txh-tile-label">{label}</span>
        {count ? <span className="txh-tile-count">{L(heCount(count, "products"), `${count} products`)}</span> : null}
      </Go>
    </li>
  );
}

function Head({ id, title, sub, to, link }) {
  return (
    <div className="txh-head">
      <div>
        <h2 id={id} className="txh-title">{title}</h2>
        {sub ? <p className="txh-sub">{sub}</p> : null}
      </div>
      {to ? <Go to={to} className="txh-more">{link}</Go> : null}
    </div>
  );
}

function Row({ id, title, sub, to, link, products, graph }) {
  if (!products.length) return null;
  return (
    <section className="txh-sec" aria-labelledby={id}>
      <Head id={id} title={title} sub={sub} to={to} link={link} />
      <ul className="txh-row">
        {products.map((p) => (
          <li key={p.id}><ProductCard product={p} creator={graph.creatorById.get(p.marketerId)} showCreator={false} /></li>
        ))}
      </ul>
    </section>
  );
}

const DUPES_SUB = ["הלוק של פריטים מוכרים מעולם המותגים, במחיר של החנות", "The look of well-known items from the brands, at the shop's price"];

function Dupes({ id, dupes, L, name, all = false }) {
  if (!dupes.length) return null;
  return (
    <section className="txh-sec" aria-labelledby={id}>
      <Head id={id} title={L("דיופים", "Dupes")} sub={L(...DUPES_SUB)} to={all ? null : "/trends"} link={L("לכל הדיופים", "All dupes")} />
      <ul className="txh-tiles txh-dupes">
        {dupes.map((d, i) => <Tile key={d.id} to={d.to} images={d.images} label={name(d)} count={d.count} eager={all && i < 4} L={L} />)}
      </ul>
    </section>
  );
}

/** The trends page in the store's line: the dupes, the products that carry them, what just landed, the real deals. */
export function TrendsFront({ children = null }) {
  const { L, lang } = useL();
  const graph = useGraph();
  const s = useMemo(() => trendsFront({ products: graph?.products }), [graph?.products]);
  if (!graph) return null;
  const name = (x) => (lang === "he" ? x.he : x.en);
  return (
    <div className="txh">
      <section className="txh-sec txh-page-head" aria-labelledby="txh-trends-title">
        <p className="txh-kicker"><Go to="/">{L("דף הבית", "Home")}</Go> / {L("טרנדים", "Trends")}</p>
        <h1 id="txh-trends-title" className="txh-hero-title">{L("לגלות, לבחור חכם.", "Discover. Choose well.")}</h1>
        <p className="txh-hero-sub">{L("בחירות עם ראיות מהיום, פריטים מהחנות ומבצעים לפי היסטוריית המחירים. מה שאומת כטרנד יומי מופיע במדור הבחירות.", "Today’s evidence-backed picks, shop finds and deals based on price history. Verified daily trends appear in the Daily Edit.")}</p>
      </section>
      <StyleFinder graph={graph} />
      <StyleEdit graph={graph} id="style-edit-trends" max={12} more={false} fullCatalog />
      <DupeClock />
      <Dupes id="txh-dupes" dupes={s.dupes} L={L} name={name} all />
      <Row id="txh-dupe-products" title={L("כל הדיופים בחנות", "Every dupe in the shop")} sub={L(heCount(s.dupeCount, "products"), `${s.dupeCount} products`)} products={s.dupeProducts} graph={graph} />
      <Row id="txh-new" title={L("חדש באתר", "Just landed")} to="/products?only=new" link={L("לכל החדשים", "All new")} products={s.fresh} graph={graph} />
      <Row id="txh-deals" title={L("מבצעים אמיתיים", "Real deals")} sub={L("מחיר שנמוך לפחות ב־5% מהמחיר הרגיל שהרדאר רושם כל בוקר", "A price at least 5% under the usual price the radar records every morning")} to="/products?only=deal" link={L("לכל המבצעים", "All deals")} products={s.deals} graph={graph} />
      {children}
      <p className="txh-fine">{L("#פרסומת · כל קישור לחנות הוא קישור שותפים, והמחיר שלכם נשאר אותו מחיר", "#ad · every store link is an affiliate link, and your price stays the same")}</p>
    </div>
  );
}

/** 👀 The watch list's band (watch.jsx): one plain promise and the way in. */
function WatchBand() {
  const { L } = useL();
  return (
    <section className="txh-sec txh-watch" aria-labelledby="txh-watch-title">
      <h2 id="txh-watch-title">{L("מבצע אמיתי או מזויף?", "A real deal or a fake one?")}</h2>
      <p>{L("תפסיקי ליפול על מבצעים מזויפים. הרדאר רושם כל בוקר את המחיר האמיתי, וחותם אותו כך שאי אפשר לשנות אותו. הוסיפי מוצר למעקב, והטלפון שלך יקבל הודעה ברגע שהמחיר יורד באמת.", "Stop falling for fake sales. The radar records the real price every morning and seals it so it cannot change. Follow a product and your phone hears the moment its price really drops.")}</p>
      <Go to="/watch" className="txh-watch-btn">{L("לרשימת המעקב שלי", "My watch list")}</Go>
      {activeSeasons().filter((x) => x.report).map((x) => (
        <Go key={x.id} to={salePath(x.id)} className="txh-watch-btn txh-watch-season">{L(`הדוח לפני ${seasonName(x, "he")}`, `The report before ${seasonName(x, "en")}`)}</Go>
      ))}
    </section>
  );
}

export function StoreFront() {
  const { L, lang } = useL();
  const graph = useGraph();
  const s = useMemo(() => storeHome({ products: graph?.products }), [graph?.products]);
  if (!graph || !s.count) return null;
  const name = (x) => (lang === "he" ? x.he : x.en);
  const { hero, campaign, strip } = s;
  const heroTitle = hero.kind === "new" ? L("חדש באתר", "New in") : L("החנות", "The shop");
  const heroLine = hero.kind === "new"
    ? L(`${heCount(hero.count, "products")} נוספו ב־${hero.days} הימים האחרונים`, `${hero.count} products joined in the last ${hero.days} days`)
    : L(`${heCount(hero.count, "products")} בחנות`, `${hero.count} products in the shop`);
  if (s.small) {
    // A small shop: one line of what the shop is, then every product once, in one grid (storeHome.js SMALL_SHOP).
    return (
      <div className="txh">
        {strip ? (
          <Go to={strip.to} className="txh-strip">
            <span className="txh-strip-big">{L(`עד ${strip.pct}% מתחת למחיר הרגיל`, `Up to ${strip.pct}% under the usual price`)}</span>
            <span className="txh-strip-small">{L(`${heCount(strip.count, "products")} במבצע אמיתי לפי רישום המחירים היומי של הרדאר`, `${strip.count} products on a real deal by the radar's daily price record`)}</span>
          </Go>
        ) : null}
        {/* Terminal X's line under the header: one plain promise of how buying works, then the heading and the grid. */}
        <p className="txh-small-promise">{L("קונים ישר מהחנות · בלי הרשמה · המחיר נבדק בחנות", "Buy straight from the store · no sign-up · the price checked at the store")}</p>
        <section className="txh-sec txh-small-head" aria-labelledby="txh-hero-title">
          <h1 id="txh-hero-title" className="txh-small-title">{L("כל המוצרים", "Every product")}</h1>
          <p className="txh-small-sub">{L(`${heCount(s.count, "products")} שעברו את הבדיקות של הרדאר`, `${s.count} products that passed the radar's checks`)}</p>
        </section>
        <section className="txh-sec" aria-label={L("כל המוצרים", "Every product")}>
          <ul className="txh-small-grid">
            {s.picks.map((p, i) => (
              <li key={p.id}><ProductCard product={p} creator={graph.creatorById.get(p.marketerId)} showCreator={false} eager={i < 4} /></li>
            ))}
          </ul>
        </section>
        <WatchBand />
        <p className="txh-fine">{L("#פרסומת · כל קישור לחנות הוא קישור שותפים, והמחיר שלכם נשאר אותו מחיר", "#ad · every store link is an affiliate link, and your price stays the same")}</p>
      </div>
    );
  }
  return (
    <div className="txh">
      {/* 0. The strip under the header (a big store's promo bar): only what the records say today. */}
      {strip ? (
        <Go to={strip.to} className="txh-strip">
          {strip.kind === "deal" ? (
            <>
              <span className="txh-strip-big">{L(`עד ${strip.pct}% מתחת למחיר הרגיל`, `Up to ${strip.pct}% under the usual price`)}</span>
              <span className="txh-strip-small">{L(`${heCount(strip.count, "products")} במבצע אמיתי לפי רישום המחירים היומי של הרדאר`, `${strip.count} products on a real deal by the radar's daily price record`)}</span>
            </>
          ) : (
            <>
              <span className="txh-strip-big">{L("חדש באתר", "New in")}</span>
              <span className="txh-strip-small">{L(`${heCount(strip.count, "products")} נוספו ב־${strip.days} הימים האחרונים · קונים ישר מהחנות, בלי הרשמה`, `${strip.count} products added in the last ${strip.days} days · buy straight from the store, no sign-up`)}</span>
            </>
          )}
        </Go>
      ) : null}

      {/* 1. One campaign picture across the page, its words on the picture (Terminal X's WINTER COLLECTION). */}
      <section className="txh-campaign-wrap" aria-labelledby="txh-hero-title">
        {campaign ? (
          <Go to={hero.to} className="txh-campaign">
            <Rotator slides={campaign.slides || [campaign.images]} ratio="4 / 5" minWidth={320} eager interval={4200} className="txh-campaign-pic" />
            <span className="txh-campaign-text">
              <h1 id="txh-hero-title" className="txh-campaign-title">{heroTitle}</h1>
              <span className="txh-campaign-line">{heroLine}</span>
              <span className="txh-campaign-cta">{hero.kind === "new" ? L("לכל החדשים", "See what's new") : L("לכל המוצרים", "See every product")}</span>
            </span>
          </Go>
        ) : (
          <div className="txh-hero-text"><p id="txh-hero-title" className="txh-hero-title">{heroTitle}</p><p className="txh-hero-sub">{heroLine}</p></div>
        )}
      </section>

      {/* 2. Full-width banners of the places that hold the most (MANGO / WINTER SALE in their line). */}
      {s.banners.map((g) => (
        <section key={g.id} className="txh-sec txh-banner-sec" aria-labelledby={`txh-b-${g.id}`}>
          <Go to={g.to} className="txh-banner txh-banner-big">
            <Rotator slides={g.slides || [g.images]} ratio="4 / 5" minWidth={300} interval={4600} offset={900} className="txh-banner-pic" />
            <span className="txh-banner-text is-center">
              <span id={`txh-b-${g.id}`} className="txh-banner-title">{name(g)}</span>
              <span className="txh-banner-count">{L(heCount(g.count, "products"), `${g.count} products`)}</span>
              <span className="txh-banner-cta">{L("לקולקציה", "Shop the collection")}</span>
            </span>
          </Go>
        </section>
      ))}

      {/* 3. The categories, a grid of picture tiles with the name under each (BEST CATEGORIES). */}
      {s.places.length ? (
        <section className="txh-sec" aria-labelledby="txh-places">
          <Head id="txh-places" title={L("קטגוריות", "Categories")} to="/products" link={L("לכל המוצרים", "All products")} />
          <ul className="txh-tiles txh-grid2">
            {s.places.map((g, i) => <Tile key={g.id} to={g.to} images={g.images} slides={g.slides} label={name(g)} count={g.count} eager={i < 4} offset={i * 1300} L={L} />)}
          </ul>
        </section>
      ) : null}

      {/* 4. The dupes as big tiles with the look's name on the picture, where a fashion store shows its brands. */}
      {s.dupes.length ? (
        <section className="txh-sec" aria-labelledby="txh-dupes">
          <Head id="txh-dupes" title={L("דיופים", "Dupes")} sub={L(...DUPES_SUB)} to="/trends" link={L("לכל הדיופים", "All dupes")} />
          <ul className="txh-overlay-grid">
            {s.dupes.slice(0, 6).map((d) => (
              <li key={d.id}>
                <Go to={d.to} className="txh-overlay">
                  <EditorialProductImage candidates={d.images} alt="" ratio="3 / 4" minWidth={200} cover="plain" className="txh-overlay-pic" />
                  <span className="txh-overlay-label">{name(d)}</span>
                </Go>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* 3. What just landed. */}
      <Row id="txh-new" title={L("חדש באתר", "Just landed")} to="/products?only=new" link={L("לכל החדשים", "All new")} products={s.fresh} graph={graph} />

      {/* 5. ON SALE: only a price the radar's own daily record calls a real deal. */}
      <Row id="txh-deals" title={L("מבצעים אמיתיים", "Real deals")} sub={L("מחיר שנמוך לפחות ב־5% מהמחיר הרגיל שהרדאר רושם כל בוקר", "A price at least 5% under the usual price the radar records every morning")} to="/products?only=deal" link={L("לכל המבצעים", "All deals")} products={s.deals} graph={graph} />

      {/* 6. The rest, in the shop's own order. */}
      <Row id="txh-picks" title={L("המומלצים של החנות", "The shop's picks")} sub={L("בסדר של החנות: חדשים, תמונה נקייה ומחיר שנבדק בחנות", "In the shop's order: new, a clean picture and a price checked at the store")} to="/products" link={L("לכל המוצרים", "All products")} products={s.picks} graph={graph} />
      <WatchBand />
      <p className="txh-fine">{L("#פרסומת · כל קישור לחנות הוא קישור שותפים, והמחיר שלכם נשאר אותו מחיר", "#ad · every store link is an affiliate link, and your price stays the same")}</p>
    </div>
  );
}
