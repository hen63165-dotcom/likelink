// 📊 The radar page's first screen and its signals explorer, for sellers, brands and importers (the owner,
// 2.12: "every card clickable with a clear sign, a drawer with why it was flagged, the full numbers, examples
// and the Bitcoin badge; filters, sort and search; one language per page; the source named exactly").
// Display only: every number comes from the board the morning run sealed (src/lib/radar/signals.js reads
// it; the frozen engine is imported read only).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, Bitcoin, ChevronDown, Compass, ExternalLink, Lock, Radar, Scale, Search, ShieldCheck, X } from "lucide-react";
import {
  GATE_LABELS, MARKET_LABELS, STAGE_LABELS, dayLabel, filterSignals, indexLines, kindsOf, kpisOf, pct,
  countryEvidence, listingHistory, marketSnapshot, sealLine, sealOf, signalsOf, sourcesOf, whyOf,
} from "../../lib/radar/signals.js";
import { Go, useL } from "./kit";
import { SUPPLY, SUPPLY_CALL } from "../../lib/growth/supplyGap.js";
import { DealCompass } from "./DealCompass.jsx";
import { MerchantUnit } from "./MerchantUnit.jsx";
import { StorePack } from "./StorePack.jsx";
import "./radarSignals.css";

const PAGE = 24;
// The gate's answers worth a badge on a card: a market fact a buyer acts on.
const CARD_GATES = new Set(["ok", "israel_arrived", "world_known", "world_spreading", "buzz", "saturated", "noise"]);
const n = (x, lang) => (typeof x === "number" ? x.toLocaleString(lang === "en" ? "en-US" : "he-IL") : "—");
const isolate = (s) => (s ? `⁦${s}⁩` : "—");

function Badge({ tone = "calm", children }) {
  return <span className={`rs-badge rs-${tone}`}>{children}</span>;
}

/** The Bitcoin lock, one clickable line: the block when anchored, the ledger while the timestamp is on its way. */
export function BitcoinBadge({ text, href, sub = null, big = false }) {
  if (!text) return null;
  const inner = (
    <>
      <span className="rs-btc-icon" aria-hidden="true"><Bitcoin size={big ? 20 : 15} /></span>
      <span className="rs-btc-text">{text}{sub ? <span className="rs-btc-sub">{sub}</span> : null}</span>
      {href ? <ExternalLink size={big ? 16 : 13} aria-hidden="true" className="rs-btc-go" /> : null}
    </>
  );
  return href
    ? <a className={`rs-btc${big ? " rs-btc-big" : ""}`} href={href} target="_blank" rel="noopener noreferrer">{inner}</a>
    : <span className={`rs-btc${big ? " rs-btc-big" : ""}`}>{inner}</span>;
}

// One public snapshot, then a separate retrospective with the same outcome for both groups.
// The teaser already contains these counts. No products, subscriber data or extra requests.
function MarketReadout({ board }) {
  const { L, lang } = useL();
  const snap = marketSnapshot(board);
  const past = listingHistory(board?.supply?.record);
  const num = (value) => n(value, lang);
  const result = (label, side) => (
    <div className="rs-outcome">
      <dt>{label}</dt>
      <dd>{L(`${num(side.followed)} מתוך ${num(side.graded)}`, `${num(side.followed)} of ${num(side.graded)}`)}
        <strong dir="ltr">{num(side.rate)}%</strong>
      </dd>
    </div>
  );
  return (
    <div className="rs-readout">
      <div className="rs-readout-head">
        <span>{L("תמונת השוק", "Market snapshot")}</span>
        {snap ? <time dateTime={snap.day}>{dayLabel(snap.day, lang)}{lang === "en" ? ", " : "."}{snap.day.slice(0, 4)}</time> : null}
      </div>
      {snap ? (
        <>
          <p className="rs-ratio"><strong>{num(snap.under)}</strong> {L(`מתוך ${num(snap.measured)} סוגי מוצרים`, `of ${num(snap.measured)} product types`)}</p>
          <p className="rs-meaning">{L("עם צמיחה מהירה יותר בהזמנות מאשר במספר המודעות, לפי סף הרדאר.", "Orders grew faster than listings by the radar’s threshold.")}</p>
          <div className="rs-split" aria-hidden="true">
            <span style={{ flexGrow: snap.under }} />
            <span style={{ flexGrow: snap.over }} />
            <span style={{ flexGrow: snap.rest }} />
          </div>
          <ul className="rs-breakdown">
            <li>{L("ביקוש מוביל", "Demand leads")} <b>{num(snap.under)}</b></li>
            <li>{L("היצע מוביל", "Supply leads")} <b>{num(snap.over)}</b></li>
            <li>{L("השאר", "Other")} <b>{num(snap.rest)}</b></li>
          </ul>
        </>
      ) : <p className="rs-meaning" role="status">{board === undefined ? L("טוענים את הנתונים…", "Loading data…") : L("חסרים נתונים להשוואה בין הזמנות למודעות.", "More data is needed to compare orders and listings.")}</p>}
      {past ? (
        <details className="rs-history">
          <summary>{L("מה קרה במקרים קודמים?", "What happened in earlier cases?")} <ChevronDown size={18} aria-hidden="true" /></summary>
          <p>{L(`בדקנו אם מספר המודעות עלה ב־${num(past.threshold)}% לפחות כעבור ${num(past.days)} יום.`, `We checked whether listings grew by at least ${num(past.threshold)}% after ${num(past.days)} days.`)}</p>
          <dl>
            {result(L("כשהביקוש הוביל", "When demand led"), past.calls)}
            {past.control ? result(L("כשהשוק היה מאוזן", "When the market was balanced"), past.control) : null}
          </dl>
          <p>{L(`נכללו רק מקרים שנבדקו. בהמתנה: ${num(past.pending)}. מדידה חסרה: ${num(past.unread)}.`, `Only graded cases count. Pending: ${num(past.pending)}. Missing: ${num(past.unread)}.`)}</p>
          <Go to="/ledger" className="rs-hero-ledger">{L("לרשומות הפומביות", "View public records")}</Go>
        </details>
      ) : board ? <p className="rs-history-wait">{L("עדיין חסרות תוצאות לבדיקת המשך.", "Follow-up results are currently unavailable.")}</p> : null}
    </div>
  );
}

export function SignalsHero({ board, line, onExplore, onPlans, onVerify, gated = false, signup, children }) {
  const { L, lang } = useL();
  const k = board ? kpisOf(board) : null;
  const src = board ? sourcesOf(board) : null;
  const day = (x) => dayLabel(x, lang);
  return (
    <section className="rs-hero" aria-labelledby="rs-title">
      <div className="lx-wrap rs-hero-in">
        <div className="rs-intro">
          <div>
            <p className="rs-kicker"><Radar size={16} aria-hidden="true" /> {L("הרדאר של LikeLink", "LikeLink Radar")}</p>
            <h1 id="rs-title" className="rs-title">{L("איפה הביקוש צומח מהר יותר מההיצע?", "Where is demand outpacing supply?")}</h1>
            <p className="rs-line">{L("לפני שקונים מלאי, בדקו באילו קטגוריות ההזמנות באליאקספרס גדלות מהר יותר ממספר המודעות. אחר כך חשבו כמה יישאר מכל מכירה.", "Before buying stock, see where AliExpress orders are growing faster than listings. Then check what one sale could leave you.")}</p>
            <div className="rs-ctas">
              <a className="lx-btn lx-btn-ink rs-cta rs-start" href={L("/magic", "/en#trap-in")}>{L("בדיקת מוצר לפי שם או קישור", "Check a product by name or link")}</a>
              {board === undefined ? (
                <button type="button" className="lx-btn lx-btn-ink rs-cta" disabled aria-busy="true">{L("טוענים…", "Loading…")}</button>
              ) : gated && signup ? (
                <Go to={signup} className="lx-btn lx-btn-ink rs-cta">{L("הרשמה לניסיון", "Sign up for a trial")}</Go>
              ) : gated || !board?.concepts?.length ? (
                <Go to="/ledger" className="lx-btn lx-btn-ink rs-cta">{L("לתוצאות הפומביות", "Public results")}</Go>
              ) : (
                <button type="button" className="lx-btn lx-btn-ink rs-cta" onClick={onExplore}>{L("למוצרים במעקב", "Explore products")}</button>
              )}
              <button type="button" className="lx-btn lx-btn-ghost rs-cta" onClick={onPlans}>{L("מסלולים ומחירים", "Plans & pricing")}</button>
            </div>
            {gated ? <p className="rs-access">{L("תוצאות העבר פתוחות לכולם. רשימת המוצרים זמינה בתקופת הניסיון ולמנויים.", "Past results are public. The product list requires a trial or subscription.")}</p> : null}
          </div>
          <MarketReadout board={board} />
        </div>
        {board?.ledger?.sha256 && onVerify ? (
          <button type="submit" form="radar-proof-check" className="rs-check-now" aria-controls="verify" onClick={onVerify}>
            <ShieldCheck size={18} aria-hidden="true" /> {L("בדיקת התחזיות לפי נתוני ההזמנות", "Check forecasts against order counts")}
          </button>
        ) : null}
        <details className="rs-method">
          <summary>{L("איך הרדאר עובד ומאיפה הנתונים?", "How does the radar work?")} <ChevronDown size={18} aria-hidden="true" /></summary>
          <p className="rs-for">{L("נתוני שוק לקונים, לחנויות אונליין, למותגים וליבואנים בכל העולם.", "Market insights for shoppers, online sellers, brands and importers worldwide.")}</p>
          <p className="rs-method-text">{line}</p>
          <ul className="rs-edges">
            <li><Scale size={18} aria-hidden="true" /><span>{L(`הביקוש מוביל כשקצב הגידול השבועי בהזמנות הוא לפחות ${SUPPLY.minDemandWeekPct}% וגבוה ב־${SUPPLY.gapPoints} נקודות אחוז לפחות מקצב השינוי במודעות.`, `Demand leads when weekly order growth reaches ${SUPPLY.minDemandWeekPct}% and exceeds listing growth by at least ${SUPPLY.gapPoints} percentage points.`)}</span></li>
            <li><Lock size={18} aria-hidden="true" /><span>{L("תחזיות מתועדות מראש", "Forecasts recorded in advance")}</span></li>
            <li><ShieldCheck size={18} aria-hidden="true" /><span>{L("תוצאות פתוחות לבדיקה, גם הצלחות וגם טעויות", "Public results, including hits and misses")}</span></li>
          </ul>

          {k ? (
            <dl className="rs-kpis" aria-label={L("הרדאר במספרים", "The radar in numbers")}>
              <div className="rs-kpi">
                <dt>{L("סוגי מוצרים במעקב יומי", "Product kinds tracked daily")}</dt>
                <dd>{n(k.kinds, lang)}</dd>
                {k.readingDay ? <p>{L(`הקריאה של ${day(k.readingDay)}`, `Reading of ${day(k.readingDay)}`)}</p> : null}
              </div>
              <div className="rs-kpi">
                <dt>{L("הביקוש מקדים את ההיצע", "Demand ahead of supply")}</dt>
                <dd>{n(k.ahead, lang)}</dd>
                <p>{L("הזמנות גדלות מהר מהמודעות", "Orders outgrow listings")}</p>
              </div>
              <div className="rs-kpi">
                <dt>{L("קביעות נעולות לבדיקה פומבית", "Locked calls, graded in public")}</dt>
                <dd>{n(k.sealedCalls, lang)}</dd>
                <p>{k.graded ? L(`${n(k.graded, lang)} כבר נבדקו`, `${n(k.graded, lang)} graded so far`) : k.nextCheck ? L(`הבדיקה הראשונה: ${day(k.nextCheck)}`, `First check: ${day(k.nextCheck)}`) : L("נבדקות בתאריך שננעל", "Graded on their locked day")}</p>
              </div>
              <div className="rs-kpi">
                <dt>{L("ימים נעולים בביטקוין", "Days locked in Bitcoin")}</dt>
                <dd>{n(k.lockedDays, lang)}</dd>
                {k.latest ? <p><a href={k.latest.url} target="_blank" rel="noopener noreferrer">{L(`בלוק ${isolate(`#${k.latest.height.toLocaleString("en-US")}`)}`, `Block #${k.latest.height.toLocaleString("en-US")}`)}</a></p> : null}
              </div>
            </dl>
          ) : null}

          {k?.latest ? (
            <div className="rs-hero-btc">
              <BitcoinBadge
                text={L(`מאומת בביטקוין · החותם של ${day(k.latest.d)} · בלוק ${isolate(`#${k.latest.height.toLocaleString("en-US")}`)}`, `Verified on Bitcoin · the seal of ${day(k.latest.d)} · block #${k.latest.height.toLocaleString("en-US")}`)}
                href={k.latest.url}
              />
              <Go to="/ledger" className="rs-hero-ledger">{L("ספר ההוכחות הפתוח", "The open proof ledger")}</Go>
            </div>
          ) : null}

          {src && (src.store || src.searchCountries || src.customs) ? (
            <div className="rs-source">
              <p className="rs-source-title">{L("אותות ביקוש והיצע במסחר המקוון העולמי", "Global E-commerce Supply & Demand Signals")}</p>
              <ul>
                {src.store ? <li>{L("הזמנות ומודעות: אליאקספרס, הנתונים העולמיים של החנות (הזמנות ב־30 הימים האחרונים ומספר המודעות, כפי שהחנות מדווחת).", "Orders and listings: AliExpress global marketplace data (30-day order counts and listing counts, as the store reports them).")}</li> : null}
                {src.searchCountries ? <li>{L(`חיפושים: ההשלמות הציבוריות של גוגל ויוטיוב ב־${src.searchCountries} מדינות.`, `Searches: Google and YouTube public suggestions in ${src.searchCountries} countries.`)}</li> : null}
                {src.customs ? <li>{L(`משלוחים במכס: נתוני המכס הפתוחים של ${src.customs} שווקים.`, `Customs shipments: open customs data of ${src.customs} markets.`)}</li> : null}
              </ul>
            </div>
          ) : null}
        </details>
        {children}
      </div>
    </section>
  );
}

/** Orders against listings, each as an index of its first reading (= 100). */
function IndexChart({ r }) {
  const { L, lang } = useL();
  const lines = indexLines(r);
  if (!lines) return null;
  const W = 320, H = 150, P = 14;
  const all = [...lines.orders, ...lines.listings];
  const lo = Math.min(...all, 100), hi = Math.max(...all, 100);
  const span = hi - lo || 1;
  const x = (i) => P + (i * (W - 2 * P)) / (lines.days.length - 1);
  const y = (v) => H - P - ((v - lo) * (H - 2 * P)) / span;
  const path = (vals) => vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const last = lines.days.length - 1;
  return (
    <figure className="rs-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={L(`הזמנות מול מודעות, ${dayLabel(lines.days[0], lang)}–${dayLabel(lines.days[last], lang)}`, `Orders against listings, ${dayLabel(lines.days[0], lang)}–${dayLabel(lines.days[last], lang)}`)} dir="ltr">
        <line x1={P} x2={W - P} y1={y(100)} y2={y(100)} className="rs-chart-base" />
        <path d={path(lines.listings)} className="rs-chart-supply" />
        <path d={path(lines.orders)} className="rs-chart-demand" />
        <circle cx={x(last)} cy={y(lines.orders[last])} r="3.5" className="rs-chart-dot-d" />
        <circle cx={x(last)} cy={y(lines.listings[last])} r="3.5" className="rs-chart-dot-s" />
      </svg>
      <figcaption>
        <span className="rs-key rs-key-d">{L(`הזמנות: ${lines.orders[last]}`, `Orders: ${lines.orders[last]}`)}</span>
        <span className="rs-key rs-key-s">{L(`מודעות: ${lines.listings[last]}`, `Listings: ${lines.listings[last]}`)}</span>
        <span className="rs-chart-note">{L(`מדד: הקריאה של ${dayLabel(lines.days[0], lang)} = 100`, `Index: the ${dayLabel(lines.days[0], lang)} reading = 100`)}</span>
      </figcaption>
    </figure>
  );
}

/** The drawer: why the kind is flagged, its full numbers, an example and its Bitcoin lock. */
function SignalDrawer({ r, board, onClose, onExit }) {
  const { L, lang } = useL();
  const closeRef = useRef(null);
  const seal = useMemo(() => sealOf(board, r.ids), [board, r]);
  const why = whyOf(r, lang);
  const st = STAGE_LABELS[r.stage];
  const mk = MARKET_LABELS[r.supplyState];
  const gate = GATE_LABELS[r.gateWhy];
  const day = (x) => dayLabel(x, lang);
  const follow = board?.supply?.record?.followPct ?? SUPPLY_CALL.followPct;
  // 🧭 The Deal Compass for this kind (Hebrew page only: fixed, reviewed Hebrew guidance): the kind's own stage,
  // its order pace this week, its listings and its world searches; the seal, when the kind has one, opens it.
  const compassItem = useMemo(() => {
    if (lang === "en") return null;
    const c = (board?.concepts || []).find((x) => x?.id === r.id);
    return c ? { ...c, category: c.kind || r.kind || null, weekPct: r.demandPct } : null;
  }, [board, r, lang]);
  useEffect(() => {
    const prev = document.activeElement;
    closeRef.current?.focus();
    const onKey = (e) => {
      if (e.defaultPrevented) return;
      if (e.key === "Escape") { onClose(); return; }
      if (e.key !== "Tab") return;
      const dialog = closeRef.current?.closest('[role="dialog"]');
      if (!dialog) return;
      const items = Array.from(dialog.querySelectorAll('button, a[href], input, select, textarea, summary, [tabindex]'))
        .filter((el) => el.tabIndex >= 0 && !el.matches(":disabled") && el.getClientRects().length);
      const first = items[0], last = items[items.length - 1];
      if (!dialog.contains(document.activeElement) || document.activeElement === (e.shiftKey ? first : last)) {
        e.preventDefault();
        (e.shiftKey ? last : first)?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    const html = document.documentElement;
    const before = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      html.style.overflow = before;
      if (prev && typeof prev.focus === "function") prev.focus();
    };
  }, [onClose]);
  const rows = [
    [L("קצב שבועי בהזמנות", "Weekly order change"), isolate(pct(r.demandPct, lang))],
    [L("קצב שבועי במודעות", "Weekly listing change"), isolate(pct(r.supplyPct, lang))],
    r.gap !== null ? [L("פער ביקוש־היצע", "Demand–supply gap"), L(`${n(r.gap, lang)} נקודות אחוז`, `${n(r.gap, lang)} percentage points`)] : null,
    [L("הזמנות ב־30 יום (20 המובילים)", "30-day orders (top 20 listings)"), n(r.orders, lang)],
    [L("מודעות תואמות", "Matching listings"), n(r.listings, lang)],
    r.perListing !== null ? [L("הזמנות למודעה", "Orders per listing"), n(r.perListing, lang)] : null,
    r.price !== null ? [L("מחיר חציוני", "Median price"), `₪${n(r.price, lang)}`] : null,
    r.from ? [L("תקופת המדידה", "Measured"), L(`${day(r.from)}–${day(r.to)} · ${r.readings} קריאות`, `${day(r.from)}–${day(r.to)} · ${r.readings} readings`)] : null,
    countryEvidence(r) ? [L("הופעה בהצעות חיפוש", "Search suggestions"), L(`${r.worldSearched} מתוך ${r.worldMeasured} מדינות`, `${r.worldSearched} of ${r.worldMeasured} countries`)] : null,
  ].filter(Boolean);
  return (
    <div className="rs-drawer-wrap" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <aside className="rs-drawer" role="dialog" aria-modal="true" aria-labelledby="rs-drawer-title">
        <header className="rs-drawer-head">
          <div>
            {r.kindLabel ? <p className="rs-drawer-kind">{r.kindLabel}</p> : null}
            <h2 id="rs-drawer-title" className="rs-drawer-title">{r.name}</h2>
            <div className="rs-badges">
              {st ? <Badge tone={st.tone}>{L(st.he, st.en)}</Badge> : null}
              {mk ? <Badge tone={mk.tone}>{L(mk.he, mk.en)}</Badge> : null}
              {gate && r.gateWhy !== "stage" ? <Badge tone={gate.tone}>{L(gate.he, gate.en)}</Badge> : null}
            </div>
          </div>
          <button ref={closeRef} type="button" className="rs-close" onClick={onClose} aria-label={L("סגירה", "Close")}><X size={20} aria-hidden="true" /></button>
        </header>

        <div className="rs-drawer-body">
          <section>
            <h3 className="rs-h3">{L("מה מראים הנתונים?", "What do the numbers show?")}</h3>
            {why.length ? <ul className="rs-why">{why.map((w) => <li key={w}>{w}</li>)}</ul> : <p>{L("חסרות מדידות להשוואה.", "More readings are needed for a comparison.")}</p>}
          </section>

          <section>
            <h3 className="rs-h3">{L("הזמנות מול מודעות", "Orders against listings")}</h3>
            <IndexChart r={r} />
            <dl className="rs-facts">
              {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
            </dl>
            {r.also.length ? (
              <p className="rs-also">
                {r.also.map((a) => L(
                  `נמדד גם תחת שם נוסף לאותו מוצר: ${n(a.orders, lang)} הזמנות ב־30 יום, הזמנות ⁦${pct(a.demandPct, lang)}⁩ בשבוע, מודעות ⁦${pct(a.supplyPct, lang)}⁩.`,
                  `Also measured as “${a.storeWords}”: ${n(a.orders, lang)} 30-day orders, orders ${pct(a.demandPct, lang)} a week, listings ${pct(a.supplyPct, lang)}.`,
                )).join(" ")}
              </p>
            ) : null}
          </section>

          {r.pick ? (
            <section>
              <h3 className="rs-h3">{L("דוגמה מהנתונים", "An example from the data")}</h3>
              <a className="rs-example" href={r.pick.buy} target="_blank" rel="noopener sponsored" onClick={() => onExit?.(r.id, r.pick.buy)}>
                <img src={r.pick.image} alt="" loading="lazy" decoding="async" />
                <span className="rs-example-text">
                  <span className="rs-example-title">{L(r.pick.title, "A listing the radar read")}</span>
                  {r.pick.price ? <span className="rs-example-price">{L(`מ־₪${n(r.pick.price, lang)}`, `From ₪${n(r.pick.price, lang)}`)}</span> : null}
                  <span className="rs-example-go">{L("לצפייה במודעה", "View the listing")} <ExternalLink size={13} aria-hidden="true" /><span className="rs-ad">{L("פרסומת", "Ad")}</span></span>
                </span>
              </a>
              {/* 🧮 The merchant unit: the example's own store price → the price, the profit and the store file. */}
              {r.pick.itemId && r.pick.price ? (
                <MerchantUnit product={{ id: String(r.pick.itemId), title: r.pick.title, cost: Number(r.pick.price), image: r.pick.image, checkedAt: r.pick.checkedAt, kind: r.kind || "" }} signal={r} live />
              ) : null}
            </section>
          ) : null}

          {compassItem ? (
            <section>
              <details className="ll-cmp-fold">
                <summary className="ll-cmp-fold-sum"><Compass size={17} aria-hidden="true" /> מצפן העסקה ומכונת התרחישים</summary>
                <DealCompass item={compassItem} kind="concept" seal={seal ? { day: seal.day, due: seal.due } : null} sealedInBitcoin={Boolean(seal?.anchor)} />
              </details>
            </section>
          ) : null}

          <section>
            <h3 className="rs-h3">{L("האימות", "Verification")}</h3>
            {seal ? (
              <>
                <BitcoinBadge big text={sealLine(seal, lang)} href={seal.anchor ? seal.anchor.url : null} />
                <p className="rs-seal-note">
                  {seal.role === "call"
                    ? L("במועד התיעוד הביקוש הקדים את ההיצע.", "Demand led when this was recorded.")
                    : L("סוג המוצר נכלל בקבוצת ההשוואה המאוזנת.", "This product type was in the balanced comparison group.")}{" "}
                  {seal.grade === "FOLLOWED" ? L(`מספר המודעות עלה ב־${follow}% לפחות.`, `Listings increased by at least ${follow}%.`)
                    : seal.grade === "QUIET" ? L(`הגידול במספר המודעות נשאר מתחת לסף של ${follow}%.`, `Listing growth was below the ${follow}% threshold.`)
                    : seal.grade === "UNREAD" ? L("חסרה מדידת המשך לקביעת התוצאה.", "The follow-up measurement is missing.")
                    : L(`ממתינים לבדיקה אם מספר המודעות עלה ב־${follow}% לפחות.`, `Awaiting the check for a listing increase of at least ${follow}%.`)}
                </p>
              </>
            ) : (
              <p className="rs-seal-note">{L("מוצגים נתוני שוק בלבד. חסרה רשומת אימות לסוג המוצר הזה.", "Market data only. A verification record for this product type is unavailable.")}</p>
            )}
            <Go to="/ledger" className="rs-ledger-link">{L("לבדיקה בספר ההוכחות הפתוח", "Check it in the open proof ledger")}</Go>
          </section>

          <p className="rs-drawer-src">{L("הזמנות ומודעות לפי דיווחי אליאקספרס.", "Orders and listings as reported by AliExpress.")}{" "}
            {day(r.to) ? L(`מדידה אחרונה ב־${day(r.to)}.`, `Last reading on ${day(r.to)}.`) : null}{" "}
            {countryEvidence(r) ? L("הצעות החיפוש של גוגל הן סימן עקיף להתעניינות.", "Google suggestions are an indirect signal of interest.") : null}
          </p>
        </div>
      </aside>
    </div>
  );
}

function SignalCard({ r, board, onOpen }) {
  const { L, lang, he } = useL();
  const st = STAGE_LABELS[r.stage];
  const mk = MARKET_LABELS[r.supplyState];
  const gate = CARD_GATES.has(r.gateWhy) ? GATE_LABELS[r.gateWhy] : null;
  const seal = sealOf(board, r.ids);
  const Arrow = he ? ArrowLeft : ArrowRight;
  const reason = r.demandPct === null || r.supplyPct === null
    ? L("חסרה מדידה להשוואה שבועית.", "A weekly comparison needs more data.")
    : null;
  return (
    <li>
      <button type="button" className="rs-card" onClick={() => onOpen(r)} aria-haspopup="dialog">
        <span className="rs-card-top">
          <span className="rs-card-kind">{r.kindLabel || L("כללי", "General")}</span>
          {st ? <Badge tone={st.tone}>{L(st.he, st.en)}</Badge> : null}
        </span>
        <span className="rs-card-name">{r.name}</span>
        <span className="rs-card-badges">
          {mk ? <Badge tone={mk.tone}>{L(mk.he, mk.en)}</Badge> : <Badge>{L("בתחילת מדידה", "Early readings")}</Badge>}
          {gate ? <Badge tone={gate.tone}>{L(gate.he, gate.en)}</Badge> : null}
        </span>
        {reason ? <span className="rs-card-kind" style={{ whiteSpace: "normal", lineHeight: 1.5 }}>{reason}</span> : null}
        <span className="rs-card-kpis">
          <span><span className="rs-k">{L("שינוי שבועי בהזמנות", "Weekly order change")}</span><span className="rs-v">{isolate(pct(r.demandPct, lang))}</span></span>
          <span><span className="rs-k">{L("שינוי שבועי במודעות", "Weekly listing change")}</span><span className="rs-v">{isolate(pct(r.supplyPct, lang))}</span></span>
          <span><span className="rs-k">{L("הזמנות ב־30 יום", "30-day orders")}</span><span className="rs-v">{n(r.orders, lang)}</span></span>
        </span>
        <span className="rs-card-foot">
          {seal ? <span className={`rs-card-lock${seal.anchor ? " rs-on" : ""}`}><Bitcoin size={13} aria-hidden="true" />{seal.anchor ? L(`ננעל ${dayLabel(seal.day, lang)} · בבלוק`, `Locked ${dayLabel(seal.day, lang)} · on-chain`) : L(`ננעל ${dayLabel(seal.day, lang)}`, `Locked ${dayLabel(seal.day, lang)}`)}</span> : <span />}
          <span className="rs-card-more">{L("צפייה בנתונים", "View data")}<Arrow size={15} aria-hidden="true" /></span>
        </span>
      </button>
    </li>
  );
}

/**
 * Today's signals: every measured kind with a product name, filters, sort and search, each card opening
 * its drawer. Behind the lock: the board's counts and the way in.
 */
export function SignalsExplorer({ board, gated = false, openId = "", onPlans, onExit }) {
  const { L, lang } = useL();
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("");
  const [market, setMarket] = useState("all");
  const [sort, setSort] = useState("gap");
  const [limit, setLimit] = useState(PAGE);
  const [open, setOpen] = useState(null);
  const { list, waiting, merged } = useMemo(() => signalsOf(gated ? null : board, lang), [board, gated, lang]);
  const activeRow = gated || !open ? null : list.find((r) => r.id === open.id) || null;
  const close = useCallback(() => {
    setOpen(null);
    try {
      const id = decodeURIComponent(location.hash.slice(1));
      if (id && list.some((x) => x.ids.includes(id))) history.replaceState(null, "", `${location.pathname}${location.search}#today`);
    } catch { /* keep the address if it cannot be decoded */ }
  }, [list]);
  const kinds = useMemo(() => kindsOf(list), [list]);
  const shown = useMemo(() => filterSignals(list, { q, kind, market, sort }), [list, q, kind, market, sort]);

  // A link to /radar#<kind> opens that kind's drawer (the magic button, the verdict's lists).
  useEffect(() => {
    const byId = (id) => list.find((r) => r.ids.includes(id)) || null;
    const fromHash = () => {
      let id = "";
      try { if (typeof location !== "undefined") id = decodeURIComponent(location.hash.slice(1)); } catch { return; }
      const r = /^[a-z0-9-]{2,42}$/.test(id) ? byId(id) : null;
      if (r) setOpen(r);
    };
    if (openId) { const r = byId(openId); if (r) setOpen(r); }
    else fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, [list, openId]);
  useEffect(() => setLimit(PAGE), [q, kind, market, sort]);

  const markets = [
    ["all", L("הכול", "All")],
    ["ahead", L("הביקוש מקדים את ההיצע", "Demand ahead of supply")],
    ["rising", L("בעלייה", "Rising")],
    ["passed", L("עבר את כל הבדיקות", "Passed every check")],
  ];
  const day = typeof board?.at === "string" ? dayLabel(board.at.slice(0, 10), lang) : "";

  if (gated) {
    return (
      <section className="lx-wrap rs-explorer" id="signals" tabIndex={-1} aria-labelledby="rs-signals-title">
        <h2 id="rs-signals-title" className="rs-h2">{L("מוצרים במעקב", "Tracked products")}</h2>
        <div className="rs-locked">
          <Lock size={22} aria-hidden="true" />
          <div>
            <p className="rs-locked-title">{L("רשימת המוצרים זמינה בתקופת הניסיון ולמנויים.", "The list is available during a trial or subscription.")}</p>
            <button type="button" className="lx-btn lx-btn-ink" onClick={onPlans}>{L("למסלולים", "View plans")}</button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="lx-wrap rs-explorer" id="signals" tabIndex={-1} aria-labelledby="rs-signals-title">
      <div className="rs-explorer-head">
        <h2 id="rs-signals-title" className="rs-h2">{L("מוצרים במעקב", "Tracked products")}</h2>
        {list.length ? <p className="rs-sub">{[L(`${n(list.length, lang)} סוגי מוצרים`, `${n(list.length, lang)} product types`), day, L("נתוני אליאקספרס", "AliExpress data")].filter(Boolean).join(" · ")}</p> : null}
      </div>

      {board === undefined ? <ul className="rs-grid" aria-hidden="true">{Array.from({ length: 6 }, (_, i) => <li key={i}><span className="rs-card rs-skel" /></li>)}</ul> : null}
      {board === null ? <p className="rs-empty">{L("הנתונים כרגע אינם זמינים.", "Data is currently unavailable.")}</p> : null}

      {board && !list.length ? <p className="rs-empty" role="status">{L("רשימת המוצרים ריקה כרגע.", "The product list is currently empty.")}</p> : null}

      {list.length ? (
        <>
          <div className="rs-tools" role="search">
            <label className="rs-search">
              <Search size={17} aria-hidden="true" />
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing && q.trim() && shown.length === 1) {
                    e.preventDefault();
                    setOpen(shown[0]);
                  }
                }}
                placeholder={L("חיפוש מוצר או קטגוריה", "Search products or categories")} aria-label={L("חיפוש מוצר או קטגוריה", "Search products or categories")} />
            </label>
            <label className="rs-select">
              <span>{L("קטגוריה", "Category")}</span>
              <select value={kind} onChange={(e) => setKind(e.target.value)}>
                <option value="">{L("כל הקטגוריות", "All categories")}</option>
                {kinds.map((k) => <option key={k.kind} value={k.kind}>{`${k.label} (${k.count})`}</option>)}
              </select>
            </label>
            <label className="rs-select">
              <span>{L("מיון", "Sort")}</span>
              <select value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="gap">{L("פער ביקוש־היצע", "Demand–supply gap")}</option>
                <option value="growth">{L("צמיחת הזמנות", "Order growth")}</option>
                <option value="volume">{L("נפח הזמנות", "Order volume")}</option>
              </select>
            </label>
          </div>
          <div className="rs-seg" role="group" aria-label={L("סינון לפי מצב השוק", "Filter by market state")}>
            {markets.map(([id, label]) => (
              <button key={id} type="button" aria-pressed={market === id} className={market === id ? "rs-on" : ""} onClick={() => setMarket(id)}>{label}</button>
            ))}
          </div>
          <p className="rs-count" role="status">{shown.length === 1 && q.trim()
            ? L("נמצאה התאמה אחת. לחצו Enter כדי לפתוח את הנתונים.", "One match. Press Enter to view the data.")
            : shown.length ? L(`מוצגים ${n(Math.min(shown.length, limit), lang)} מתוך ${n(shown.length, lang)}`, `Showing ${n(Math.min(shown.length, limit), lang)} of ${n(shown.length, lang)}`) : market === "passed" ? L("בסינון הנוכחי נמצאו 0 מוצרים שעברו את כל הבדיקות.", "0 products passed every check under the current filters.") : L("נמצאו 0 התאמות.", "0 matches found.")}</p>
          {!shown.length ? <button type="button" className="lx-btn lx-btn-ghost" onClick={() => { setQ(""); setKind(""); setMarket("all"); setSort("gap"); setLimit(PAGE); }}>{L("ניקוי סינון", "Clear filters")}</button> : null}
          <ul className="rs-grid">
            {shown.slice(0, limit).map((r) => <SignalCard key={r.id} r={r} board={board} onOpen={setOpen} />)}
          </ul>
          {shown.length > limit ? <div className="rs-more-wrap"><button type="button" className="lx-btn lx-btn-ghost" onClick={() => setLimit((x) => x + PAGE)}>{L("הצגת עוד", "Show more")}</button></div> : null}
          <details className="rs-store">
            <summary>{L("כלים למוכרים · חישוב רווח וייצוא לחנות", "Seller tools · calculate profit and export to your store")}</summary>
            <StorePack list={list} day={day} onOpen={setOpen} />
          </details>
          {waiting || merged ? (
            <p className="rs-note">
              {[
                waiting ? L(`עוד ${n(waiting, lang)} סוגים נמדדים ונחתמים כל יום, ויצטרפו לרשימה כשיהיה להם שם מוצר ברור.`, `${n(waiting, lang)} more kinds are measured and sealed every day; they join this list once they carry a clear product name.`) : "",
                merged ? L(`${n(merged, lang)} סוגים שנחתמו בשני שמות לאותו מוצר מוצגים פעם אחת, עם שתי המדידות.`, `${n(merged, lang)} kinds sealed under two names for one product are shown once, with both measurements.`) : "",
              ].filter(Boolean).join(" ")}
            </p>
          ) : null}
        </>
      ) : null}

      {/* The drawer lives in its own layer on the page body: an ancestor with a transform would otherwise
          hold it inside the page instead of over the screen (seen on a phone, 2.12). */}
      {activeRow && typeof document !== "undefined" ? createPortal(
        <div className="lx rs-portal" dir={document.documentElement.dir || "rtl"} data-theme={document.querySelector(".lx:not(.rs-portal)")?.getAttribute("data-theme") || undefined}>
          <SignalDrawer r={activeRow} board={board} onExit={onExit} onClose={close} />
        </div>,
        document.body,
      ) : null}
    </section>
  );
}
