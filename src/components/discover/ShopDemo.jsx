// The buyers' half of the home in the line of the owner's demo (likelink-demo.html, 9.12): a quiet editorial band,
// one row of category pills, and every product in a 2-column (phone) / 4-column (desktop) grid of the store's own
// cards. Every product, picture, name and price is the site's own; the demo's sample products, numbers and sentences
// are never shown. The pills filter in place; the cards keep their own link to the product page and store.
import React, { useMemo, useState } from "react";
import { Go, ProductCard, useGraph, useL } from "./kit";
import { CATEGORY_GROUPS, groupOf } from "../../lib/v2/editorial.js";
import { rankTrending, showcaseReady } from "../../lib/v2/trendRank.js";
import { picturesOf } from "../../lib/v2/storeHome.js";
import "./demoLook.css";

const PAGE = 24;

export function ShopDemo({ onRadar }) {
  const { L } = useL();
  const graph = useGraph();
  const [group, setGroup] = useState("all");
  const [shown, setShown] = useState(PAGE);
  const all = useMemo(() => {
    const list = (graph?.products || []).filter((p) => p?.id && showcaseReady(p) && picturesOf(p).length);
    return rankTrending(list).map((p) => ({ p, g: groupOf(p) }));
  }, [graph?.products]);
  if (!graph || !all.length) return null;
  const pills = CATEGORY_GROUPS.filter((g) => g.id === "all" || all.some((x) => x.g === g.id));
  const list = group === "all" ? all : all.filter((x) => x.g === group);
  return (
    <div className="dl-shop">
      <section className="dl-hero" aria-labelledby="dl-shop-title">
        <div className="dl-wrap dl-hero-row">
          <p className="dl-eyebrow" dir="ltr">DIRECT FROM THE STORE · PRICES CHECKED</p>
          <h1 id="dl-shop-title" className="dl-hero-h">{L("החנות של LikeLink", "The LikeLink shop")}</h1>
          <p className="dl-hero-sub">{L("קונים ישר מהחנות, בלי הרשמה. המחיר נבדק בחנות.", "Buy straight from the store, no sign-up. The price is checked at the store.")}</p>
          <button type="button" className="dl-btn-line" onClick={onRadar}>{L("איך עובד הרדאר ←", "How the radar works ←")}</button>
        </div>
      </section>
      <div className="dl-wrap dl-shop-body">
        <div className="dl-pills" role="tablist" aria-label={L("קטגוריות", "Categories")}>
          {pills.map((g) => (
            <button key={g.id} type="button" role="tab" aria-selected={group === g.id} className={`dl-pill${group === g.id ? " is-on" : ""}`} onClick={() => { setGroup(g.id); setShown(PAGE); }}>
              {L(g.he, g.en)}{g.id === "all" ? <span className="dl-pill-n"> ({all.length})</span> : null}
            </button>
          ))}
        </div>
        <ul className="dl-grid">
          {list.slice(0, shown).map(({ p }, i) => (
            <li key={p.id}><ProductCard product={p} creator={graph.creatorById.get(p.marketerId)} showCreator={false} ratio="4 / 3" eager={i < 4} /></li>
          ))}
        </ul>
        {list.length > shown ? (
          <div className="dl-more"><button type="button" className="dl-btn-line" onClick={() => setShown((n) => n + PAGE)}>{L("עוד מוצרים", "More products")}</button></div>
        ) : null}
        <p className="dl-fine">{L("#פרסומת · כל קישור לחנות הוא קישור שותפים, והמחיר שלכם נשאר אותו מחיר", "#ad · every store link is an affiliate link, and your price stays the same")} · <Go to="/products">{L("לכל המוצרים", "All products")}</Go></p>
      </div>
    </div>
  );
}
