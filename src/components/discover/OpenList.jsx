// 🟢 The morning's open list (src/lib/growth/openListView.js). Read once a visit from GitHub Pages; a list that
// cannot be read shows nothing (the page around it stays as it was).
import React, { useEffect, useState } from "react";
import { Img, Go, useL } from "./kit";
import { OPEN_LIST_URL, cardFacts, cleanOpenList, openHeadline, outcomeLine } from "../../lib/growth/openListView.js";

let cache = null;
export function useOpenList() {
  const [list, setList] = useState(cache);
  useEffect(() => {
    if (cache) return undefined;
    let live = true;
    fetch(OPEN_LIST_URL, { headers: { accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : null)).then((j) => { cache = cleanOpenList(j); if (live) setList(cache); })
      .catch(() => {});
    return () => { live = false; };
  }, []);
  return list;
}

const itemPage = (id) => `https://www.aliexpress.com/item/${id}.html`;

export function OpenList() {
  const list = useOpenList();
  const { L, lang } = useL();
  const [niche, setNiche] = useState("all");
  if (!list) return null;
  const h = openHeadline(list, lang);
  const niches = [...new Set(list.open.map((o) => o.niche))];
  const titleOf = (o) => lang === "en" ? (o.titleEn && !/[\u0590-\u05ff]/u.test(o.titleEn) ? o.titleEn : `Listing ${o.id}`) : o.title;
  const nicheEn = { home: "Home", gadgets: "Gadgets", kids: "Kids", style: "Style", more: "More" };
  const shown = list.open.filter((o) => niche === "all" || o.niche === niche);
  return (
    <section id="open-list" className="lx-wrap mt-8" aria-labelledby="open-list-h" style={{ scrollMarginTop: 80 }}>
      <div className="lx-card p-4 md:p-6" style={{ boxShadow: "none", border: "1px solid var(--lx-line)" }}>
        <p className="lx-kicker">{L("רשימת הבוקר של הרדאר", "Radar morning list")}</p>
        <h2 id="open-list-h" className="mt-2 text-[20px] font-extrabold leading-8 md:text-[24px]">{h.work}</h2>
        <p className="mt-1 text-[16px] font-bold">{h.now}</p>
        {!list.open.length && (
          <div className="mt-3 flex flex-wrap gap-3">
            <a className="lx-btn lx-btn-ink" href={lang === "en" ? "/deal-check?lang=en" : "/deal-check?lang=he"}>{L("בדיקת מוצר מאליאקספרס", "Check an AliExpress product")}</a>
            <a className="lx-btn" href={lang === "en" ? "/radar-data?lang=en" : "/radar-data?lang=he"}>{L("תוצאות של בחירות קודמות", "Review past picks")}</a>
          </div>
        )}
        {niches.length > 1 ? (
          <div role="group" aria-label={L("נישה", "Niche")} className="mt-3 flex flex-wrap gap-2">
            {[["all", L("הכל", "All")], ...niches.map((k) => [k, L(list.niches[k] || "עוד", nicheEn[k] || "More")])].map(([k, label]) => (
              <button key={k} type="button" aria-pressed={niche === k} onClick={() => setNiche(k)} className="lx-chip !min-h-[36px] !text-[13px]" style={niche === k ? { background: "#09090b", color: "#fff" } : undefined}>{label}</button>
            ))}
          </div>
        ) : null}
        {shown.length ? (
          <>
            <p className="lx-mute mt-3 text-[12.5px]">{L("#פרסומת · קישור שותפים. המספרים נמדדו הבוקר באליאקספרס. המרווח הוא לפני פרסום ומשלוח.", "Affiliate links. The figures were measured on AliExpress this morning. Margin excludes ads and shipping.")}</p>
            <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {shown.map((o) => (
                <li key={o.id} className="grid grid-cols-[96px_1fr] gap-3 rounded-2xl p-3" style={{ border: "1px solid var(--lx-line)" }}>
                  <Img src={o.image} alt={titleOf(o)} style={{ width: 96, height: 96, objectFit: "cover", borderRadius: 12 }} />
                  <div className="min-w-0">
                    <p className="text-[14px] font-bold leading-6" style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{titleOf(o)}</p>
                    <ul className="mt-1 grid gap-0.5 text-[12.5px] leading-5">{cardFacts(o, lang).map((f) => <li key={f}>{f}</li>)}</ul>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Go to={`/magic?u=${encodeURIComponent(itemPage(o.id))}`} className="lx-btn lx-btn-ghost !min-h-[36px] !text-[13px]">{L("בדיקה מלאה", "Full check")}</Go>
                      <a href={o.link} target="_blank" rel="sponsored noopener" className="lx-btn lx-btn-ink !min-h-[36px] !text-[13px]">{L("לחנות ↗", "Shop ↗")}</a>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </>
        ) : null}
        {list.outcomes.length ? (
          <details className="mt-4">
            <summary className="cursor-pointer text-[14px] font-bold">{L("מה קרה לרשימות של השבוע שעבר", "What happened to last week’s lists")}</summary>
            <ul className="mt-2 grid gap-2 text-[13px] leading-6">
              {list.outcomes.map((x) => (
                <li key={x.d}>
                  <strong>{outcomeLine(x, list.grewPct, lang)}</strong>
                  <ul className="lx-mute">{x.rows.map((r, i) => <li key={i}>{r.title}: {r.unread ? L("הקריאה בדרך", "Reading pending") : L(`${r.from} ← ${r.to} הזמנות (${r.pct > 0 ? "+" : ""}${r.pct}%)`, `${r.from} → ${r.to} orders (${r.pct > 0 ? "+" : ""}${r.pct}%)`)}</li>)}</ul>
                </li>
              ))}
            </ul>
          </details>
        ) : <p className="lx-mute mt-3 text-[12.5px]">{L(`כל רשימה נבדקת שוב אחרי ${list.days} ימים, והתוצאה מופיעה כאן, גם כשמוצר נעצר.`, `Each list is checked again after ${list.days} days, including misses.`)}</p>}
      </div>
    </section>
  );
}
