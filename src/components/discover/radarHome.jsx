// 🏠 The home page of LikeLink / Radar V2 (the owner, 29.11). One promise, readable in three seconds: product
// forecasts locked before the market moves. The memorable thing is the seal: the newest sealed day's root,
// as the server recomputed it. Everything else is quiet. Every number is read from a record (the V2
// function's pulse, verify, feed and plans; the existing radar's public board); before the first sealed
// day the page says when the book opens, never a badge it has not earned. Voice: skill-zero-hype-authority.
import React, { useEffect, useState } from "react";
import { KeyRound, Lock } from "lucide-react";
import { Go, useL } from "./kit";
import { HOME, dmy, envelopeLines, hashGroups, plansFrom, priceNote } from "../../lib/v2Home.js";
import { api, passkeysSupported, usePasskey as signWithPasskey } from "../../lib/v2/passkey.js";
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

/** The seal: the newest sealed day's root in eight groups, and what the server recomputed about it. */
function SealCard({ pulse, verify }) {
  const { L } = useL();
  const sealed = Number(pulse?.sealedDays) > 0 ? pulse.latest : null;
  const groups = hashGroups(verify?.root);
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
            <li>{L(`${nf.format(sealed.claims || 0)} תחזיות ננעלו ביום הזה`, `${sealed.claims || 0} forecasts sealed that day`)}</li>
            <li>{sealed.signed ? L("נחתם בחתימה דיגיטלית", "Signed with a digital signature") : L("החתימה הדיגיטלית בדרך", "The digital signature is on its way")}{sealed.bitcoin ? L(` · נשלח לעיגון בביטקוין (${nf.format(sealed.bitcoin)})`, ` · sent to Bitcoin anchoring (${sealed.bitcoin})`) : ""}</li>
          </>
        ) : (
          <li>{L(`${HOME.firstSeal}. מאותו בוקר כל יום נקשר לקודם לו, וכל שינוי בדיעבד שובר את השרשרת.`, "The first seal is written by the coming morning run. From then on every day links to the one before, and any later change breaks the chain.")}</li>
        )}
      </ul>
      <a className="v2h-seal-link" href="/v2">{L("לבדוק את הספר בדפדפן שלך", "Check the book in your own browser")}</a>
    </aside>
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
                    {p.link ? <a href={p.link}>{L("לרשומה בספר", "Open the record")}</a> : null}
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

export function RadarHome() {
  const { L } = useL();
  const pulse = useJson("/api/v2/pulse");
  const latest = Number(pulse?.sealedDays) > 0 ? pulse.latest?.d : null;
  const verify = useJson(latest ? `/api/v2/verify/${latest}` : null);
  const feed = useJson("/api/v2/feed");
  const board = useJson("/radar/board.json");
  const plans = useJson("/api/v2/plans");
  const me = useJson("/api/v2/me");
  const [specOpen, setSpecOpen] = useState(false);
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
              : <span className="v2h-pending">{pulse === undefined ? L("בודק את ספר החתימות…", "Checking the sealed book…") : L(HOME.firstSeal, "The first seal is written by the coming morning run")}</span>}
            <button type="button" className="v2h-link" onClick={openSpec} aria-controls="spec">{L(`${HOME.spec} ▾`, "Technical verification spec ▾")}</button>
          </div>
          <div className="v2h-cta">
            <a className="v2h-btn" href="/v2-account">{L("פתיחת חשבון עם Passkey", "Open an account with a passkey")}</a>
            <a className="v2h-btn is-quiet" href="#plans">{L("המסלולים", "Plans")}</a>
          </div>
        </div>
        <SealCard pulse={pulse} verify={verify} />
      </section>
      <div className="v2h-wrap"><Spec pulse={pulse} verify={verify} open={specOpen} onToggle={setSpecOpen} /></div>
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
