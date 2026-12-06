// The home page of LikeLink / Radar V2 (the owner, 29.11). One promise, readable in three seconds: product
// forecasts locked in advance. The memorable thing is the seal: the newest sealed day's root,
// as the server recomputed it. Everything else is quiet. Every number is read from a record (the V2
// function's pulse, verify, feed and plans; the existing radar's public board); before the first sealed
// day the page says when the book opens, never a badge it has not earned. Voice: skill-zero-hype-authority.
import React, { useEffect, useRef, useState } from "react";
import { Award, Bell, Check, ChevronDown, ChevronLeft, ClipboardPaste, KeyRound, Lock, Mail, ShieldCheck, ShoppingBag, Store, TrendingUp } from "lucide-react";
import { Go, useGraph, useL } from "./kit";
import { StoreFront } from "./StoreFront.jsx";
import { SmartTip } from "./SmartTip.jsx";
import { EditorialProductImage } from "./EditorialImage.jsx";
import { TIPS, statusTip } from "../../lib/v2/tips.js";
import { CANCEL, GENESIS, HOME, anchorLine, ROUTES, countdown, envelopeSummary, hottestEnvelope, dmy, genesisOf, hashGroups, ilTime, liveLine, nextLock, noLockText, plansFrom, priceNote, runningList, sealState, sealStateLine, trustLine, trustedPulse, trustedVerify, waitingLine } from "../../lib/v2Home.js";
import { api, passkeysSupported, usePasskey as signWithPasskey } from "../../lib/v2/passkey.js";
import { cliCommand, loadRows, verifyRows } from "../../lib/v2/verify.js";
import { CLOUD } from "../../constants/cloud.js";
import { LIGHT_NAMES, SAMPLES, askAfterLink, goldLine, sampleLink, hypeUrl, inputOf, lightOf, matchOf, measuredOf, nameStepUrl, nameUrl, nextStepUrl, otherProductLine, readingOf, stopOf } from "../../lib/v2/trapCheck.js";
import { AREA_HE } from "../../lib/growth/radarAreas.js";
import { homeShelf } from "../../lib/v2/homeShelf.js";
import "./radarHome.css";
import { SectionBoundary as SB } from "../SectionBoundary.jsx";
import { SIGNIN_ORIGIN } from "../../lib/siteHosts.js";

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

/** The clock, ticking once a second (paused while the tab is hidden). */
function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) setNow(Date.now()); }, 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

const b64uBytes = (s) => Uint8Array.from(atob(String(s).replace(/-/g, "+").replace(/_/g, "/") + "===".slice((String(s).length + 3) % 4)), (c) => c.charCodeAt(0));

/** "Tell me when…": one browser alert, through the site's own worker (public/v2-watch-sw.js), used once. */
function WatchButton({ topic }) {
  const { L } = useL();
  const [state, setState] = useState("idle");
  // Already asked on this browser: its own push registration says so (nothing is kept on the page itself).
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

/** The Genesis Lock: before the first sealed day the seal card shows what is already live and when the first seal is written. */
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
      <p className="v2h-when">{next.state === "due" ? L(GENESIS.due, "The morning run is scheduled for 07:37 and has not finished yet. GitHub sometimes starts it hours late; the seal is written when it finishes.") : L(GENESIS.late, "GitHub sometimes starts it hours late; the seal is written when it finishes.")}</p>
      <ul className="v2h-seal-facts">
        {GENESIS.facts.map((f, i) => <li key={i}>{L(f, i === 0 ? "Every day links to the day before; a later change breaks the chain" : "The root, the signature and the Bitcoin anchoring appear here the moment the seal is written")}</li>)}
      </ul>
      <WatchButton topic="seal" />
      <button type="button" className="v2h-seal-link" onClick={onVerify} aria-haspopup="dialog">{L("לבדוק את הספר בדפדפן שלך", "Check the book in your own browser")}</button>
      <Go to="/ledger" className="v2h-seal-link">{L("ספר ההוכחות הפתוח: כל קביעה וכל ציון", "The open proof ledger: every call and every grade")}</Go>
    </aside>
  );
}

/** The seal: the newest sealed day's root in eight groups, and what the server recomputed about it. */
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
        <h2 id="v2h-seal-title">{L("ספר החתימות", "The sealed book")}</h2>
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
              : L(`${nf.format(sealed.claims || 0)} תחזיות ננעלו ביום הזה`, `${sealed.claims || 0} forecasts sealed that day`)}</li>
            <li>{sealed.signed ? L("נחתם בחתימה דיגיטלית", "Signed with a digital signature") : L("החתימה הדיגיטלית בדרך", "The digital signature is on its way")}{sealed.bitcoin && anchor?.d !== sealed.d ? L(` · נשלח לעיגון בביטקוין (${nf.format(sealed.bitcoin)})`, ` · sent to Bitcoin anchoring (${sealed.bitcoin})`) : ""}</li>
            {anchor ? <li className="v2h-anchor"><a href={anchor.href} target="_blank" rel="noopener noreferrer">{L(anchor.he, anchor.en)}</a></li> : null}
          </>
        ) : stateLine ? (
          <li>{L(stateLine.he, stateLine.en)}</li>
        ) : (
          <li>{L(`${waitingLine(pulse).he}. ${HOME.runNote} מאותו בוקר כל יום נקשר לקודם לו, וכל שינוי בדיעבד שובר את השרשרת.`, `${waitingLine(pulse).en}. The lock happens every morning after the radar's scan (around 07:37 Israel time, sometimes later). From then on every day links to the one before, and any later change breaks the chain.`)}</li>
        )}
      </ul>
      {sealed && genesisOf(pulse) === "grade" ? (
        <div className="v2h-first">
          <p>{pulse.nextGrade ? L(`המעטפה הראשונה נפתחת ב־${dmy(pulse.nextGrade)}: הציון בפומבי, גם אם היא מחטיאה.`, `The first envelope opens on ${pulse.nextGrade}: graded in public, misses included.`) : L("המעטפה הראשונה נפתחת ביום הציון שלה, בפומבי.", "The first envelope opens on its grading day, in public.")}</p>
          <WatchButton topic="grade" />
        </div>
      ) : null}
      <button type="button" className="v2h-seal-link" onClick={onVerify} aria-haspopup="dialog">{L("לבדוק את הספר בדפדפן שלך", "Check the book in your own browser")}</button>
      <Go to="/ledger" className="v2h-seal-link">{L("ספר ההוכחות הפתוח: כל קביעה וכל ציון", "The open proof ledger: every call and every grade")}</Go>
    </aside>
  );
}

const CHAIN_HE = { OK: "תקינה", BROKEN: "נשברה", EMPTY: "הספר עוד ריק" };
const SIG_HE = { OK: "תקינה", BAD: "שונה מהמפתח שנחתם ביום הראשון", OTHER_KEY: "חתומה במפתח אחר", NO_SIG: "ליום הזה אין חתימה", NO_KEY: "מפתח החתימה עוד בטעינה", UNSUPPORTED: "את Ed25519 בודקים בכרום, ספארי או פיירפוקס עדכניים" };
const BTC_HE = { ANCHORED: "מעוגן בבלוק של ביטקוין", PENDING: "נשלח ליומני הזמן; העיגון בבלוק בדרך", NONE: "עוד אין הוכחת זמן" };

/** The zero-trust check, in the visitor's own browser: the public rows, recomputed here (src/lib/v2/verify.js). */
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
      <p className="v2h-fine">{L("השורה הראשונה והשלישית שמחושבות חייבות להיות זהות לשורש ולחוליה הרשומים. לא נדרש שום פרט על אופן הבחירה.", "The first and third computed lines must equal the recorded root and chain. Nothing about how picks are made is needed.")}</p>
    </dialog>
  );
}

/** The verified numbers: each only from a graded record, each with where it comes from. */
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
          <h2 id="v2h-plans" className="v2h-h2">{L("מסלולים", "Plans")}</h2>
          <p className="v2h-sub">{L(`בשקלים, כולל הכול. ${HOME.cap}.`, "In shekels, everything included. First access cycle — limited to 100 active accounts.")}</p>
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
              {key === "free" ? L("פתיחת חשבון חינם", "Open a free account") : L(`בחירת ${plan.name}`, `Choose ${plan.name}`)}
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

function SignIn({ me }) {
  const { L } = useL();
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const signedIn = me && me.account;
  const go = async () => {
    // The passkeys are bound to the sign-in address (src/lib/siteHosts.js SIGNIN_ORIGIN): sign in there.
    if (typeof window !== "undefined" && window.location.origin !== SIGNIN_ORIGIN && !/^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)) { window.location.assign(`${SIGNIN_ORIGIN}/v2-account`); return; }
    if (!passkeysSupported()) { setMsg(L("הדפדפן הזה לא תומך במפתחות גישה. אפשר לפתוח את האתר בדפדפן עדכני.", "This browser does not support passkeys. Please open the site in a current browser.")); return; }
    setBusy(true); setMsg("");
    const o = await api("/auth/login/options", { method: "POST", body: {} });
    if (o.status !== 200) { setBusy(false); setMsg(L("הכניסה לא נפתחה. אפשר לנסות שוב.", "Sign-in did not open. Please try again.")); return; }
    let credential;
    try { credential = await signWithPasskey(o.data.publicKey); } catch { setBusy(false); setMsg(L("הכניסה בוטלה.", "Sign-in was cancelled.")); return; }
    const r = await api("/auth/login/verify", { method: "POST", body: { challengeId: o.data.challengeId, credential } });
    setBusy(false);
    if (r.status === 200) { window.location.assign("/v2-account"); return; }
    setMsg(L("המפתח לא התקבל. אם עוד אין לך חשבון, אפשר לפתוח אחד.", "The passkey was not accepted. If you have no account yet, you can open one."));
  };
  return (
    <section className="v2h-wrap v2h-signin" aria-labelledby="v2h-signin">
      <div>
        <h2 id="v2h-signin" className="v2h-h3"><KeyRound size={18} aria-hidden="true" /> {L("כניסה ביומטרית", "Biometric sign-in")}</h2>
        <p className="v2h-sub">{signedIn
          ? L(`החשבון שלך מחובר · מסלול ${me.account.tier === "business" ? "Business" : me.account.tier === "pro" ? "Pro" : "Free"}.`, `Your account is signed in · ${me.account.tier} plan.`)
          : L("טביעת אצבע, זיהוי פנים או קוד המכשיר. בלי סיסמה ובלי מייל.", "Fingerprint, face or the device code. No password, no e-mail.")}</p>
        {msg ? <p className="v2h-msg" role="status">{msg}</p> : null}
      </div>
      <div className="v2h-signin-actions">
        {signedIn ? <a className="v2h-btn" href="/v2-account">{L("לחשבון שלי", "My account")}</a> : (
          <>
            <button type="button" className="v2h-btn" onClick={go} disabled={busy}>{busy ? L("פותח…", "Opening…") : L("כניסה עם Passkey", "Sign in with a passkey")}</button>
            <a className="v2h-btn is-quiet" href="/v2-account">{L("פתיחת חשבון", "Open an account")}</a>
          </>
        )}
      </div>
    </section>
  );
}

// The live check at the top of the page (the owner, 30.11: "the check box right under the headline, a paste button
// inside it, a live example, a traffic light in one second"). A name or a link from any store or app (1.12) → the magic button's own
// rate-limited door → the two measures V2's trap warnings rest on (how many listings already sell its name, whether the
// world searches it with a buzz word), measured now. A measurement of this moment; the sealed forecasts are in the book.
async function getJson(url) {
  const r = await fetch(url, { headers: { accept: "application/json" }, credentials: "same-origin", cache: "no-store" });
  try { return await r.json(); } catch { return null; }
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
      // A short link (amzn.to, temu.to…): the server reads only its redirect's address, then the check runs on it.
      if (ask.kind === "short_link") {
        const after = askAfterLink(await getJson(ask.url));
        if (!after) { setSt({ phase: "stop", stop: stopOf(null, ask) }); return; }
        ask = after;
      }
      // A name is measured by itself first (its own phrase: sellers and buzz); the store's search is the fallback.
      const byName = nameUrl(ask) ? await getJson(nameUrl(ask)) : null;
      if (byName?.ok && byName.hype) {
        setSt({ phase: "done", reading: readingOf(byName), next: nameStepUrl(ask), byName: true, named: ask.named || "", from: ask.from || "" });
        return;
      }
      const first = await getJson(ask.url);
      const m = measuredOf(first, ask);
      if (!m) { setSt({ phase: "stop", stop: stopOf(first, ask) }); return; }
      const reading = readingOf(await getJson(hypeUrl(m.id)));
      // A reading of another product than the one typed gets no light: the visitor reads what was found instead.
      if (m.sure === false || matchOf(reading, ask) === false) { setSt({ phase: "stop", stop: otherProductLine(m, reading) }); return; }
      setSt({ phase: "done", reading, id: m.id, title: m.title, named: ask.named || "", from: ask.from || "" });
    } catch { setSt({ phase: "stop", stop: stopOf(null, ask) }); }
  }
  const paste = async () => {
    setHint("");
    try {
      const t = await navigator.clipboard.readText();
      if (t) { setText(t.slice(0, 600)); run(t); return; }
    } catch { /* the browser asks the visitor to paste herself */ }
    input.current?.focus();
    setHint(L("לחיצה ארוכה בתוך התיבה ואז ״הדבקה״.", "Long-press inside the box, then Paste."));
  };
  const [picked, setPicked] = useState(null);
  // A tile whose picture fails to load leaves the row: only real, loaded pictures are shown.
  const [noTile, setNoTile] = useState(() => new Set());
  const tap = (s) => { const link = sampleLink(s.item); setPicked(s.item); setText(link); run(link); };
  const r = st.reading;
  const light = r ? lightOf(r.level) : null;
  return (
    <div className="v2h-check">
      <form className="v2h-check-form" onSubmit={(e) => { e.preventDefault(); run(text); }}>
        <label className="v2h-sr" htmlFor="v2h-check-in">{L("שם מוצר או קישור מכל חנות", "A product name or a link from any store")}</label>
        <div className="v2h-check-field">
          <input ref={input} id="v2h-check-in" className="v2h-check-in" type="text" inputMode="search" autoComplete="off" enterKeyHint="go" maxLength={600} value={text} onChange={(e) => setText(e.target.value)} placeholder={L("שם מוצר או קישור מכל חנות", "A product name or a link from any store")} />
          <button type="button" className="v2h-paste" onClick={paste}><ClipboardPaste size={16} aria-hidden="true" /> {L("הדבקה", "Paste")}</button>
        </div>
        <button className="v2h-btn v2h-check-go" type="submit" disabled={st.phase === "busy"}>{st.phase === "busy" ? L("בודקת…", "Checking…") : L("בדיקה", "Check")}</button>
      </form>
      <div className="v2h-samples" role="group" aria-labelledby="v2h-samples-label">
        <p id="v2h-samples-label" className="v2h-samples-label">{L("לחצו לבדיקה מהירה", "Tap for a quick check")}</p>
        <div className="v2h-samples-row">
          {SAMPLES.filter((s) => !noTile.has(s.item)).map((s) => (
            <SmartTip key={s.item} text={L(TIPS.sample.he, TIPS.sample.en)} hoverOnly className="v2h-sample-tip">
              <button type="button" className={`v2h-sample${picked === s.item ? " is-picked" : ""}`} onClick={() => tap(s)} disabled={st.phase === "busy"} aria-pressed={picked === s.item}>
                <EditorialProductImage candidates={[s.img]} ratio="1 / 1" minWidth={200} eager cover="plain" onGiveUp={() => setNoTile((g) => new Set([...g, s.item]))} className="v2h-sample-pic" />
                <span className="v2h-sample-name">{L(s.he, s.en)}</span>
              </button>
            </SmartTip>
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

/** The verification badge's words: every part backed by a fresh record (src/lib/v2Home.js trustLine). */
function badgeText(board, L) {
  return trustLine(board).map((t) => L(t.he, t.en)).join(" · ");
}

const ROUTE_ICONS = { bag: ShoppingBag, store: Store, shield: ShieldCheck };

/** The three paths, one click each. */
function Router() {
  const { L } = useL();
  return (
    <nav className="v2h-wrap v2h-router" aria-label={L("לאן ממשיכים", "Where to next")}>
      {ROUTES.map((r) => {
        const inner = (
          <>
            <span className="v2h-route-icon" aria-hidden="true">{(() => { const I = ROUTE_ICONS[r.icon] || ShieldCheck; return <I size={22} strokeWidth={1.5} />; })()}</span>
            <span className="v2h-route-text">
              <span className="v2h-route-title">{L(r.he, r.en)}</span>
              <span className="v2h-route-line">{L(r.lineHe, r.lineEn)}</span>
            </span>
            <ChevronLeft className="v2h-route-arrow" size={18} aria-hidden="true" />
          </>
        );
        // A static page (the proof book at /v2) is a full page load; the app's own routes stay in the app.
        return r.page ? <a key={r.id} href={r.to} className="v2h-route">{inner}</a> : <Go key={r.id} to={r.to} className="v2h-route">{inner}</Go>;
      })}
    </nav>
  );
}

/**
 * From the videos to the shop (the owner, 4.12: "everything connected"): the products the reels show, one tap
 * each to its own page, where the disclosure, the store's dated price and the store link are. Only what the
 * public graph lists (src/lib/v2/homeShelf.js); nothing at all until a product with a clean picture is there.
 */
function Shelf() {
  const { L } = useL();
  const graph = useGraph();
  const items = homeShelf({ products: graph?.products, reels: graph?.reels });
  if (!items.length) return null;
  // The heading says what the row holds today: real deals only when the radar's price record found one.
  const deals = items.some((x) => x.deal);
  return (
    <section className="v2h-wrap v2h-shelf" aria-labelledby="v2h-shelf-title">
      <div className="v2h-shelf-head">
        <h2 id="v2h-shelf-title" className="v2h-h2">{deals ? L("מבצעים אמיתיים היום", "Real deals today") : L("מהסרטונים לחנות", "From the videos to the shop")}</h2>
        <Go to="/shop" className="v2h-text-link">{L("לכל המוצרים", "All the products")}</Go>
      </div>
      <p className="v2h-sub">{deals
        ? L("מחירים שהרדאר רשם היום מתחת למחיר הרגיל שלהם, לפי הרישום היומי שלו. אחריהם המוצרים מהסרטונים. כל אחד בדף משלו, עם המחיר בחנות והקישור אליה.", "Prices the radar recorded today under their usual price, by its own daily record. Then the products from the videos. Each on its own page, with the store's price and link.")
        : L("המוצרים מהסרטונים, כל אחד בדף משלו, עם המחיר בחנות והקישור אליה.", "The products from the videos, each on its own page, with the store's price and link.")}</p>
      <ul className="v2h-shelf-row">
        {items.map((x) => (
          <li key={x.id}>
            <Go to={x.to} className="v2h-shelf-item" data-product={x.id}>
              {/* The radar's own price record calls this price a real deal today (publicDiscovery.dealOf). */}
              {x.deal ? <span className="v2h-shelf-deal">{L(`${x.deal.pct}% מתחת לרגיל`, `${x.deal.pct}% under usual`)}</span> : null}
              <EditorialProductImage candidates={x.images} ratio="1 / 1" minWidth={200} cover="plain" className="v2h-shelf-pic" />
              <span className="v2h-shelf-name">{x.he}</span>
              {/* The price and its check day, each kept whole on its own line. */}
              {x.status ? <span className="v2h-shelf-status">{L(x.status.he, x.status.en).split(" · ").map((part, i) => <span key={i}>{part}</span>)}</span> : null}
            </Go>
          </li>
        ))}
      </ul>
      <p className="v2h-fine">{L("#פרסומת · קישורי שותפים בדף של כל מוצר", "#ad · affiliate links on each product's page")}</p>
    </section>
  );
}

// The gold envelope of the newest sealed day: its shop area, its window and its seal, never the product.
function GoldCard({ pulse }) {
  const { L } = useL();
  const g = goldLine(pulse?.gold, dmy);
  const area = g?.area ? AREA_HE[g.area] || null : null;
  return (
    <article className={`v2h-today-card v2h-gold is-${g?.state || "waiting"}`} aria-labelledby="v2h-gold">
      <h3 id="v2h-gold" className="v2h-today-title"><Award size={18} strokeWidth={1.5} aria-hidden="true" /> {L("מעטפת הזהב", "The gold envelope")}</h3>
      {g ? (
        <>
          <p className="v2h-gold-line">{L(g.he, g.en)}</p>
          {/* A quiet gold day is never a quiet radar (6.12, the owner: "why is the answer always still quiet?"): the
              envelope is the strictest call, and the same morning's sealed count comes from the pulse itself. */}
          {g.state === "quiet" && Number(pulse?.latest?.claims) > 0 && pulse?.latest?.d === pulse?.gold?.d ? (
            <p className="v2h-fine">{L(`מעטפת הזהב היא הקביעה הקפדנית ביותר, לכל היותר אחת ביום. באותו בוקר ננעלו בספר ${Number(pulse.latest.claims).toLocaleString("he-IL")} תחזיות אחרות של הרדאר, וכל אחת נבדקת בפומבי ביום שלה.`, `The gold envelope is the strictest call, at most one a day. The same morning ${Number(pulse.latest.claims).toLocaleString("en-US")} other forecasts were sealed in the book, each graded in public on its own day.`)}</p>
          ) : null}
          {g.area ? <p className="v2h-fine">{L(`תחום: ${area || g.area}`, `Area: ${g.area.replace(/[-_]/g, " ")}`)}</p> : null}
          {g.state === "open" ? <a className="v2h-btn" href="/v2-account#gold">{L("נעילה בלעדית למנוי Business", "Hold it alone (Business)")}</a> : null}
        </>
      ) : <p className="v2h-gold-line">{L("מעטפת הזהב הראשונה נחתמת ביום שכל הסימנים מסכימים. גלויים רק התחום, החלון והחתימה.", "The first gold envelope is sealed on the day every signal agrees. Only its area, window and seal are public.")}</p>}
    </article>
  );
}

/**
 * The frosted envelope (the owner, 30.11: "curiosity, a crisp number over frosted glass, one click"). The number is
 * the biggest measured change in orders since a seal among the radar's open envelopes; what is inside stays sealed
 * until its grading day. The picture behind the glass is abstract on purpose: a real photo of the sealed product,
 * even blurred, would sit in the page's code and give it away. With an open V2 gold envelope, its line leads.
 */
function EnvelopeCard({ board, pulse }) {
  const { L } = useL();
  const hot = hottestEnvelope(board);
  const all = envelopeSummary(board);
  const g = goldLine(pulse?.gold, dmy);
  const goldOpen = g && (g.state === "open" || g.state === "exclusive");
  if (board === undefined) return <div className="v2h-wrap"><div className="v2h-env is-loading" aria-hidden="true" /></div>;
  if (!hot && !goldOpen) return null;
  const sign = hot && hot.change > 0 ? "+" : "";
  return (
    <section className="v2h-wrap" aria-labelledby="v2h-env-title">
      <div className="v2h-env">
        <span className="v2h-env-art" aria-hidden="true"><i /><i /><i /></span>
        <div className="v2h-env-glass">
          <SmartTip text={L(TIPS.envelope.he, TIPS.envelope.en)} className="v2h-env-tip">
            <span id="v2h-env-title" className="v2h-env-kicker"><Award size={16} strokeWidth={1.5} aria-hidden="true" />{goldOpen ? L("מעטפת הזהב", "The gold envelope") : L("המעטפה החמה של הרדאר", "The radar's hottest envelope")}</span>
          </SmartTip>
          {hot ? (
            <>
              <span className="v2h-env-surge"><TrendingUp size={26} strokeWidth={1.5} aria-hidden="true" /><Ltr>{sign}{hot.change}%</Ltr></span>
              <span className="v2h-env-line">{L(`בהזמנות מאז הנעילה · יום ${hot.dayN} מתוך 14`, `in orders since the seal · day ${hot.dayN} of 14`)}</span>
              {all && all.count > 1 ? <span className="v2h-env-fine">{L(`השינוי הגדול מתוך ${all.count} מעטפות פתוחות · החציון: `, `The biggest change of ${all.count} open envelopes · the median: `)}<Ltr>{all.median > 0 ? "+" : ""}{all.median}%</Ltr>{all.below ? L(` · ${all.below} בירידה`, ` · ${all.below} falling`) : null}</span> : null}
            </>
          ) : <span className="v2h-env-line">{L(g.he, g.en)}</span>}
          <a className="v2h-btn is-quiet v2h-env-cta" href="/radar#envelopes">{L("לכל המעטפות החתומות", "All the sealed envelopes")}</a>
          {hot?.due ? <span className="v2h-env-fine">{L(`התוכן נפתח לכולם ב־${dmy(hot.due).replace(/\.\d{4}$/, "")}, פגיעה או החטאה`, `It opens to everyone on ${hot.due}, hit or miss`)}</span> : null}
        </div>
      </div>
    </section>
  );
}

/** What is running now: the radar's own exit signal for members, the sealed envelopes for everyone else. */
function Running({ board }) {
  const { L } = useL();
  const list = runningList(board, 4);
  const at = String(board?.at || "").slice(0, 10);
  return (
    <article className="v2h-today-card" aria-labelledby="v2h-running">
      <h3 id="v2h-running" className="v2h-today-title">{L("מה רץ עכשיו", "What is running now")}</h3>
      {board === undefined ? <div className="v2h-skel-list" aria-hidden="true"><span /><span /><span /></div> : list.items.length ? (
        <>
          <ul className="v2h-run-list">
            {list.items.map((x) => (
              <li key={x.key} className="v2h-run">
                {list.mode === "watch" ? (
                  <>
                    <span className="v2h-run-thumb" aria-hidden="true">{x.image ? <img src={x.image} alt="" width="48" height="48" loading="lazy" decoding="async" /> : null}</span>
                    <span className="v2h-run-main">
                      <span className="v2h-run-name" dir="ltr">{x.title}</span>
                      <SmartTip text={statusTip(x.badge) ? L(statusTip(x.badge).he, statusTip(x.badge).en) : null}><span className={`v2h-badge-status is-${x.badge.tone}`}>{L(x.badge.he, x.badge.en)}</span></SmartTip>
                    </span>
                    {x.id ? <a className="v2h-run-go" href={nextStepUrl(x.id)}>{L("לבדיקה", "Check")}</a> : null}
                  </>
                ) : (
                  <>
                    <span className="v2h-run-name"><Mail size={14} strokeWidth={1.5} aria-hidden="true" className="v2h-run-icon" />{L(`${x.kind} · נחתם ${dmy(x.sealed).replace(/\.\d{4}$/, "")}`, `${x.kind === "מוצר חדש" ? "New product" : "Sealed call"} · sealed ${x.sealed}`)}{x.change !== null ? <> · <Ltr>{x.change > 0 ? "+" : ""}{x.change}%</Ltr></> : null}</span>
                    <span className="v2h-pill is-sealed">{x.due ? L(`נפתח ${dmy(x.due).replace(/\.\d{4}$/, "")}`, `opens ${x.due}`) : L("חתום", "Sealed")}</span>
                  </>
                )}
              </li>
            ))}
          </ul>
          <p className="v2h-fine">{list.mode === "watch" ? L("נבדק מחדש כל בוקר, לפי ההזמנות בחנות.", "Checked again every morning, from the store's orders.") : L(`מעטפות חתומות של הרדאר הקיים: השינוי בהזמנות מאז הנעילה${at ? `, נמדד ב־${dmy(at).replace(/\.\d{4}$/, "")}` : ""}. התוכן נפתח לכולם ביום הציון, פגיעה או החטאה.`, `The existing radar's sealed envelopes: the change in orders since the seal${at ? `, measured ${at}` : ""}. What is inside opens to everyone on grading day, hit or miss.`)}</p>
          <Go to="/radar" className="v2h-text-link">{L("לכל המוצרים ברדאר", "Every product on the radar")}</Go>
        </>
      ) : <p className="v2h-gold-line">{L("עוד שקט. המעטפה הבאה נחתמת בריצת הבוקר.", "Quiet so far. The next envelope is sealed in the morning run.")}</p>}
    </article>
  );
}

/** "How the radar works": every long explanation, closed by default. */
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

export function RadarHome() {
  const { L } = useL();
  // The no-fixture guard: a future day, a malformed or placeholder-looking hash is never shown as a seal.
  const rawPulse = useJson("/api/v2/pulse");
  const pulse = rawPulse === undefined ? undefined : trustedPulse(rawPulse);
  const latest = Number(pulse?.sealedDays) > 0 ? pulse.latest?.d : null;
  const rawVerify = useJson(latest ? `/api/v2/verify/${latest}` : null);
  const verify = trustedVerify(rawVerify, latest);
  const board = useJson("/radar/board.json");
  const plans = useJson("/api/v2/plans");
  const me = useJson("/api/v2/me");
  const [howOpen, setHowOpen] = useState(false);
  const verifyRef = useRef(null);
  const openVerify = () => { const d = verifyRef.current; if (!d) return; if (typeof d.showModal === "function") d.showModal(); else d.setAttribute("open", ""); d.dispatchEvent(new Event("v2h-open")); };
  // The badge only after the server recomputed the whole chain; before the first sealed day, when it opens.
  const verified = Number(pulse?.sealedDays) > 0 && pulse?.chainOk === true;
  const openHow = () => {
    setHowOpen(true);
    requestAnimationFrame(() => document.getElementById("spec")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  const rk = `${board?.at || ""}|${pulse?.latest?.d || ""}|${pulse ? 1 : 0}`;
  return (
    <div className="v2h">
      {/* 1. Above the fold: the shop, the way a big fashion store opens (the owner, 6.12, with Terminal X's pages:
          "why is there a circle with the radar and then a circle with earrings at the top — it is not what I asked").
          The story circles left the home; the radar's check follows the shop as its own band. */}
      <SB name="StoreFront" reset={rk}><StoreFront /></SB>
      <section className="v2h-wrap v2h-hero" aria-labelledby="v2h-title">
        {/* The badge opens "how it works" once the server itself recomputed V2's chain; before that it is a plain pill. */}
        <SmartTip text={L(TIPS.verified.he, TIPS.verified.en)} className="v2h-badge-tip" label={L("מה זה אומר?", "What does it mean?")}>
          {verified ? <button type="button" className="v2h-badge" onClick={openHow} aria-controls="spec"><ShieldCheck size={16} strokeWidth={1.5} aria-hidden="true" /> {badgeText(board, L)}</button> : <span className="v2h-badge is-static"><ShieldCheck size={16} strokeWidth={1.5} aria-hidden="true" /> {badgeText(board, L)}</span>}
        </SmartTip>
        <h2 id="v2h-title" className="v2h-hero-h">{L(HOME.title, HOME.titleEn)}</h2>
        <HeroCheck />
      </section>
      {/* 1b. The frosted envelope: one number, one click. */}
      <SB name="EnvelopeCard" reset={rk}><EnvelopeCard board={board} pulse={pulse} /></SB>
      {/* 2. The three paths. */}
      <Router />
      {/* 2b. From the videos to the shop: the products the reels show, one tap each to its own page. */}
      <SB name="Shelf" reset={rk}><Shelf /></SB>
      {/* 3. Live today: the gold envelope, what is running, the day's seal. */}
      <section className="v2h-wrap v2h-today" aria-labelledby="v2h-today-title">
        <h2 id="v2h-today-title" className="v2h-h2">{L("חי היום", "Live today")}</h2>
        <div className="v2h-today-grid">
          <SB name="GoldCard" reset={rk}><GoldCard pulse={pulse} /></SB>
          <SB name="Running" reset={rk}><Running board={board} /></SB>
          <SB name="SealCard" reset={rk}>{pulse && genesisOf(pulse) === "seal" ? <GenesisCard pulse={pulse} onVerify={openVerify} /> : <SealCard pulse={pulse} verify={verify} onVerify={openVerify} />}</SB>
        </div>
      </section>
      {/* 4. Every long explanation, closed by default. */}
      <SB name="HowItWorks" reset={rk}><HowItWorks pulse={pulse} verify={verify} board={board} open={howOpen} onToggle={setHowOpen} /></SB>
      <VerifyPanel dialogRef={verifyRef} />
      <SB name="Plans" reset={rk}><Plans plans={plans} open={plans?.on === true} /></SB>
      <SignIn me={me} />
      <section className="v2h-wrap v2h-more-band" aria-labelledby="v2h-shop">
        <h2 id="v2h-shop" className="v2h-h3">{L("LikeLink ליוצרים ולחנויות", "LikeLink for creators and shops")}</h2>
        <p className="v2h-sub">{L("ההמלצות של היוצרים במקום אחד, עם קישור ישיר לחנות וגילוי נאות.", "Creators' picks in one place, with a direct store link and honest disclosure.")}</p>
        <nav className="v2h-links" aria-label={L("עוד ב־LikeLink", "More on LikeLink")}>
          <Go to="/shop">{L("ההמלצות של היוצרים", "Creators' picks")}</Go>
          <Go to="/radar">{L("הרדאר הקיים", "The existing radar")}</Go>
          <Go to="/magic">{L("כפתור הקסם", "The magic button")}</Go>
          <Go to="/join">{L("פתיחת סטודיו", "Open a studio")}</Go>
        </nav>
        <p className="v2h-fine">{L("הכתוב כאן הוא מידע ומדידות, וההחלטה מה לקנות ומה למכור שלכם. קישורים לחנויות הם קישורי שותפים.", "This is information and measurement; what to buy or sell is your call. Store links are affiliate links.")}</p>
      </section>
    </div>
  );
}
