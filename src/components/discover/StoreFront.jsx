// The home's storefront in a big fashion store's line (the owner, 6.12, with eleven Terminal X screenshots: a campaign
// picture across the top, the categories as big picture tiles, what just landed, a jewellery collection with its kinds,
// ON SALE). Every picture, count and badge comes from the public graph through src/lib/v2/storeHome.js; the store's own
// card (kit.jsx ProductCard) draws every product, so a product looks the same here and on /products.
import React, { useCallback, useMemo, useState } from "react";
import { Go, ProductCard, useGraph, useL } from "./kit";
import { EditorialProductImage } from "./EditorialImage.jsx";
import { storeHome, trendsFront } from "../../lib/v2/storeHome.js";
import { heCount } from "../../lib/publicDiscovery.js";
import "./storeFront.css";

/** A picture tile that leaves the page when none of its pictures loads at a real size. */
function Tile({ to, images, label, count, ratio = "3 / 4", className = "", eager = false, L }) {
  const [gone, setGone] = useState(false);
  const giveUp = useCallback(() => setGone(true), []);
  if (gone) return null;
  return (
    <li className={`txh-tile ${className}`}>
      <Go to={to} className="txh-tile-link">
        <EditorialProductImage candidates={images} alt="" ratio={ratio} minWidth={200} eager={eager} cover="plain" onGiveUp={giveUp} className="txh-tile-pic" />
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
        <h1 id="txh-trends-title" className="txh-hero-title">{L("טרנדים ודיופים", "Trends & dupes")}</h1>
        <p className="txh-hero-sub">{L("הלוק של פריטים מוכרים מעולם המותגים, מה שנוסף לחנות עכשיו, ומבצעים לפי רישום המחירים של הרדאר.", "The look of well-known items from the brands, what just joined the shop, and deals by the radar's own price record.")}</p>
      </section>
      <Dupes id="txh-dupes" dupes={s.dupes} L={L} name={name} all />
      <Row id="txh-dupe-products" title={L("כל הדיופים בחנות", "Every dupe in the shop")} sub={L(heCount(s.dupeCount, "products"), `${s.dupeCount} products`)} products={s.dupeProducts} graph={graph} />
      <Row id="txh-new" title={L("חדש באתר", "Just landed")} to="/products?only=new" link={L("לכל החדשים", "All new")} products={s.fresh} graph={graph} />
      <Row id="txh-deals" title={L("מבצעים אמיתיים", "Real deals")} sub={L("מחיר שנמוך לפחות ב־5% מהמחיר הרגיל שהרדאר רושם כל בוקר", "A price at least 5% under the usual price the radar records every morning")} to="/products?only=deal" link={L("לכל המבצעים", "All deals")} products={s.deals} graph={graph} />
      {children}
      <p className="txh-fine">{L("#פרסומת · כל קישור לחנות הוא קישור שותפים, והמחיר שלכם נשאר אותו מחיר", "#ad · every store link is an affiliate link, and your price stays the same")}</p>
    </div>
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
            <EditorialProductImage candidates={campaign.images} alt="" ratio="4 / 5" minWidth={320} eager cover="plain" className="txh-campaign-pic" />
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
            <EditorialProductImage candidates={g.images} alt="" ratio="4 / 5" minWidth={300} cover="plain" className="txh-banner-pic" />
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
            {s.places.map((g, i) => <Tile key={g.id} to={g.to} images={g.images} label={name(g)} count={g.count} eager={i < 4} L={L} />)}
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
      <p className="txh-fine">{L("#פרסומת · כל קישור לחנות הוא קישור שותפים, והמחיר שלכם נשאר אותו מחיר", "#ad · every store link is an affiliate link, and your price stays the same")}</p>
    </div>
  );
}
