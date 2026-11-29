// 🏠 The home page of LikeLink / Radar V2 (the owner, 29.11). One promise, readable in three seconds: product
// forecasts locked before the market moves. The memorable thing is the seal: the newest sealed day's root,
// as the server recomputed it. Everything else is quiet. Every number is read from a record (the V2
// function's pulse, verify, feed and plans; the existing radar's public board); before the first sealed
// day the page says when the book opens, never a badge it has not earned. Voice: skill-zero-hype-authority.
import React, { useEffect, useRef, useState } from "react";
import { Bell, KeyRound, Lock, Share2 } from "lucide-react";
import { Go, useL } from "./kit";
import { GENESIS, HOME, countdown, dmy, envelopeLines, genesisOf, hashGroups, ilTime, liveLine, nextLock, noLockText, plansFrom, priceNote, trustedPulse, trustedVerify, waitingLine } from "../../lib/v2Home.js";
import { api, passkeysSupported, usePasskey as signWithPasskey } from "../../lib/v2/passkey.js";
import { cliCommand, loadRows, verifyRows } from "../../lib/v2/verify.js";
import { shareCard } from "../../lib/v2/proofCard.js";
import { CLOUD } from "../../constants/cloud.js";
import { TELEGRAM, goldLine, hypeUrl, inputOf, itemOf, readingOf, stopOf } from "../../lib/v2/trapCheck.js";
import { AREA_HE } from "../../lib/growth/radarAreas.js";
import "./radarHome.css";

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
    </aside>
  );
}

/** The seal: the newest sealed day's root in eight groups, and what the server recomputed about it. */
function SealCard({ pulse, verify, onVerify }) {
  const { L } = useL();
  const sealed = Number(pulse?.sealedDays) > 0 ? pulse.latest : null;
  const groups = hashGroups(verify?.root);
  const noLock = sealed?.lock === "NO_LOCK";
  return (
    <aside className="v2h-seal" aria-labelledby="v2h-seal-title" aria-live="polite">
      <div className="v2h-seal-head">
        <h2 id="v2h-seal-title">{L("ספר החתימות", "The sealed book")}</h2>
        <span className="v2h-seal-day">{sealed ? <Ltr>{dmy(sealed.d)}</Ltr> : L("לפני היום הראשון", "Before day one")}</span>
      </div>
      <p className="v2h-seal-label">{L("שורש היום", "The day's root")} <Ltr>SHA-256</Ltr></p>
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
            <li>{sealed.signed ? L("נחתם בחתימה דיגיטלית", "Signed with a digital signature") : L("החתימה הדיגיטלית בדרך", "The digital signature is on its way")}{sealed.bitcoin ? L(` · נשלח לעיגון בביטקוין (${nf.format(sealed.bitcoin)})`, ` · sent to Bitcoin anchoring (${sealed.bitcoin})`) : ""}</li>
          </>
        ) : (
          <li>{L(`${waitingLine(pulse).he}. ${HOME.runNote} מאותו בוקר כל יום נקשר לקודם לו, וכל שינוי בדיעבד שובר את השרשרת.`, `${waitingLine(pulse).en}. It runs right after the existing radar's morning run (scheduled for 07:37 Israel time; GitHub sometimes starts it late). From then on every day links to the one before, and any later change breaks the chain.`)}</li>
        )}
      </ul>
      {sealed && genesisOf(pulse) === "grade" ? (
        <div className="v2h-first">
          <p>{pulse.nextGrade ? L(`המעטפה הראשונה נפתחת ב־${dmy(pulse.nextGrade)}: הציון בפומבי, גם אם היא מחטיאה.`, `The first envelope opens on ${pulse.nextGrade}: graded in public, misses included.`) : L("המעטפה הראשונה נפתחת ביום הציון שלה, בפומבי.", "The first envelope opens on its grading day, in public.")}</p>
          <WatchButton topic="grade" />
        </div>
      ) : null}
      <button type="button" className="v2h-seal-link" onClick={onVerify} aria-haspopup="dialog">{L("לבדוק את הספר בדפדפן שלך", "Check the book in your own browser")}</button>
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
    <section className="v2h-wrap v2h-metrics" aria-labelledby="v2h-metrics">
      <h2 id="v2h-metrics" className="v2h-h3">{L("המדדים המאומתים", "The verified measures")}</h2>
      <div className="v2h-metric-grid">
        <div className="v2h-metric">
          <p className="v2h-metric-label">{L("ימי הקדמה לפני השוק · רדאר V2", "Lead time before the market · Radar V2")}</p>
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

function Spec({ pulse, verify, open, onToggle }) {
  const { L } = useL();
  const sealed = Number(pulse?.sealedDays) > 0 ? pulse.latest : null;
  return (
    <details className="v2h-spec" open={open} onToggle={(e) => onToggle(e.currentTarget.open)} id="spec">
      <summary>{L(HOME.spec, "Technical verification spec")} <span aria-hidden="true">▾</span></summary>
      <div className="v2h-spec-body">
        <ol>
          <li>{L("כל בוקר נשמרת טביעת אצבע של כל גיליון תחזיות, והטביעות של היום מצטרפות לשורש אחד.", "Every morning each forecast sheet is fingerprinted, and the day's fingerprints join one root.")}</li>
          <li>{L("השורש נקשר לשורש של אתמול. שינוי ביום קודם שובר את כל השרשרת שאחריו.", "The root links to yesterday's. A change to an earlier day breaks the whole chain after it.")}</li>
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

function Alerts({ feed, board }) {
  const { L } = useL();
  const posts = Array.isArray(feed?.posts) ? feed.posts.slice(0, 4) : [];
  const env = envelopeLines(board, 4);
  return (
    <section className="v2h-band" aria-labelledby="v2h-alerts">
      <div className="v2h-wrap">
        <h2 id="v2h-alerts" className="v2h-h2">{L("מה הרדאר אמר", "What the radar said")}</h2>
        <p className="v2h-sub">{L("עדכונים מהספר החתום, ומעטפות שהרדאר הקיים כבר נעל. מה שבפנים נפתח לכולם ביום הציון, פגיעה או החטאה.", "Updates from the sealed book, and envelopes the existing radar already sealed. What is inside opens to everyone on grading day, hit or miss.")}</p>
        <div className="v2h-alerts">
          <div>
            <h3 className="v2h-h3">{L("רדאר V2", "Radar V2")}</h3>
            {feed === undefined ? <p className="v2h-quiet">{L("טוען…", "Loading…")}</p> : posts.length ? (
              <ul className="v2h-list">
                {posts.map((p) => (
                  <li key={p.id}>
                    <time dateTime={p.at}><Ltr>{p.at ? new Date(p.at).toLocaleString("he-IL", { dateStyle: "short", timeStyle: "short" }) : ""}</Ltr></time>
                    <p>{p.text}</p>
                    <div className="v2h-post-actions">
                      {p.id ? <a href={`/proof/${p.id}`}>{L("לדף ההוכחה", "The proof page")}</a> : null}
                      {p.id ? <button type="button" className="v2h-share" onClick={() => shareCard(p)}><Share2 size={14} aria-hidden="true" /> {L("שיתוף כרטיס הוכחה", "Share a proof card")}</button> : null}
                    </div>
                  </li>
                ))}
              </ul>
            ) : <p className="v2h-quiet">{L("עוד שקט. העדכון הראשון מתפרסם אחרי הנעילה הראשונה.", "Quiet so far. The first update is published after the first seal.")}</p>}
          </div>
          <div>
            <h3 className="v2h-h3">{L("מעטפות חתומות", "Sealed envelopes")}</h3>
            {board === undefined ? <p className="v2h-quiet">{L("טוען…", "Loading…")}</p> : env.length ? (
              <ul className="v2h-list">
                {env.map((e, i) => (
                  <li key={`${e.sealed}-${i}`}>
                    <p className="v2h-env-head"><Lock size={14} aria-hidden="true" /> {e.kind}</p>
                    <p>{L(`נחתמה ב־${dmy(e.sealed)}`, `Sealed on ${dmy(e.sealed)}`)}{e.dayN ? L(` · יום ${e.dayN} מתוך 14`, ` · day ${e.dayN} of 14`) : ""}{e.due ? L(` · נפתחת ב־${dmy(e.due)}`, ` · opens ${dmy(e.due)}`) : ""}</p>
                    {Number.isFinite(e.change) ? <p className="v2h-measure">{L("ההזמנות מאז הנעילה: ", "Orders since the seal: ")}<Ltr>{`${e.change > 0 ? "+" : ""}${e.change}%`}</Ltr></p> : null}
                    {Number.isFinite(e.similar) ? <p className="v2h-measure">{L(`${nf.format(e.similar)} מודעות דומות בעולם ביום הנעילה`, `${e.similar} similar listings worldwide on the day of the seal`)}</p> : null}
                  </li>
                ))}
              </ul>
            ) : <p className="v2h-quiet">{L("עוד שקט. המעטפה הבאה נחתמת כשכל הסימנים מסכימים.", "Quiet so far. The next envelope is sealed when all the signals agree.")}</p>}
            <a className="v2h-more" href="/radar#envelopes">{L("כל המעטפות ברדאר", "Every envelope on the radar")}</a>
          </div>
        </div>
      </div>
    </section>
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
        </div>
        <div className="v2h-period" role="group" aria-label={L("תקופת חיוב", "Billing period")}>
          <button type="button" aria-pressed={period === "m"} onClick={() => setPeriod("m")}>{L("חודשי", "Monthly")}</button>
          <button type="button" aria-pressed={period === "y"} onClick={() => setPeriod("y")}>{L("שנתי", "Yearly")}</button>
        </div>
      </div>
      <div className="v2h-plan-grid">
        {list.map(([key, plan]) => (
          <article key={key} className={`v2h-plan${key === "pro" ? " is-mid" : ""}`} aria-labelledby={`v2h-plan-${key}`}>
            <h3 id={`v2h-plan-${key}`}>{plan.name}</h3>
            <p className="v2h-price"><Ltr>{ils(period === "m" ? plan.m : plan.y)}</Ltr></p>
            <p className="v2h-per">{L(priceNote(plan, period), plan.m > 0 ? (period === "m" ? "a month · renews monthly until cancelled" : "a year · one 12-month term, no automatic renewal") : "No payment, no card")}</p>
            <ul>{plan.gets.map((g) => <li key={g}>{g}</li>)}</ul>
            <a className={`v2h-btn${key === "free" ? " is-quiet" : ""}`} href={key === "free" ? "/v2-account" : `/v2-account?plan=${key}_${period}#plans`}>
              {key === "free" ? L("פתיחת חשבון חינם", "Open a free account") : L(`בחירת ${plan.name}`, `Choose ${plan.name}`)}
            </a>
          </article>
        ))}
      </div>
      <p className="v2h-fine">{open
        ? L("התשלום ל־LikeLink דרך PayPal. המסלול החודשי מתחדש עד ביטול; השנתי הוא תקופה אחת של 12 חודשים. ביטול בקליק אחד באזור החשבון.", "Payment to LikeLink through PayPal. Monthly renews until cancelled; yearly is one 12-month term. One-click cancel in the account area.")
        : L("הרכישה נפתחת בעמוד החשבון. ביטול בקליק אחד.", "Purchase opens on the account page. One-click cancel.")}{" "}<a href="/v2-terms">{L("תנאי השימוש", "Terms")}</a></p>
    </section>
  );
}

function SignIn({ me }) {
  const { L } = useL();
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const signedIn = me && me.account;
  const go = async () => {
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

// 🧪 The live trap check: a product name or an AliExpress link → the two measures V2's trap warnings rest on
// (how many listings already sell its name, whether the world searches it with a buzz word), measured now through
// the magic button's own rate-limited door. A measurement of this moment; the sealed forecasts are in the proof book.
async function getJson(url) {
  const r = await fetch(url, { headers: { accept: "application/json" }, credentials: "same-origin", cache: "no-store" });
  try { return await r.json(); } catch { return null; }
}
function TrapCheck({ pulse }) {
  const { L } = useL();
  const [text, setText] = useState("");
  const [st, setSt] = useState({ phase: "idle" });
  const gold = goldLine(pulse?.gold, dmy);
  async function run(e) {
    e.preventDefault();
    const input = inputOf(text);
    if (input.kind !== "link" && input.kind !== "words") { setSt({ phase: "stop", stop: stopOf(null, input) }); return; }
    setSt({ phase: "busy" });
    try {
      const first = await getJson(input.url);
      const id = itemOf(first);
      if (!id) { setSt({ phase: "stop", stop: stopOf(first, input) }); return; }
      const hype = await getJson(hypeUrl(id));
      setSt({ phase: "done", reading: readingOf(hype), stop: hype?.ok === false ? stopOf(hype, input) : null });
    } catch { setSt({ phase: "stop", stop: stopOf(null, input) }); }
  }
  const r = st.reading;
  return (
    <section className="v2h-wrap v2h-check" aria-labelledby="v2h-check">
      <h2 id="v2h-check" className="v2h-h3">{L("בדיקת מלכודת חיה", "Live trap check")}</h2>
      <p className="v2h-sub">{L("כתבי שם של מוצר או הדביקי קישור מאליאקספרס, וקבלי תוך שניות כמה השוק כבר רווי סביבו.", "Type a product name or paste an AliExpress link, and see within seconds how saturated its market already is.")}</p>
      <form className="v2h-check-form" onSubmit={run}>
        <label className="v2h-sr" htmlFor="v2h-check-in">{L("שם מוצר או קישור", "Product name or link")}</label>
        <input id="v2h-check-in" className="v2h-check-in" type="text" inputMode="search" autoComplete="off" maxLength={600} value={text} onChange={(e) => setText(e.target.value)} placeholder={L("למשל: מנורת לילה ירח", "e.g. moon night lamp")} />
        <button className="v2h-btn" type="submit" disabled={st.phase === "busy"}>{st.phase === "busy" ? L("בודקת…", "Checking…") : L("בדיקה", "Check")}</button>
      </form>
      <div className="v2h-check-out" aria-live="polite">
        {st.phase === "stop" && st.stop ? <p className="v2h-sub">{L(st.stop.he, st.stop.en)}</p> : null}
        {st.phase === "done" && r ? (
          <div className={`v2h-reading is-${r.tone}`}>
            <p className="v2h-reading-level">{L(r.he, r.en)}</p>
            <p className="v2h-sub">{L(r.hintHe, r.hintEn)}</p>
            <dl className="v2h-reading-facts">
              {r.phrase ? <><dt>{L("השם שנבדק", "Name checked")}</dt><dd><Ltr>{r.phrase}</Ltr></dd></> : null}
              {r.listings !== null ? <><dt>{L("מודעות דומות באליאקספרס", "Similar AliExpress listings")}</dt><dd><Ltr>{nf.format(r.listings)}</Ltr></dd></> : null}
            </dl>
            <p className="v2h-fine">{L("זו מדידה של הרגע. התחזיות החתומות, גם אזהרות המלכודת, נמצאות בספר ההוכחות ומקבלות ציון בפומבי.", "This is a measurement of this moment. The sealed forecasts, trap warnings included, are in the proof book and graded in public.")}</p>
          </div>
        ) : null}
        {st.phase === "done" || st.phase === "stop" ? (
          <div className="v2h-check-next">
            {gold ? <p className="v2h-sub">🥇 {L(gold.he, gold.en)}</p> : null}
            <div className="v2h-cta">
              {gold?.state === "open" ? <a className="v2h-btn" href="/v2-account#gold">{L("לפתוח את מעטפת הזהב", "Open the gold envelope")}</a> : null}
              <a className={`v2h-btn${gold?.state === "open" ? " is-quiet" : ""}`} href={TELEGRAM} rel="noopener">{L("עדכוני הבוקר בטלגרם", "Morning updates on Telegram")}</a>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}

// 🥇 The gold envelope of the newest sealed day: its shop area, its window and its seal, never the product.
function GoldCard({ pulse }) {
  const { L } = useL();
  const g = goldLine(pulse?.gold, dmy);
  if (!g) return null;
  const area = g.area ? AREA_HE[g.area] || null : null;
  return (
    <section className={`v2h-wrap v2h-gold is-${g.state}`} aria-labelledby="v2h-gold">
      <h2 id="v2h-gold" className="v2h-h3">🥇 {L("מעטפת הזהב", "The gold envelope")}</h2>
      <p className="v2h-gold-line">{L(g.he, g.en)}</p>
      {g.area ? <p className="v2h-sub">{L(`תחום: ${area || g.area}`, `Area: ${g.area.replace(/[-_]/g, " ")}`)}</p> : null}
      <p className="v2h-fine">{L("גלויים רק התחום, החלון והחתימה. המוצר נשאר במעטפה עד יום הפתיחה, ואז מקבל ציון בפומבי כמו כל תחזית.", "Only the area, the window and the seal are public. The product stays in the envelope until its opening day, then it is graded in public like every forecast.")}</p>
      {g.state === "open" ? <a className="v2h-btn" href="/v2-account#gold">{L("נעילה בלעדית למנוי Business", "Hold it alone (Business)")}</a> : null}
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
  const feed = useJson("/api/v2/feed");
  const board = useJson("/radar/board.json");
  const plans = useJson("/api/v2/plans");
  const me = useJson("/api/v2/me");
  const [specOpen, setSpecOpen] = useState(false);
  const verifyRef = useRef(null);
  const openVerify = () => { const d = verifyRef.current; if (!d) return; if (typeof d.showModal === "function") d.showModal(); else d.setAttribute("open", ""); d.dispatchEvent(new Event("v2h-open")); };
  // The badge only after the server recomputed the whole chain; before the first sealed day, when it opens.
  const verified = Number(pulse?.sealedDays) > 0 && pulse?.chainOk === true;
  const openSpec = () => {
    setSpecOpen(true);
    requestAnimationFrame(() => document.getElementById("spec")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  return (
    <div className="v2h">
      <section className="v2h-wrap v2h-hero" aria-labelledby="v2h-title">
        <div className="v2h-hero-text">
          <p className="v2h-brand">LikeLink · {L("רדאר V2", "Radar V2")}</p>
          <h1 id="v2h-title">{L(HOME.title, "Product forecasts, locked in advance")}</h1>
          <p className="v2h-lead">{L(HOME.lead, "Every morning Radar V2 marks products whose orders are starting to rise, before they become a trend.")}</p>
          <p className="v2h-sentence">{L(HOME.sentence, "Every forecast is locked before the market moves — with no way to edit or change it after the fact.")}</p>
          <p className="v2h-graded">{L(HOME.graded, "Every forecast is graded in public on the day set for it, misses included.")}</p>
          <div className="v2h-proof">
            {verified
              ? <button type="button" className="v2h-badge" onClick={openSpec} aria-controls="spec">{L(HOME.badge, "Cryptographically verified in advance ✓")}</button>
              : <span className="v2h-pending">{rawPulse === undefined ? L("בודק את ספר החתימות…", "Checking the sealed book…") : L(waitingLine(pulse).he, waitingLine(pulse).en)}</span>}
          </div>
          <div className="v2h-cta">
            <a className="v2h-btn" href="/v2-account">{L("פתיחת חשבון עם Passkey", "Open an account with a passkey")}</a>
            <a className="v2h-btn is-quiet" href="#plans">{L("המסלולים", "Plans")}</a>
          </div>
        </div>
        {pulse && genesisOf(pulse) === "seal" ? <GenesisCard pulse={pulse} onVerify={openVerify} /> : <SealCard pulse={pulse} verify={verify} onVerify={openVerify} />}
      </section>
      <TrapCheck pulse={pulse} />
      <GoldCard pulse={pulse} />
      <div className="v2h-wrap"><Spec pulse={pulse} verify={verify} open={specOpen} onToggle={setSpecOpen} /></div>
      <Metrics board={board} />
      <VerifyPanel dialogRef={verifyRef} />
      <Alerts feed={feed} board={board} />
      <Plans plans={plans} open={plans?.on === true} />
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
        <p className="v2h-fine">{L("אין באמור ייעוץ השקעות. קישורים לחנויות הם קישורי שותפים.", "Nothing here is investment advice. Store links are affiliate links.")}</p>
      </section>
    </div>
  );
}
