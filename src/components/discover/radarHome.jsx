import { StyleFinder, QuickCheck } from "./StyleFinder.jsx";
import { headroom } from "./headroom.js";
// The home page of LikeLink / Radar V2 (the owner, 29.11). One promise, readable in three seconds: product
// forecasts locked in advance. Every number is read from a record (the V2 function's pulse, verify, feed and plans;
// the existing radar's public board). Layout aligned 1:1 with the owner's clean 0px demo prototype.
import { useOpenList } from "./OpenList.jsx";
import React, { useEffect, useRef, useState } from "react";
import { Award, Bell, Check, ChevronDown, ChevronLeft, ClipboardPaste, Code2, Link2, Mail, ShieldCheck, ShoppingBag, Store, TrendingUp } from "lucide-react";
import { Go, useGraph, useL } from "./kit";
import { StoreFront } from "./StoreFront.jsx";
import { StyleEdit } from "./StyleEdit.jsx";
import { Collection, EnvelopeTimeline, ModeSwitch, TrustStrip, useHomeMode } from "./HomeUpgrade.jsx";
import { SmartTip } from "./SmartTip.jsx";
import { EditorialProductImage } from "./EditorialImage.jsx";
import { TIPS, statusTip } from "../../lib/v2/tips.js";
import { CANCEL, GENESIS, HOME, anchorLine, ROUTES, countdown, envelopeSummary, hottestEnvelope, dmy, genesisOf, hashGroups, ilTime, liveLine, nextLock, noLockText, plansFrom, priceNote, runningList, sealState, sealStateLine, trustLine, trustedPulse, trustedVerify, waitingLine } from "../../lib/v2Home.js";
import { cliCommand, loadRows, verifyRows } from "../../lib/v2/verify.js";
import { CLOUD } from "../../constants/cloud.js";
import { LIGHT_NAMES, SAMPLES, askAfterLink, goldLine, sampleLink, hypeUrl, inputOf, lightOf, matchOf, measuredOf, nameStepUrl, nameUrl, nextStepUrl, otherProductLine, readingOf, stopOf } from "../../lib/v2/trapCheck.js";
import { AREA_HE } from "../../lib/growth/radarAreas.js";
import { loadBoard } from "./radarLoad.js";
import { radarForItem, siteHotFor } from "../../lib/growth/radarBoard.js";
import "./radarHome.css";
import { SectionBoundary as SB } from "../SectionBoundary.jsx";

const nf = new Intl.NumberFormat("he-IL");
const ils = (n) => `₪${nf.format(n)}`;
const Ltr = ({ children }) => <bdi dir="ltr">{children}</bdi>;

function useJson(url) {
  const [data, setData] = useState(undefined);
  useEffect(() => {
    if (!url) { setData(undefined); return undefined; }
    let alive = true;
    fetch(url, { headers: { accept: "application/json" }, cache: "no-store", credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (alive) setData(j); })
      .catch(() => { if (alive) setData(null); });
    return () => { alive = false; };
  }, [url]);
  return data;
}

function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) setNow(Date.now()); }, 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

const b64uBytes = (s) => Uint8Array.from(atob(String(s).replace(/-/g, "+").replace(/_/g, "/") + "===".slice((String(s).length + 3) % 4)), (c) => c.charCodeAt(0));

function WatchButton({ topic }) {
  const { L } = useL();
  const [state, setState] = useState("idle");
  useEffect(() => {
    let alive = true;
    navigator.serviceWorker?.getRegistration?.("/v2-watch/").then((reg) => reg?.pushManager?.getSubscription()).then((sub) => { if (alive && sub) setState("on"); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  const supported = typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const go = async () => {
    if (!supported) { setState("unsupported"); return; }
    setState("busy");
    try {
      if ((await Notification.requestPermission()) !== "granted") { setState("denied"); return; }
      const reg = await navigator.serviceWorker.register("/v2-watch-sw.js", { scope: "/v2-watch/" });
      const w = reg.installing || reg.waiting;
      if (w && !reg.active) await new Promise((res) => { w.addEventListener("statechange", () => { if (w.state === "activated") res(); }); setTimeout(res, 8000); });
      const k = await fetch("/api/v2/watch/key", { headers: { accept: "application/json" } }).then((r) => (r.ok ? r.json() : null));
      if (!k?.key) throw new Error("key");
      const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uBytes(k.key) }));
      const r = await fetch("/api/v2/watch", { method: "POST", headers: { "content-type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ endpoint: sub.endpoint, topic }) });
      if (!r.ok) throw new Error("watch");
      setState("on");
    } catch { setState("failed"); }
  };
  const msg = {
    on: L("ההתראה שמורה. הדפדפן יקבל אותה פעם אחת.", "Saved. This browser gets it once."),
    denied: L("הדפדפן לא אישר התראות. אפשר לאשר בהגדרות האתר ולנסות שוב.", "The browser did not allow alerts. Allow them in the site settings and try again."),
    unsupported: L("הדפדפן הזה לא תומך בהתראות. העדכונים מתפרסמים גם בפיד: ", "This browser has no web alerts. Updates are also in the feed: "),
    failed: L("ההתראה לא נשמרה. אפשר לנסות שוב.", "The alert was not saved. Please try again."),
  }[state];
  return (
    <div className="v2h-watch">
      <button type="button" className="v2h-btn" onClick={go} disabled={state === "busy" || state === "on"} aria-pressed={state === "on"}>
        <Bell size={16} aria-hidden="true" /> {state === "on" ? L("ההתראה פעילה", "Alert on") : state === "busy" ? L("שומר…", "Saving…") : topic === "grade" ? L(GENESIS.notifyGrade, "Alert me when the first envelope opens") : L(GENESIS.notifySeal, "Alert me the moment the proof book locks")}
      </button>
      {msg ? <p className="v2h-msg" role="status">{msg}{state === "unsupported" ? <a href="/api/v2/feed.xml">Atom</a> : null}</p> : <p className="v2h-fine">{L(GENESIS.notifyNote, "Only the browser's alert address is kept, with no name, e-mail or number. It is used once and deleted.")}</p>}
    </div>
  );
}

function GenesisCard({ pulse, onVerify }) {
  const { L } = useL();
  const now = useNow();
  const live = liveLine(pulse, now);
  const next = nextLock(now, null);
  const left = next.state === "countdown" ? countdown(next.at, now) : null;
  return (
    <aside className="v2h-seal v2h-genesis" aria-labelledby="v2h-seal-title">
      <div className="v2h-seal-head">
        <h2 id="v2h-seal-title">{L(GENESIS.title, "Genesis Lock")}</h2>
        <span className="v2h-seal-day" dir="ltr">{GENESIS.tag}</span>
      </div>
      <p className={`v2h-live${live.ok ? " is-ok" : ""}`} role="status"><span className="v2h-dot" aria-hidden="true" /> {L(live.he, live.en)}</p>
      <p className="v2h-seal-label">{L(GENESIS.next, "The run that writes the next seal is scheduled in")}</p>
      {left ? (
        <p className="v2h-count" dir="ltr" aria-label={L(`בעוד ${left}`, `In ${left}`)}><span>{left}</span></p>
      ) : <p className="v2h-count is-due" dir="rtl">{L("ממתינה לריצת הבוקר", "Waiting for the morning run")}</p>}
      <p className="v2h-when">{L(`${dmy(next.d)} · ${ilTime(next.at)} שעון ישראל`, `${next.d} · ${ilTime(next.at)} Israel time`)}</p>
      <ul className="v2h-seal-facts">
        {GENESIS.facts.map((f, i) => <li key={i}>{L(f, i === 0 ? "Every day links to the day before; a later change breaks the chain" : "The root, the signature and the Bitcoin anchoring appear here the moment the seal is written")}</li>)}
      </ul>
      <WatchButton topic="seal" />
      <div className="v2h-seal-actions">
        <button type="button" className="v2h-btn" onClick={onVerify} aria-haspopup="dialog">{L("אמת עכשיו מול הביטקוין", "Verify against Bitcoin now")}</button>
        <Go to="/ledger" className="v2h-seal-link">{L("ספר ההוכחות הפתוח ←", "The open proof ledger ←")}</Go>
      </div>
    </aside>
  );
}

function SealCard({ pulse, verify, onVerify }) {
  const { L } = useL();
  const sealed = Number(pulse?.sealedDays) > 0 ? pulse.latest : null;
  const groups = hashGroups(verify?.root);
  const noLock = sealed?.lock === "NO_LOCK";
  const state = sealState(pulse);
  const anchor = sealed ? anchorLine(pulse) : null;
  const stateLine = sealStateLine(state);
  const dayLabel = state === "loading" ? "…" : state === "before" || state === "waiting" ? L("לפני היום הראשון", "Before day one") : L("בדף האימות", "On the verification page");
  return (
    <aside className="v2h-seal" aria-labelledby="v2h-seal-title" aria-live="polite">
      <div className="v2h-seal-head">
        <div>
          <span className="v2h-mono-kicker">CRYPTOGRAPHIC PROOF</span>
          <h2 id="v2h-seal-title">{L("אימות עצמאי מול הבלוקצ'יין של ביטקוין", "Independent Bitcoin blockchain verification")}</h2>
        </div>
        <span className="v2h-seal-day">{sealed ? <Ltr>{dmy(sealed.d)}</Ltr> : dayLabel}</span>
      </div>
      <p className="v2h-seal-label">{L("החותם של היום", "The day's seal")} <Ltr>SHA-256</Ltr></p>
      <div className={`v2h-hash${sealed && verify?.root ? " is-set" : ""}`} dir="ltr" aria-label={sealed && verify?.root ? verify.root : L("עוד לא נחתם", "Not sealed yet")}>
        {groups.map((g, i) => <span key={i} style={{ "--i": i }}>{g || "········"}</span>)}
      </div>
      <ul className="v2h-seal-facts">
        {sealed ? (
          <>
            <li>{pulse.chainOk === true
              ? L(`השרשרת מחושבת מחדש בשרת: תקינה לכל ${nf.format(pulse.sealedDays)} הימים`, `The chain recomputes on the server: intact for all ${pulse.sealedDays} days`)
              : L("בחישוב האחרון השרשרת יצאה שונה מהרשום. הפרטים בדף האימות.", "In the latest recomputation the chain differs from its record. The details are on the verification page.")}</li>
            <li>{noLock
              ? L(`${noLockText(sealed.lockCode)}: היום נחתם בשרשרת בלי תחזיות ובלי ציונים`, `${sealed.lockCode === "stale_input" ? "NO-LOCK (stale input)" : "NO-LOCK (partial input)"}: the day is in the chain with no forecast and no grade`)
              : L(`${nf.format(sealed.claims || 0)} תחזיות ננעלו ביום הזה`, `${sealed.claims} forecasts sealed that day`)}</li>
            <li>{sealed.signed ? L("נחתם בחתימה דיגיטלית", "Signed with a digital signature") : L("החתימה הדיגיטלית בדרך", "The digital signature is on its way")}{sealed.bitcoin && anchor?.d !== sealed.d ? L(` · נשלח לעיגון בביטקוין (${nf.format(sealed.bitcoin)})`, ` · sent to Bitcoin anchoring (${sealed.bitcoin})`) : ""}</li>
            {anchor ? <li className="v2h-anchor"><a href={anchor.href} target="_blank" rel="noopener noreferrer">{L(anchor.he, anchor.en)}</a></li> : null}
          </>
        ) : stateLine ? (
          <li>{L(stateLine.he, stateLine.en)}</li>
        ) : (
          <li>{L(`${waitingLine(pulse).he}. ${HOME.runNote}`, `${waitingLine(pulse).en}.`)}</li>
        )}
      </ul>
      {sealed && genesisOf(pulse) === "grade" ? (
        <div className="v2h-first">
          <p>{pulse.nextGrade ? L(`המעטפה הראשונה נפתחת ב־${dmy(pulse.nextGrade)}: הציון בפומבי, גם אם היא מחטיאה.`, `The first envelope opens on ${pulse.nextGrade}: graded in public, misses included.`) : L("המעטפה הראשונה נפתחת ביום הציון שלה, בפומבי.", "The first envelope opens on its grading day, in public.")}</p>
          <WatchButton topic="grade" />
        </div>
      ) : null}
      <div className="v2h-seal-actions">
        <button type="button" className="v2h-btn" onClick={onVerify} aria-haspopup="dialog">{L("אמת עכשיו מול הביטקוין", "Verify against Bitcoin now")}</button>
        <Go to="/ledger" className="v2h-seal-link">{L("ספר ההוכחות הפתוח ←", "The open proof ledger ←")}</Go>
      </div>
    </aside>
  );
}

const CHAIN_HE = { OK: "תקינה", BROKEN: "נשברה", EMPTY: "הספר עוד ריק" };
const SIG_HE = { OK: "תקינה", BAD: "שונה מהמפתח שנחתם ביום הראשון", OTHER_KEY: "חתומה במפתח אחר", NO_SIG: "ליום הזה אין חתימה", NO_KEY: "מפתח החתימה עוד בטעינה", UNSUPPORTED: "את Ed25519 בודקים בכרום, ספארי או פיירפוקס עדכניים" };
const BTC_HE = { ANCHORED: "מעוגן בבלוק של ביטקוין", PENDING: "נשלח ליומני הזמן; העיגון בבלוק בדרך", NONE: "עוד אין הוכחת זמן" };

function VerifyPanel({ dialogRef }) {
  const { L } = useL();
  const [res, setRes] = useState(null);
  const [copied, setCopied] = useState(false);
  const run = async () => {
    setRes({ state: "running" });
    try {
      const { rows, keyText } = await loadRows({ url: CLOUD.url, anonKey: CLOUD.anonKey });
      setRes({ state: "done", ...(await verifyRows(rows, keyText)) });
    } catch { setRes({ state: "failed" }); }
  };
  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return undefined;
    const onOpen = () => run();
    d.addEventListener("v2h-open", onOpen);
    return () => d.removeEventListener("v2h-open", onOpen);
  }, [dialogRef]);
  const day = res?.latest?.d || null;
  const cmd = cliCommand(day);
  const copy = async () => { try { await navigator.clipboard.writeText(cmd); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { setCopied(false); } };
  const row = (label, value, ok) => <><dt>{label}</dt><dd className={ok === true ? "is-ok" : ok === false ? "is-bad" : ""}>{value}</dd></>;
  return (
    <dialog ref={dialogRef} className="v2h-dialog" aria-labelledby="v2h-verify-title">
      <div className="v2h-dialog-head">
        <h2 id="v2h-verify-title">{L("הבדיקה רצה אצלך, בדפדפן", "The check runs here, in your browser")}</h2>
        <button type="button" className="v2h-btn is-quiet" onClick={() => dialogRef.current?.close()}>{L("סגירה", "Close")}</button>
      </div>
      <p className="v2h-sub">{L("הדפדפן שלך קורא את שורות הספר הציבוריות ישר ממסד הנתונים ומחשב הכול מחדש בעצמו: השרשרת, החתימה והעיגון בביטקוין.", "Your browser reads the book's public rows straight from the database and recomputes everything itself: the chain, the signature and the Bitcoin anchoring.")}</p>
      {!res || res.state === "running" ? <p className="v2h-quiet" role="status">{L("מחשב…", "Computing…")}</p> : res.state === "failed" ? <p className="v2h-quiet" role="status">{L("שורות הספר לא נקראו. אפשר לנסות שוב.", "The book's rows could not be read. Please try again.")}</p> : (
        <dl className="v2h-checks" role="status">
          {row(L("1 · שלמות שרשרת SHA-256", "1 · SHA-256 chain integrity"), res.chain.state === "OK" ? L(`${CHAIN_HE.OK} · ${nf.format(res.chain.days)} ימים`, `Intact · ${res.chain.days} days`) : res.chain.state === "BROKEN" ? L(`${CHAIN_HE.BROKEN} ב־${dmy(res.chain.at)}`, `Broken at ${res.chain.at}`) : L(`${CHAIN_HE.EMPTY}: הנעילה הראשונה ב־${dmy("2026-11-30")}`, "The book is empty: the first seal is on 30.11.2026"), res.chain.state === "OK" ? true : res.chain.state === "BROKEN" ? false : null)}
          {row(L("2 · חתימת Ed25519", "2 · Ed25519 signature"), `${L(SIG_HE[res.sig.state] || res.sig.state, res.sig.state)}${res.sig.kid ? ` · kid ${res.sig.kid}` : ""}`, res.sig.state === "OK" ? true : res.sig.state === "BAD" || res.sig.state === "OTHER_KEY" ? false : null)}
          {row(L("3 · עיגון OpenTimestamps בביטקוין", "3 · OpenTimestamps anchoring in Bitcoin"), L(`${BTC_HE[res.btc.state]}${res.btc.proofs ? ` (${res.btc.anchored}/${res.btc.proofs})` : ""}`, `${res.btc.state}${res.btc.proofs ? ` (${res.btc.anchored}/${res.btc.proofs})` : ""}`), res.btc.state === "ANCHORED" ? true : null)}
        </dl>
      )}
      <h3 className="v2h-h3">{L("לבדוק בטרמינל, מחוץ לאתר", "Check it in a terminal, outside the site")}</h3>
      <pre className="v2h-cli" dir="ltr">{cmd}</pre>
      <div className="v2h-dialog-actions">
        <button type="button" className="v2h-btn" onClick={copy}>{copied ? L("הועתק", "Copied") : L("העתקת פקודת אימות עצמאית", "Copy the independent check")}</button>
        <a className="v2h-btn is-quiet" href="/v2">{L("לבדיקה המלאה", "The full check")}</a>
      </div>
    </dialog>
  );
}

function Metrics({ board }) {
  const { L } = useL();
  const ch = Array.isArray(board?.promise?.chance) ? board.promise.chance.find((c) => c?.h === 3) : null;
  const since = /^\d{4}-\d{2}-\d{2}$/.test(String(board?.promise?.chanceSince || "")) ? board.promise.chanceSince : null;
  const days = since ? Math.floor((Date.now() - Date.parse(`${since}T00:00:00Z`)) / 86_400_000) : 0;
  const brierOk = ch && Number(ch.n) >= 100 && Number.isFinite(Number(ch.brier)) && days >= 10;
  return (
    <section className="v2h-metrics" aria-labelledby="v2h-metrics">
      <h2 id="v2h-metrics" className="v2h-h3">{L("המספרים המאומתים", "The verified numbers")}</h2>
      <div className="v2h-metric-grid">
        <div className="v2h-metric">
          <p className="v2h-metric-label">{L("ימים מהנעילה עד הזינוק · רדאר V2", "Days from the lock to the rise · Radar V2")}</p>
          <p className="v2h-metric-value">{L("נמדדים מהציון הראשון", "Measured from the first grade")}</p>
          <p className="v2h-fine">{L(`מרגע הנעילה החתומה ועד שהשוק הגיע. הציון הראשון ב־${dmy("2026-12-07")}, ואחריו בכל דף הוכחה.`, "From the sealed lock until the market arrived. The first grade is on 7.12.2026, then on every proof page.")}</p>
        </div>
        <div className="v2h-metric">
          <p className="v2h-metric-label">{L("ציון כיול מתגלגל (Brier) · הרדאר הקיים, 3 ימים קדימה", "Rolling Brier · the existing radar, 3 days ahead")}</p>
          {brierOk ? <>
            <p className="v2h-metric-value"><Ltr>{Number(ch.brier).toFixed(3)}</Ltr></p>
            <p className="v2h-fine">{L(`על ${nf.format(ch.n)} סיכויים שנבדקו מאז ${dmy(since)}${Number.isFinite(Number(ch.skill)) ? ` · ${Number(ch.skill) >= 0 ? "טוב" : "חלש"} ב־${Math.abs(Number(ch.skill))}% מניחוש קבוע של שיעור הבסיס` : ""}. נמוך יותר עדיף.`, `Over ${ch.n} graded chances since ${since}${Number.isFinite(Number(ch.skill)) ? ` · ${ch.skill}% vs always guessing the base rate` : ""}. Lower is better.`)} <a href="/radar#promise">{L("המקור", "Source")}</a></p>
          </> : <p className="v2h-metric-value">{board === undefined ? L("טוען…", "Loading…") : L("מוצג מ־10 ימי בדיקה", "Shown from 10 graded days")}</p>}
        </div>
      </div>
    </section>
  );
}

function Spec({ pulse, verify }) {
  const { L } = useL();
  const sealed = Number(pulse?.sealedDays) > 0 ? pulse.latest : null;
  return (
    <details className="v2h-spec" id="spec-tech">
      <summary>{L(HOME.spec, "Technical verification spec")} <span aria-hidden="true">▾</span></summary>
      <div className="v2h-spec-body">
        <ol>
          <li>{L("כל בוקר נשמרת טביעת אצבע של כל גיליון תחזיות, והטביעות של היום מצטרפות לחותם יומי אחד.", "Every morning each forecast sheet is fingerprinted, and the day's fingerprints join one daily seal.")}</li>
          <li>{L("החותם נקשר לחותם של אתמול. שינוי ביום קודם שובר את כל השרשרת שאחריו.", "The seal links to yesterday's. A change to an earlier day breaks the whole chain after it.")}</li>
          <li>{L("השרשרת נחתמת, וחותמת זמן נשלחת לעיגון בבלוקצ׳יין של ביטקוין.", "The chain is signed, and a timestamp is sent to be anchored in Bitcoin's blockchain.")}</li>
          <li>{L("הטקסט של כל גיליון נחשף אחרי יום הבדיקה שלו, וכל אחד יכול לחשב את הכול מחדש.", "Each sheet's text is revealed after its grading day, and anyone can recompute everything.")}</li>
        </ol>
        <dl dir="ltr">
          <dt>hash</dt><dd>SHA-256</dd>
          <dt>signature</dt><dd>Ed25519{verify?.signature?.kid ? ` · kid ${verify.signature.kid}` : ""}</dd>
          <dt>timestamps</dt><dd>OpenTimestamps → Bitcoin{verify?.timestamps?.length ? ` · ${verify.timestamps.length} calendar proof(s)` : ""}</dd>
          <dt>sealed days</dt><dd>{Number.isFinite(Number(pulse?.sealedDays)) ? pulse.sealedDays : "—"}{pulse?.first ? ` · first ${pulse.first}` : ""}</dd>
          {sealed ? <><dt>latest</dt><dd>{sealed.d}</dd></> : null}
          {verify?.root ? <><dt>root</dt><dd className="v2h-mono">{verify.root}</dd></> : null}
          {verify?.prev ? <><dt>prev</dt><dd className="v2h-mono">{verify.prev}</dd></> : null}
          {verify?.chain ? <><dt>chain</dt><dd className="v2h-mono">{verify.chain}</dd></> : null}
          <dt>verify</dt><dd className="v2h-mono">{sealed ? `/api/v2/verify/${sealed.d}` : "/api/v2/verify/YYYY-MM-DD"}</dd>
          {pulse?.build ? <><dt>running build</dt><dd className="v2h-mono">{pulse.build}</dd></> : null}
        </dl>
      </div>
    </details>
  );
}

function Plans({ plans, open }) {
  const { L } = useL();
  const [period, setPeriod] = useState("m");
  const p = plansFrom(plans);
  const list = [["free", p.free], ["pro", p.pro], ["biz", p.biz]];
  return (
    <section className="v2h-wrap v2h-plans" id="plans" aria-labelledby="v2h-plans">
      <div className="v2h-plans-head">
        <div>
          <h2 id="v2h-plans" className="v2h-h2">{L("מסלולי גישה לרדאר", "Plans")}</h2>
          <p className="v2h-sub">{L(`בשקלים, כולל הכול. ${HOME.cap}.`, "In shekels, everything included.")}</p>
          <p className="v2h-cancel"><Check size={16} strokeWidth={2} aria-hidden="true" /><span>{L(CANCEL.badge, CANCEL.badgeEn)}</span></p>
        </div>
        <div className="v2h-period" role="group" aria-label={L("תקופת חיוב", "Billing period")}>
          <button type="button" aria-pressed={period === "m"} onClick={() => setPeriod("m")}>{L("חודשי", "Monthly")}</button>
          <button type="button" aria-pressed={period === "y"} onClick={() => setPeriod("y")}>{L("שנתי", "Yearly")}</button>
        </div>
      </div>
      <div className="v2h-plan-grid">
        {list.map(([key, plan]) => (
          <article key={key} className={`v2h-plan${key === "pro" ? " is-mid" : ""}`} aria-labelledby={`v2h-plan-${key}`}>
            {plan.tag ? <span className="v2h-plan-tag">{L(plan.tag, plan.tagEn)}</span> : null}
            <h3 id={`v2h-plan-${key}`}>{plan.name}</h3>
            <p className="v2h-price"><Ltr>{ils(period === "m" ? plan.m : plan.y)}</Ltr></p>
            <p className="v2h-per">{L(priceNote(plan, period), plan.m > 0 ? (period === "m" ? "a month · renews monthly until cancelled" : "a year · one 12-month term, no automatic renewal") : "No payment, no card")}</p>
            <ul className="v2h-plan-list">{plan.gets.map((g) => <li key={g}><Check size={16} strokeWidth={1.5} aria-hidden="true" /><span>{g}</span></li>)}</ul>
            <a className={`v2h-btn${key === "free" ? " is-quiet" : ""}`} href={key === "free" ? "/v2-account" : `/v2-account?plan=${key}_${period}#plans`}>
              {key === "free" ? L("התחלה בחינם", "Open a free account") : L(`הצטרפות למסלול ${plan.name}`, `Choose ${plan.name}`)}
            </a>
          </article>
        ))}
      </div>
      <p className="v2h-fine">{open
        ? L("התשלום ל־LikeLink דרך PayPal. המסלול החודשי מתחדש עד ביטול; השנתי הוא תקופה אחת של 12 חודשים.", "Payment to LikeLink through PayPal. Monthly renews until cancelled; yearly is one 12-month term.")
        : L("הרכישה נפתחת בעמוד החשבון.", "Purchase opens on the account page.")}{" "}{L(CANCEL.line, CANCEL.lineEn)}{" "}<a href="/v2-terms">{L("תנאי השימוש", "Terms")}</a></p>
    </section>
  );
}

async function getJson(url) {
  const r = await fetch(url, { headers: { accept: "application/json" }, credentials: "same-origin", cache: "no-store" });
  try { return await r.json(); } catch { return null; }
}

function CostExample() {
  const { L } = useL();
  const [shipping, setShipping] = useState(15);
  const { total, left } = headroom("100", "89", String(shipping));
  return (
    <details style={{marginBlock:12, textAlign:"start", width:"100%"}}>
      <summary style={{cursor:"pointer", fontWeight:700, paddingBlock:12}}>
        {L("מוצר ב־89 ₪ או ב־100 ₪ עם משלוח כלול? נסו דוגמה", "₪89 or ₪100 delivered? Try an example")}
      </summary>
      <div style={{background:"#f0f5f2",color:"#143d32",borderRadius:16,padding:16,fontSize:16,lineHeight:1.6}}>
        <p>{L("הדמיה בלבד. אותו דגם, אותה כמות, ללא עלויות נוספות.", "Example only. Same model and quantity, no other costs.")}</p>
        <label>{L(`משלוח להצעה הראשונה · ${shipping} ₪`, `First offer shipping · ₪${shipping}`)}
          <input type="range" dir="ltr" style={{display:"block",width:"100%",height:44,accentColor:"#146048"}} min="0" max="30" step="1" value={shipping} onChange={e => setShipping(Number(e.target.value))}/>
        </label>
        <p role="status" style={{fontWeight:700}}>
          {L(`עד הבית · ${total/100} ₪ מול 100 ₪. `, `Delivered · ₪${total/100} vs ₪100. `)}
          {left === 0 ? L("אותו מחיר.", "Same price.") : left > 0
            ? L(`הראשונה זולה ב־${left/100} ₪.`, `First offer costs ₪${left/100} less.`)
            : L(`השנייה זולה ב־${-left/100} ₪.`, `Second offer costs ₪${-left/100} less.`)}
        </p>
        <a style={{display:"inline-block",color:"inherit",textDecoration:"underline",paddingBlock:10}} href="/magic">{L("לבדיקה עם המספרים שלי", "Check my own numbers")}</a>
      </div>
    </details>
  );
}

function HeroCheck() {
  const { L } = useL();
  const [text, setText] = useState("");
  const [st, setSt] = useState({ phase: "idle" });
  const [hint, setHint] = useState("");
  const input = useRef(null);
  async function run(value) {
    let ask = inputOf(value);
    if (ask.kind !== "link" && ask.kind !== "words" && ask.kind !== "short_link") { setSt({ phase: "stop", stop: stopOf(null, ask) }); return; }
    setSt({ phase: "busy" });
    try {
      if (ask.kind === "short_link") {
        const after = askAfterLink(await getJson(ask.url));
        if (!after) { setSt({ phase: "stop", stop: stopOf(null, ask) }); return; }
        ask = after;
      }
      const byName = nameUrl(ask) ? await getJson(nameUrl(ask)) : null;
      if (byName?.ok && byName.hype) {
        setSt({ phase: "done", reading: readingOf(byName), next: nameStepUrl(ask), byName: true, named: ask.named || "", from: ask.from || "" });
        return;
      }
      const first = await getJson(ask.url);
      const m = measuredOf(first, ask);
      if (!m) { setSt({ phase: "stop", stop: stopOf(first, ask) }); return; }
      const reading = readingOf(await getJson(hypeUrl(m.id)));
      if (m.sure === false || matchOf(reading, ask) === false) { setSt({ phase: "stop", stop: otherProductLine(m, reading) }); return; }
      setSt({ phase: "done", reading, id: m.id, title: m.title, named: ask.named || "", from: ask.from || "" });
    } catch { setSt({ phase: "stop", stop: stopOf(null, ask) }); }
  }
  const paste = async () => {
    setHint("");
    try {
      const t = await navigator.clipboard.readText();
      if (t) { setText(t.slice(0, 600)); run(t); return; }
    } catch { /* fallback to manual focus */ }
    input.current?.focus();
    setHint(L("לחיצה ארוכה בתוך התיבה ואז ״הדבקה״.", "Long-press inside the box, then Paste."));
  };
  const [picked, setPicked] = useState(null);
  const [noTile, setNoTile] = useState(() => new Set());
  const tap = (s) => { const link = sampleLink(s.item); setPicked(s.item); setText(link); run(link); };
  const r = st.reading;
  // The item's weekly order pace from the radar's public board, when the radar follows this very item: the one
  // reading that can turn the light green or red (trapCheck.js lightOf).
  const [weekPct, setWeekPct] = useState(null);
  useEffect(() => {
    let live = true;
    setWeekPct(null);
    if (!st.id) return () => { live = false; };
    loadBoard().then((b) => {
      const hit = b ? radarForItem(b, { itemId: st.id, title: st.title }) : null;
      const w = Number((hit?.match === "item" ? hit.item?.weekPct : undefined) ?? (b ? siteHotFor(b, st.id)?.weekPct : undefined));
      if (live) setWeekPct(Number.isFinite(w) ? w : null);
    }).catch(() => {});
    return () => { live = false; };
  }, [st.id, st.title]);
  const light = r ? lightOf(r, { weekPct }) : null;
  return (
    <div className="v2h-check">
      <form className="v2h-check-form" onSubmit={(e) => { e.preventDefault(); run(text); }}>
        <label className="v2h-sr" htmlFor="v2h-check-in">{L("שם מוצר או קישור מכל חנות", "A product name or a link from any store")}</label>
        <div className="v2h-check-field">
          <input ref={input} id="v2h-check-in" className="v2h-check-in" type="text" inputMode="search" autoComplete="off" enterKeyHint="go" maxLength={600} value={text} onChange={(e) => setText(e.target.value)} placeholder={L("הדביקו קישור מאליאקספרס או הקלידו שם מוצר...", "A product name or a link from any store...")} />
          <button type="button" className="v2h-paste" onClick={paste}><ClipboardPaste size={15} aria-hidden="true" /> {L("הדבקה", "Paste")}</button>
        </div>
        <button className="v2h-btn v2h-check-go" type="submit" disabled={st.phase === "busy"}>{st.phase === "busy" ? L("בודקת…", "Checking…") : L("בדיקה", "Check")}</button>
      </form>
      <div className="v2h-samples" role="group" aria-labelledby="v2h-samples-label">
        <p id="v2h-samples-label" className="v2h-samples-label">{L("לחיצה אחת לניסיון:", "Tap for a quick check:")}</p>
        <div className="v2h-samples-row">
          {SAMPLES.filter((s) => !noTile.has(s.item)).map((s) => (
            <button key={s.item} type="button" className={`v2h-sample${picked === s.item ? " is-picked" : ""}`} onClick={() => tap(s)} disabled={st.phase === "busy"} aria-pressed={picked === s.item}>
              <EditorialProductImage candidates={[s.img]} ratio="1 / 1" minWidth={100} eager cover="plain" onGiveUp={() => setNoTile((g) => new Set([...g, s.item]))} className="v2h-sample-pic" />
              <span className="v2h-sample-name">{L(s.he, s.en)}</span>
            </button>
          ))}
        </div>
      </div>
      {hint ? <p className="v2h-fine" role="status">{hint}</p> : null}
      <div className="v2h-check-out" aria-live="polite">
        {st.phase === "busy" ? <div className="v2h-light-skel" aria-hidden="true"><span /><span /></div> : null}
        {st.phase === "stop" && st.stop ? <p className="v2h-sub">{L(st.stop.he, st.stop.en)}</p> : null}
        {st.phase === "done" && light ? (
          <div className={`v2h-light is-${light.light}`}>
            <SmartTip text={L(TIPS.light[light.light].he, TIPS.light[light.light].en)} label={L("מה זה אומר?", "What does it mean?")}>
              <span className="v2h-verdict"><span className="v2h-lamp" aria-hidden="true" />{L(LIGHT_NAMES[light.light][0], LIGHT_NAMES[light.light][1])}</span>
            </SmartTip>
            <p className="v2h-light-line">{L(light.he, light.en)}</p>
            {st.title ? <p className="v2h-light-meta">{L("המוצר שנמדד", "The product measured")}: {st.title}</p> : null}
            {st.named ? <p className="v2h-light-meta">{L("השם מהקישור", "The name in the link")}{st.from ? <> (<Ltr>{st.from}</Ltr>)</> : null}: <Ltr>{st.named}</Ltr></p> : null}
            <p className="v2h-light-meta">{r.phrase ? <>{st.byName ? L("נמדד לפי השם: ", "Measured by the name: ") : null}<Ltr>{r.phrase}</Ltr> · </> : null}{r.listings !== null ? L(`${nf.format(r.listings)} ${st.byName ? "מודעות באליאקספרס לשם הזה" : "מודעות דומות באליאקספרס"} · נמדד בחצי השעה האחרונה`, `${r.listings} similar AliExpress listings · measured within the last half hour`) : L("נמדד בחצי השעה האחרונה", "Measured within the last half hour")}</p>
            <a className="v2h-btn v2h-light-next" href={st.next || nextStepUrl(st.id)}>{L("לבדיקה המלאה", "See the full check")}</a>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function badgeText(board, L) {
  return trustLine(board).map((t) => L(t.he, t.en)).join(" · ");
}

const ROUTE_ICONS = { bag: ShoppingBag, store: Store, shield: ShieldCheck };

function Router() {
  const { L } = useL();
  return (
    <nav className="v2h-wrap v2h-router" aria-label={L("לאן ממשיכים", "Where to next")}>
      {ROUTES.map((r) => {
        const inner = (
          <>
            <span className="v2h-route-icon" aria-hidden="true">{(() => { const I = ROUTE_ICONS[r.icon] || ShieldCheck; return <I size={20} strokeWidth={1.5} />; })()}</span>
            <span className="v2h-route-text">
              <span className="v2h-route-title">{L(r.he, r.en)}</span>
              <span className="v2h-route-line">{L(r.lineHe, r.lineEn)}</span>
            </span>
            <ChevronLeft className="v2h-route-arrow" size={18} aria-hidden="true" />
          </>
        );
        return r.page ? <a key={r.id} href={r.to} className="v2h-route">{inner}</a> : <Go key={r.id} to={r.to} className="v2h-route">{inner}</Go>;
      })}
    </nav>
  );
}

function GoldCard({ pulse }) {
  const { L } = useL();
  const g = goldLine(pulse?.gold, dmy);
  const area = g?.area ? AREA_HE[g.area] || null : null;
  return (
    <article className={`v2h-today-card v2h-gold is-${g?.state || "waiting"}`} aria-labelledby="v2h-gold">
      <div className="v2h-today-head">
        <h3 id="v2h-gold" className="v2h-today-title"><Award size={16} strokeWidth={1.5} aria-hidden="true" /> {L("מעטפת הזהב", "The gold envelope")}</h3>
        <span className="v2h-mono-tag">{L("תקן מחמיר", "Strict standard")}</span>
      </div>
      {g ? (
        <>
          <p className="v2h-gold-line">{L(g.he, g.en)}</p>
          {g.state === "quiet" && Number(pulse?.latest?.claims) > 0 && pulse?.latest?.d === pulse?.gold?.d ? (
            <p className="v2h-fine">{L(`נחתמת רק כשכל הסימנים מסכימים · ${Number(pulse.latest.claims).toLocaleString("he-IL")} תחזיות ננעלו הבוקר.`, `Sealed only when all signals agree · ${Number(pulse.latest.claims).toLocaleString("en-US")} forecasts sealed this morning.`)}</p>
          ) : null}
          {g.area ? <p className="v2h-fine">{L(`תחום: ${area || g.area}`, `Area: ${g.area.replace(/[-_]/g, " ")}`)}</p> : null}
          {g.state === "open" ? <a className="v2h-btn" href="/v2-account#gold">{L("נעילה בלעדית למנוי Business", "Hold it alone (Business)")}</a> : null}
        </>
      ) : <p className="v2h-gold-line">{L("מעטפת הזהב הראשונה נחתמת ביום שכל הסימנים מסכימים.", "The first gold envelope is sealed on the day every signal agrees.")}</p>}
    </article>
  );
}

function EnvelopeCard({ board, pulse }) {
  const { L } = useL();
  const hot = hottestEnvelope(board);
  const all = envelopeSummary(board);
  const g = goldLine(pulse?.gold, dmy);
  const goldOpen = g && (g.state === "open" || g.state === "exclusive");
  if (board === undefined) return <div className="v2h-env is-loading" aria-hidden="true" />;
  if (!hot && !goldOpen) return null;
  const sign = hot && hot.change > 0 ? "+" : "";
  const pct = hot?.dayN ? Math.min(100, Math.round((Number(hot.dayN) / 14) * 100)) : 50;
  return (
    <div className="v2h-env">
      <div className="v2h-env-top">
        <div className="v2h-env-kicker">
          <span className="v2h-env-dot" aria-hidden="true" />
          <span id="v2h-env-title">{goldOpen ? L("מעטפת הזהב", "The gold envelope") : L("המעטפה החמה של הרדאר", "The radar's hottest envelope")}</span>
        </div>
        {hot?.sealed ? <span className="v2h-env-sealtag" dir="ltr">SEALED · {dmy(hot.sealed).replace(/\.\d{4}$/, "")}</span> : null}
      </div>

      {hot ? (
        <>
          <div className="v2h-env-surge"><Ltr>{sign}{hot.change}%</Ltr></div>
          <p className="v2h-env-line">
            {L(`בהזמנות מאז הנעילה · יום ${hot.dayN} מתוך 14`, `in orders since the seal · day ${hot.dayN} of 14`)}
            {hot?.due ? <> · <strong>{L(`נפתחת ב־${dmy(hot.due).replace(/\.\d{4}$/, "")}`, `opens ${hot.due}`)}</strong></> : null}
          </p>
          <div className="v2h-env-bar"><div className="v2h-env-barfill" style={{ width: `${pct}%` }} /></div>
          {all && all.count > 1 ? (
            <p className="v2h-env-fine">
              {L(`מתוך ${all.count} מעטפות פתוחות · חציון: `, `Of ${all.count} open envelopes · median: `)}
              <Ltr>{all.median > 0 ? "+" : ""}{all.median}%</Ltr>
            </p>
          ) : null}
        </>
      ) : <p className="v2h-env-line">{L(g.he, g.en)}</p>}

      {hot ? <EnvelopeTimeline env={hot} measuredOn={String(board?.at || "").slice(0, 10) || null} /> : null}
    </div>
  );
}

function Running({ board }) {
  const { L } = useL();
  const list = runningList(board, 4);
  return (
    <article className="v2h-today-card" aria-labelledby="v2h-running">
      <div className="v2h-today-head">
        <h3 id="v2h-running" className="v2h-today-title">{L("מה רץ עכשיו", "What is running now")}</h3>
        {list.items.length ? <span className="v2h-mono-tag">{L(`${list.items.length} פעילות`, `${list.items.length} active`)}</span> : null}
      </div>
      {board === undefined ? <div className="v2h-skel-list" aria-hidden="true"><span /><span /><span /></div> : list.items.length ? (
        <>
          <ul className="v2h-run-list">
            {list.items.map((x) => (
              <li key={x.key} className="v2h-run">
                {list.mode === "watch" ? (
                  <>
                    <span className="v2h-run-thumb" aria-hidden="true">{x.image ? <img src={x.image} alt="" width="40" height="40" loading="lazy" decoding="async" /> : null}</span>
                    <span className="v2h-run-main">
                      <span className="v2h-run-name" dir="ltr">{x.title}</span>
                      <SmartTip text={statusTip(x.badge) ? L(statusTip(x.badge).he, statusTip(x.badge).en) : null}><span className={`v2h-badge-status is-${x.badge.tone}`}>{L(x.badge.he, x.badge.en)}</span></SmartTip>
                    </span>
                    {x.id ? <a className="v2h-run-go" href={nextStepUrl(x.id)}>{L("לבדיקה", "Check")}</a> : null}
                  </>
                ) : (
                  <>
                    <div>
                      <div className="v2h-run-name">{L(`${x.kind} · ננעלה ${dmy(x.sealed).replace(/\.\d{4}$/, "")}`, `${x.kind === "מוצר חדש" ? "New product" : "Sealed call"} · sealed ${x.sealed}`)}</div>
                      <div className="v2h-run-sub">{x.due ? L(`נפתחת ב־${dmy(x.due).replace(/\.\d{4}$/, "")}`, `opens ${x.due}`) : L("חתום", "Sealed")}</div>
                    </div>
                    {x.change !== null ? <bdi dir="ltr" className="v2h-run-pct">{x.change > 0 ? "+" : ""}{x.change}%</bdi> : null}
                  </>
                )}
              </li>
            ))}
          </ul>
          <Go to="/radar" className="v2h-text-link">{L("לכל המוצרים ברדאר ←", "Every product on the radar ←")}</Go>
        </>
      ) : <p className="v2h-gold-line">{L("עוד שקט. המעטפה הבאה נחתמת בריצת הבוקר.", "Quiet so far. The next envelope is sealed in the morning run.")}</p>}
    </article>
  );
}

function HowItWorks({ pulse, verify, board, open, onToggle }) {
  const { L } = useL();
  return (
    <section className="v2h-wrap v2h-how-wrap" aria-label={L(HOME.how, "How the radar works")}>
      <details className="v2h-how" open={open} onToggle={(e) => onToggle(e.currentTarget.open)} id="spec">
        <summary>{L(HOME.how, "How does the radar work?")} <ChevronDown size={18} aria-hidden="true" className="v2h-how-chev" /></summary>
        <div className="v2h-how-body">
          <p>{L(HOME.lead, "Every morning Radar V2 marks products whose orders are starting to rise, and locks the forecast in advance.")}</p>
          <p>{L(HOME.sentence, "Every forecast is locked in advance and stays exactly as it was written, with zero changes after the fact.")}</p>
          <p>{L(HOME.graded, "Every forecast is graded in public on the day set for it, misses included.")}</p>
          <Metrics board={board} />
          <Spec pulse={pulse} verify={verify} />
        </div>
      </details>
    </section>
  );
}

/** The first screen (16.12, the owner): what the radar does, a live demonstration from this morning's real scan,
 *  and three journeys by who is asking. Every number comes from the open list file the hunter writes each morning
 *  (openListView.js); a list that cannot be read shows the journeys alone, never a made-up demo. */
const DOORS = [
  { to: "/magic", whoHe: "לקונים ולמוכרים", whoEn: "Buyers and sellers", he: "בדיקת שוק ומחיר אמת", en: "Saturation and real-price check", lineHe: "מדביקים קישור או שם מוצר: כמה מוכרים כבר יש, והאם המבצע אמיתי לפי רישום המחירים של הרדאר.", lineEn: "Paste a link or a product name: how many sellers already, and whether the deal is real by the radar's price record.", ctaHe: "לבדיקת מוצר", ctaEn: "Check a product" },
  { to: "/magic#smart-link", whoHe: "ליוצרים", whoEn: "Creators", he: "קישור חכם ליוצרים", en: "Smart link for creators", lineHe: "קישור קצר likelink.ai/k/… שמעביר בדיוק לקישור השותפים שלכם: העמלה נשארת שלכם, ונספרות רק לחיצות של אנשים.", lineEn: "A short likelink.ai/k/… link that forwards to exactly your affiliate link: your commission stays yours; only people's presses are counted.", ctaHe: "ליצירת קישור", ctaEn: "Make a link" },
  { to: "/api-keys", whoHe: "למפתחים ולסוכני AI", whoEn: "Developers and AI agents", he: "API & MCP Keys", en: "API & MCP Keys", lineHe: "מפתח חינמי מיידי, בלי חשבון: 50 בקשות ביום, ושרת MCP לסוכני AI ב-likelink.ai/mcp.", lineEn: "An instant free key, no account: 50 requests a day, and an MCP server for AI agents at likelink.ai/mcp.", ctaHe: "למפתח חינמי", ctaEn: "Get a free key" },
];
const dmOf = (d) => String(d || "").split("-").reverse().slice(0, 2).map(Number).join(".");
function RadarDemo() {
  const { L } = useL();
  const list = useOpenList();
  if (!list || !list.read) return null;
  const crowded = (list.saturated || 0) + (list.buzz || 0);
  const top = list.open.slice(0, 3);
  return (
    <div className="v2h-demo" aria-live="polite">
      <p className="v2h-demo-line">
        {L(`בסריקה מ־${dmOf(list.d)} הרדאר קרא ${list.read} מוצרים שעולים מהר. ${crowded} מהם כבר עמוסים במוכרים או באזז.`,
          `In the scan on (${list.d}) the radar read ${list.read} fast-rising products. ${crowded} of them are already crowded with sellers or buzz.`)}
        {" "}
        <strong>{top.length ? L(`${list.open.length} עם שוק פתוח:`, `${list.open.length} with an open market:`) : L("הרשימה הבאה נבנית מחר בבוקר.", "The next list is built tomorrow morning.")}</strong>
      </p>
      {top.length ? (
        <ul className="v2h-demo-list">
          {top.map((o) => (
            <li key={o.id}>
              <a className="v2h-demo-item" href={`/magic?u=${encodeURIComponent(`https://www.aliexpress.com/item/${o.id}.html`)}`}>
                <span className="v2h-demo-img" aria-hidden="true" style={{ backgroundImage: `url("${o.image}")` }} />
                <span className="v2h-demo-text">
                  <span className="v2h-demo-name">{o.title || L("מוצר מהרשימה", "Listed product")}</span>
                  <span className="v2h-demo-facts">
                    {Number.isFinite(o.weekPct) ? L(`+${Math.round(o.weekPct)}% הזמנות בשבוע`, `+${Math.round(o.weekPct)}% orders a week`) : null}
                    {Number.isFinite(o.listings) ? L(` · ${o.listings.toLocaleString("en-US")} הצעות דומות`, ` · ${o.listings.toLocaleString("en-US")} similar listings`) : null}
                  </span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="v2h-demo-note">{L("מתוך סריקת הבוקר של הרדאר, כפי שנקראה. עלייה בהזמנות היא מדידה של מה שכבר קרה.", "From the radar's morning scan, as read. A rise in orders is a measurement of what happened.")}</p>
    </div>
  );
}
/** Why the history matters (16.12): only the public pulse's own numbers; each line shows only when its number exists. */
function RadarHistory({ pulse }) {
  const { L } = useL();
  const days = Number(pulse?.unbrokenDays) > 0 ? Number(pulse.unbrokenDays) : null;
  const claims = Number(pulse?.latest?.claims) > 0 ? Number(pulse.latest.claims) : null;
  const height = Number(pulse?.anchor?.height) > 0 ? Number(pulse.anchor.height) : null;
  const facts = [
    days ? { n: days.toLocaleString("en-US"), he: `ימים ברצף שכל אחד מהם ננעל מראש, מ־${dmOf(pulse.first)}`, en: `days in a row, each locked in advance, since ${pulse.first}` } : null,
    claims ? { n: claims.toLocaleString("en-US"), he: `תחזיות ננעלו בבוקר האחרון (${dmOf(pulse.latest.d)})`, en: `forecasts locked on the latest morning (${pulse.latest.d})` } : null,
    height ? { n: height.toLocaleString("en-US"), he: `הבלוק בביטקוין שבו עוגן היום ${dmOf(pulse.anchor.d)}`, en: `the Bitcoin block that anchors ${pulse.anchor.d}` } : null,
    pulse?.chainOk === true && Number(pulse?.tampered) === 0 ? { n: "0", he: "רשומות שנערכו בדיעבד, לפי בדיקת השרשרת", en: "records edited after the fact, by the chain check" } : null,
  ].filter(Boolean);
  if (!facts.length) return null;
  return (
    <section className="v2h-history" aria-labelledby="v2h-history-h">
      <div className="v2h-wrap">
        <h2 id="v2h-history-h" className="v2h-first-h v2h-history-h">{L("למה ההיסטוריה חשובה: כל תחזית ננעלת לפני התוצאה, ומקבלת ציון בפומבי, כולל הטעויות.", "Why the history matters: every forecast is locked before the outcome and graded in public, misses included.")}</h2>
        <dl className="v2h-history-grid">
          {facts.map((f) => (<div key={f.he} className="v2h-history-fact"><dt>{f.n}</dt><dd>{L(f.he, f.en)}</dd></div>))}
        </dl>
        <p className="v2h-history-links">
          <a href="/ledger">{L("ספר ההוכחות הפתוח", "The open proof ledger")}</a> · <a href="/audit">{L("ערכת הבודק: לחשב בעצמכם", "The reviewer's kit: recompute it yourself")}</a> · <a href="/edge">{L("זיכרון, למידה וחיזוי: המדידה", "Memory, learning, prediction: the measurement")}</a> · <a href="/blindtest">{L("המבחן העיוור (התוצאה ב־29.12)", "The blind test (result on 29 Dec)")}</a>
        </p>
      </div>
    </section>
  );
}
function RadarDoors() {
  const { L } = useL();
  return (
    <section className="v2h-first" aria-labelledby="v2h-doors">
      <div className="v2h-wrap">
        <div className="ll-sig-hero">
          <div className="ll-sig-copy">
            <p className="v2h-first-kicker"><span className="ll-sig-mark" aria-hidden="true">LL</span> {L("הרדאר של LikeLink", "LikeLink Radar")} <a className="ll-language" href="/en" lang="en" hrefLang="en">English</a></p>
            <h2 id="v2h-doors" className="v2h-first-h">{L("לדעת לפני שמחליטים.", "Know before you decide.")}</h2>
            <p className="ll-sig-lead">{L("הדביקו קישור למוצר או כתבו את שמו. בדקו כמה מוצרים דומים מוצעים באליאקספרס ומה ידוע על ההזמנות לפני שקונים או מוכרים.", "Is the market still open? Is the price real? Check a product before you buy, sell or promote.")}</p>
            <QuickCheck />
            <div className="ll-sig-actions">
              <a href="/magic" className="ll-sig-action ll-sig-primary">{L("בדיקת מוצר", "Check a product")} <ChevronLeft size={18} aria-hidden="true" /></a>
              <a href="/ledger" className="ll-sig-action ll-sig-secondary"><ShieldCheck size={18} aria-hidden="true" />{L("ספר ההוכחות", "Proof ledger")}</a>
              <a href="/trends" className="ll-sig-action ll-sig-secondary">{L("למציאות ולטרנדים", "Discover trends & finds")} <ChevronLeft size={18} aria-hidden="true" /></a>
            </div>
            <CostExample />
            <p className="ll-sig-footnote"><a className="underline font-bold" href={L("/deal-check?lang=he", "/deal-check?lang=en")}>{L("דוגמה אמיתית מהרדאר וחישוב כדאיות", "Explore a real radar pick and estimate your costs")}</a></p>
            <p className="ll-sig-footnote">{L("מבוסס על מדידות. כשאין מספיק מידע, אומרים זאת.", "Based on measurements. When evidence is insufficient, we say so.")}</p>
          </div>
          {/* Brand illustration only: no points, numbers, status or implied live reading. */}
          <div className="ll-sig-visual" aria-hidden="true">
            <div className="ll-sig-orbit"><span className="ll-sig-orbit-core">LL</span></div>
          </div>
        </div>
        <RadarDemo />
        <div className="v2h-doors">
          {DOORS.map((d) => (
            <a key={d.to} href={d.to} className="v2h-door">
              <span className="ll-sig-door-icon" aria-hidden="true">{d.to === "/magic" ? <TrendingUp size={23} strokeWidth={1.7} /> : d.to === "/magic#smart-link" ? <Link2 size={23} strokeWidth={1.7} /> : <Code2 size={23} strokeWidth={1.7} />}</span>
              <span className="v2h-door-who">{L(d.whoHe, d.whoEn)}</span>
              <strong className="v2h-door-title">{L(d.he, d.en)}</strong>
              <span className="v2h-door-line">{L(d.lineHe, d.lineEn)}</span>
              <span className="v2h-door-cta">{L(d.ctaHe, d.ctaEn)} <span aria-hidden="true">←</span></span>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}

export function RadarHome() {
  const { L } = useL();
  const graph = useGraph();
  const rawPulse = useJson("/api/v2/pulse");
  const pulse = rawPulse === undefined ? undefined : trustedPulse(rawPulse);
  const latest = Number(pulse?.sealedDays) > 0 ? pulse.latest?.d : null;
  const rawVerify = useJson(latest ? `/api/v2/verify/${latest}` : null);
  const verify = trustedVerify(rawVerify, latest);
  const board = useJson("/radar/board.json");
  const [howOpen, setHowOpen] = useState(false);
  const verifyRef = useRef(null);

  const openVerify = () => {
    const d = verifyRef.current;
    if (!d) return;
    if (typeof d.showModal === "function") d.showModal();
    else d.setAttribute("open", "");
    d.dispatchEvent(new Event("v2h-open"));
  };

  const verified = Number(pulse?.sealedDays) > 0 && pulse?.chainOk === true;
  const openHow = () => {
    setHowOpen(true);
    requestAnimationFrame(() => document.getElementById("spec")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const rk = `${board?.at || ""}|${pulse?.latest?.d || ""}|${pulse ? 1 : 0}`;
  const [mode, setMode] = useHomeMode();

  return (
    <div className="v2h">
      {/* 1. Top Thin Trust Bar */}
      <TrustStrip pulse={pulse} board={board} />

      {/* 1b. The three doors, first on the screen (16.12) */}
      <RadarDoors />
      <StyleFinder graph={graph} />
      <RadarHistory pulse={pulse} />
      <SB name="StyleEdit" reset={rk}><StyleEdit graph={graph} id="style-edit-home" /></SB>

      {/* 2. Sticky Segmented Mode Switcher ("קונים" / "רדאר וסוחרים") */}
      <div className="hu-top">
        <ModeSwitch mode={mode} onChange={setMode} />
      </div>

      {/* MODE 1: BUYERS ("קונים") — Clean Editorial Shop & Collection */}
      {/* Buyers get the whole shop first (9.12, the owner: "where are all the trends and products?"): the storefront —
          campaign, categories, new in, dupes and trends, real deals — then the collection with its tabs. */}
      {mode === "buyers" ? (
        <>
          <SB name="StoreFront" reset={rk}><StoreFront /></SB>
          <SB name="Collection" reset={rk}>
            <Collection sub onHowRadar={() => setMode("merchants")} />
          </SB>
        </>
      ) : (
        /* MODE 2: RADAR & SELLERS ("רדאר וסוחרים") — Light Hero Checker + Bento Envelopes + Bitcoin Proof + Plans */
        <>
          <section className="v2h-hero-band" aria-labelledby="v2h-title">
            <div className="v2h-wrap">
              <div className="v2h-hero-top">
                <SmartTip text={L(TIPS.verified.he, TIPS.verified.en)} className="v2h-badge-tip" label={L("מה זה אומר?", "What does it mean?")}>
                  {verified ? (
                    <button type="button" className="v2h-badge" onClick={openHow} aria-controls="spec">
                      <ShieldCheck size={15} strokeWidth={1.6} aria-hidden="true" /> {badgeText(board, L)}
                    </button>
                  ) : (
                    <span className="v2h-badge is-static">
                      <ShieldCheck size={15} strokeWidth={1.6} aria-hidden="true" /> {badgeText(board, L)}
                    </span>
                  )}
                </SmartTip>
                <h1 id="v2h-title" className="v2h-hero-h">{L(HOME.title, HOME.titleEn)}</h1>
                <p className="v2h-hero-sub">
                  {L("האם יש ביקוש או בעיקר הרבה מוכרים? הזינו שם מוצר או קישור כדי לבדוק מה הנתונים מראים ומה עדיין חסר.", "Growing demand or just more sellers? Enter a product name or link to see what the data supports and what’s missing.")}
                </p>
              </div>
              <HeroCheck />
            </div>
          </section>

          {/* Apple-Style Bento Grid: Hottest Envelope (2 cols) + Running & Gold (1 col) */}
          <section className="v2h-wrap v2h-bento-sec" aria-labelledby="v2h-today-title">
            <div className="v2h-bento-head">
              <div>
                <span className="v2h-mono-kicker">LIVE TELEMETRY</span>
                <h2 id="v2h-today-title" className="v2h-h2">{L("המעטפות של הרדאר", "Radar envelopes")}</h2>
              </div>
            </div>
            <div className="v2h-bento-grid">
              <div className="v2h-bento-main">
                <SB name="EnvelopeCard" reset={rk}><EnvelopeCard board={board} pulse={pulse} /></SB>
              </div>
              <div className="v2h-bento-side">
                <SB name="Running" reset={rk}><Running board={board} /></SB>
                <SB name="GoldCard" reset={rk}><GoldCard pulse={pulse} /></SB>
              </div>
            </div>
          </section>

          {/* Bitcoin Proof & Technical Spec Band */}
          <section className="v2h-proof-band">
            <div className="v2h-wrap">
              <SB name="SealCard" reset={rk}>
                {pulse && genesisOf(pulse) === "seal"
                  ? <GenesisCard pulse={pulse} onVerify={openVerify} />
                  : <SealCard pulse={pulse} verify={verify} onVerify={openVerify} />}
              </SB>
              <SB name="HowItWorks" reset={rk}>
                <HowItWorks pulse={pulse} verify={verify} board={board} open={howOpen} onToggle={setHowOpen} />
              </SB>
            </div>
          </section>

          <VerifyPanel dialogRef={verifyRef} />

          {/* The paid plans live on /v2-account and /radar-pro; the home shows the doors and the proof (16.12). */}

          {/* Quick Navigation Paths */}
          <Router />
        </>
      )}

    </div>
  );
}
