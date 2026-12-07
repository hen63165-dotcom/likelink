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
  const { hero } = s;
  return (
    <div className="txh">
      {/* 1. The campaign picture: the newest products' own pictures, and where they lead. */}
      <section className="txh-hero" aria-labelledby="txh-hero-title">
        {hero.tiles.length ? (
          <div className={`txh-hero-pics n${hero.tiles.length}`}>
            {hero.tiles.map((t, i) => (
              <Go key={t.id} to={t.to} className="txh-hero-pic" aria-label={L("לעמוד המוצר", "To the product")}>
                <EditorialProductImage candidates={t.images} alt="" ratio={i === 0 ? "3 / 4" : "1 / 1"} minWidth={240} eager cover="plain" />
              </Go>
            ))}
          </div>
        ) : null}
        <div className="txh-hero-text">
          <h1 id="txh-hero-title" className="txh-hero-title">{hero.kind === "new" ? L("חדש באתר", "New on the site") : L("החנות", "The shop")}</h1>
          <p className="txh-hero-sub">{hero.kind === "new"
            ? L(`${heCount(hero.count, "products")} נוספו לחנות ב־${hero.days} הימים האחרונים, כל אחד עם המחיר בחנות והקישור אליה.`, `${hero.count} products joined the shop in the last ${hero.days} days, each with the store's price and link.`)
            : L(`${heCount(hero.count, "products")} בחנות, כל אחד עם המחיר בחנות והקישור אליה.`, `${hero.count} products in the shop, each with the store's price and link.`)}</p>
          <Go to={hero.to} className="txh-btn">{hero.kind === "new" ? L("לכל החדשים", "See what's new") : L("לכל המוצרים", "See every product")}</Go>
        </div>
      </section>

      {/* 2. The categories, each by its own picture. */}
      {s.places.length ? (
        <section className="txh-sec" aria-labelledby="txh-places">
          <Head id="txh-places" title={L("קטגוריות", "Categories")} to="/products" link={L("לכל המוצרים", "All products")} />
          <ul className="txh-tiles">
            {s.places.map((g, i) => <Tile key={g.id} to={g.to} images={g.images} label={name(g)} count={g.count} eager={i < 3} L={L} />)}
          </ul>
        </section>
      ) : null}

      {/* 2b. The dupes, where a fashion store shows its brands: the look of well-known items, sold under no brand name. */}
      <Dupes id="txh-dupes" dupes={s.dupes.slice(0, 10)} L={L} name={name} />

      {/* 3. What just landed. */}
      <Row id="txh-new" title={L("חדש באתר", "Just landed")} to="/products?only=new" link={L("לכל החדשים", "All new")} products={s.fresh} graph={graph} />

      {/* 4. The jewellery collection, then its kinds. */}
      {s.jewelry ? (
        <section className="txh-sec" aria-labelledby="txh-jewelry">
          <Go to={s.jewelry.to} className="txh-banner" aria-labelledby="txh-jewelry">
            <EditorialProductImage candidates={s.jewelry.images} alt="" ratio="16 / 9" minWidth={300} cover="plain" className="txh-banner-pic" />
            <span className="txh-banner-text">
              <span id="txh-jewelry" className="txh-banner-title">{L("קולקציית תכשיטים", "The jewelry collection")}</span>
              <span className="txh-banner-cta">{L("לכל התכשיטים", "All jewelry")}</span>
            </span>
          </Go>
          <ul className="txh-tiles txh-kinds">
            {s.jewelry.kinds.map((k) => <Tile key={k.id} to={k.to} images={k.images} label={name(k)} ratio="1 / 1" className="is-kind" L={L} />)}
          </ul>
        </section>
      ) : null}

      {/* 5. ON SALE: only a price the radar's own daily record calls a real deal. */}
      <Row id="txh-deals" title={L("מבצעים אמיתיים", "Real deals")} sub={L("מחיר שנמוך לפחות ב־5% מהמחיר הרגיל שהרדאר רושם כל בוקר", "A price at least 5% under the usual price the radar records every morning")} to="/products?only=deal" link={L("לכל המבצעים", "All deals")} products={s.deals} graph={graph} />

      {/* 6. The rest, in the shop's own order. */}
      <Row id="txh-picks" title={L("המומלצים של החנות", "The shop's picks")} sub={L("בסדר של החנות: חדשים, תמונה נקייה ומחיר שנבדק בחנות", "In the shop's order: new, a clean picture and a price checked at the store")} to="/products" link={L("לכל המוצרים", "All products")} products={s.picks} graph={graph} />
      <p className="txh-fine">{L("#פרסומת · כל קישור לחנות הוא קישור שותפים, והמחיר שלכם נשאר אותו מחיר", "#ad · every store link is an affiliate link, and your price stays the same")}</p>
    </div>
  );
}
