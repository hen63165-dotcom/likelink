// 🏷️ The home's first screen: the problem the radar measured this morning (how many "sales" only undid an earlier
// raise) and, in the same place, the answer for one's own product: paste a link → the magic button's check against
// the radar's own sealed price record, or follow it with a phone alert. Every number is the record's
// (src/lib/growth/saleReport.js, /radar/prices/index.json); with no tally the band stays away.
import { useEffect, useState } from "react";
import { Go, useL } from "./kit";
import { PRICES_HOME } from "../../lib/growth/realDeal.js";
import { saleReport, saleTruthHero } from "../../lib/growth/saleReport.js";
import { activeSeasons, salePath } from "../../lib/saleSeason.js";

export function SaleTruth() {
  const { L } = useL();
  const [hero, setHero] = useState(null);
  const [link, setLink] = useState("");
  useEffect(() => {
    let live = true;
    fetch(`${PRICES_HOME}/index.json`).then((x) => (x.ok ? x.json() : null)).catch(() => null)
      .then((j) => { if (live) setHero(saleTruthHero(saleReport(j))); });
    return () => { live = false; };
  }, []);
  if (!hero) return null;
  const season = activeSeasons().find((x) => x.report);
  const check = (e) => {
    e.preventDefault();
    const u = link.trim();
    if (!u) return;
    window.location.assign(`/magic?u=${encodeURIComponent(u)}`);
  };
  return (
    <section className="st-band" dir="rtl" aria-labelledby="st-title">
      <p className="st-big" id="st-title">{hero.big}</p>
      <p className="st-line">{hero.line} {hero.real}</p>
      <form className="st-form" onSubmit={check}>
        <label htmlFor="st-link" className="st-label">{L("המוצר שלך במבצע אמיתי? הדביקי קישור מאליאקספרס", "Is your product's sale real? Paste an AliExpress link")}</label>
        <div className="st-row">
          <input id="st-link" type="url" inputMode="url" placeholder="https://www.aliexpress.com/item/…" value={link} onChange={(e) => setLink(e.target.value)} />
          <button type="submit" disabled={!link.trim()}>{L("בדיקה", "Check")}</button>
        </div>
      </form>
      <p className="st-foot">
        <span>{hero.proof}</span>
        <Go to={season ? salePath(season.id) : "/watch"}>{season ? L("הדוח המלא", "The full report") : L("מעקב מחיר עם התראה", "Price watch with an alert")}</Go>
        <Go to="/watch">{L("התראה לטלפון כשהמחיר יורד באמת", "A phone alert when the price really drops")}</Go>
      </p>
    </section>
  );
}
