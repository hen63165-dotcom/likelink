// /keys — the free check key (src/lib/keys/freeKey.js, api/_utils/keysHandler.mjs). One key per account: it answers
// whether a product's market is open, saturated or buzzing, by the radar's own rule, up to 50 checks a day. The
// radar's sealed forecasts before they open stay for paying subscribers (/v2-account). The key is shown once, here,
// and never stored; the page keeps nothing of it after the visit.
import React, { useEffect, useState } from "react";
import { Check, Copy, KeyRound, Lock } from "lucide-react";
import { getSessionToken } from "../../lib/auth.js";
import { CHECK_PATH, FREE_KEY, KEY_TERMS, PLANS_URL, RULE_TEXT, VERDICTS } from "../../lib/keys/freeKey.js";
import { API_V1, V1_ERRORS, V1_PATHS } from "../../lib/keys/apiV1.js";
import { Go, useL } from "./kit";
import { STUDIO_LOGIN, STUDIO_SIGNUP } from "./PublicShell";

const API = "/api/store?mode=keys";
const EXAMPLE = `{
  "ok": true,
  "input": { "kind": "name", "phrase": "moon lamp" },
  "market": "OPEN",
  "verdict": { "he": "מתחת לקו של הרדאר: …", "en": "Under the radar's line: …" },
  "conclusion": { "state": "INSUFFICIENT_DATA", "he": "…", "en": "…" },
  "demand": "NOT_MEASURED",
  "measured": { "listings": 412, "listingsFrom": "aliexpress", "buzz": [], "buzzFrom": "google_us_suggestions" },
  "measuredAt": "2026-12-07T10:00:00.000Z",
  "forecasts": "paid_only",
  "usage": { "today": 1, "perDay": ${FREE_KEY.perDay} }
}`;

const ERR_HE = {
  authentication_required: "צריך להתחבר כדי לקבל מפתח.",
  email_not_confirmed: "צריך לאשר את כתובת המייל של החשבון, ואז לחזור לכאן.",
  terms_required: "צריך לסמן שקראתם את התנאים.",
  storage_failed: "השמירה נכשלה. אפשר לנסות שוב בעוד רגע.",
};

/** ⚡ An instant key with no account and no e-mail (/api-keys): stored on the server as its hash only. */
function InstantKey() {
  const { L } = useL();
  const [accept, setAccept] = useState(false);
  const [st, setSt] = useState({ phase: "idle" });
  const [copied, setCopied] = useState("");
  const make = async () => {
    if (!accept || st.phase === "loading") return;
    setSt({ phase: "loading" });
    try {
      const r = await fetch(`${API}&op=instant`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ accept: true, terms: KEY_TERMS.version }) });
      const j = await r.json();
      if (!r.ok || !j?.ok) { setSt({ phase: "error", message: j?.message || "" }); return; }
      setSt({ phase: "done", key: j.key });
    } catch { setSt({ phase: "error", message: "" }); }
  };
  const config = (key) => JSON.stringify({ mcpServers: { "likelink-radar": { type: "http", url: "https://likelink.ai/mcp", headers: { Authorization: `Bearer ${key}` } } } }, null, 2);
  const copy = async (what, text) => { try { await navigator.clipboard.writeText(text); setCopied(what); } catch { setCopied(""); } };
  return (
    <section id="instant" className="lx-wrap mt-10" aria-labelledby="keys-instant">
      <div className="lx-card p-5 md:p-7" style={{ boxShadow: "none", border: "1px solid var(--lx-line)" }}>
        <h2 id="keys-instant" className="text-[22px] font-extrabold">{L("מפתח מיידי, בלי חשבון", "An instant key, no account")}</h2>
        <p className="mt-2 max-w-[62ch] text-[15px] leading-7">{L(`לוחצים ומקבלים מפתח על המסך. בלי מייל ובלי שם: בשרת נשמר רק ערך מגובב של המפתח. ${FREE_KEY.perDay} בקשות ביום, לאתר, ל־API ולסוכני AI דרך MCP.`, `Press and get a key on the screen. No e-mail, no name: the server keeps only the key's hash. ${FREE_KEY.perDay} requests a day, for the API and for AI agents over MCP.`)}</p>
        {st.phase === "done" ? (
          <div className="mt-4 grid gap-3">
            <p className="text-[13px] font-bold">{L("המפתח מוצג פעם אחת בלבד. שמרי אותו עכשיו:", "The key is shown once. Save it now:")}</p>
            <pre dir="ltr" className="overflow-x-auto rounded-xl p-3 text-[13px]" style={{ background: "#0b0b0b", color: "#e2e8f0" }}>{st.key}</pre>
            <button type="button" className="lx-btn lx-btn-ink" onClick={() => copy("key", st.key)}>{copied === "key" ? L("הועתק", "Copied") : L("העתקת המפתח", "Copy the key")}</button>
            <p className="text-[13px] font-bold">{L("הגדרה מוכנה ל־Claude Desktop או Cursor:", "Ready config for Claude Desktop or Cursor:")}</p>
            <pre dir="ltr" className="overflow-x-auto rounded-xl p-3 text-[12.5px]" style={{ background: "#0b0b0b", color: "#e2e8f0" }}>{config(st.key)}</pre>
            <button type="button" className="lx-btn lx-btn-ghost" onClick={() => copy("config", config(st.key))}>{copied === "config" ? L("הועתק", "Copied") : L("העתקת ההגדרה", "Copy the config")}</button>
          </div>
        ) : (
          <div className="mt-4 grid gap-3">
            <label className="flex items-start gap-2 text-[14px]" htmlFor="instant-accept">
              <input id="instant-accept" type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} />
              <span>{L("קראתי ואני מסכימה לתנאי המפתח החינמי שבהמשך העמוד", "I accept the free key's terms below")}</span>
            </label>
            <button type="button" className="lx-btn lx-btn-ink" onClick={make} disabled={!accept || st.phase === "loading"}>{st.phase === "loading" ? L("יוצרת מפתח…", "Creating…") : L("קבלת מפתח עכשיו", "Get a key now")}</button>
            {st.phase === "error" ? <p role="alert" className="text-[13.5px] font-bold" style={{ color: "#b42318" }}>{st.message || L("המפתח עוד לא נוצר. נסי שוב בעוד דקה.", "The key wasn't created yet. Try again in a minute.")}</p> : null}
          </div>
        )}
      </div>
    </section>
  );
}

export function KeysPage({ instant = false } = {}) {
  const { L, lang } = useL();
  const he = lang === "he";
  const [token, setToken] = useState(undefined);
  const [mine, setMine] = useState(null);
  const [fresh, setFresh] = useState(null);
  const [accept, setAccept] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [copied, setCopied] = useState(false);
  const [q, setQ] = useState("");
  const [trial, setTrial] = useState(null);

  const load = async (t) => {
    if (!t) return;
    const b = await fetch(`${API}&op=mine`, { headers: { Authorization: `Bearer ${t}` }, cache: "no-store" }).then((r) => r.json()).catch(() => null);
    setMine(b?.ok ? b.key : null);
  };
  useEffect(() => {
    let live = true;
    getSessionToken().catch(() => null).then((t) => { if (!live) return; setToken(t || null); load(t); });
    return () => { live = false; };
  }, []);

  const create = async () => {
    if (!accept || busy) return;
    setBusy(true); setMsg("");
    try {
      const r = await fetch(`${API}&op=create`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ accept: true, terms: KEY_TERMS.version }) });
      const b = await r.json().catch(() => ({}));
      if (b?.ok && b.key) { setFresh(b.key); setCopied(false); load(token); }
      else setMsg(L(ERR_HE[b?.error] || "יצירת המפתח נכשלה הפעם. אפשר לנסות שוב בעוד רגע.", "Making the key failed this time. Try again in a moment."));
    } catch { setMsg(L("החיבור נקטע. אפשר לנסות שוב בעוד רגע.", "The connection dropped. Try again in a moment.")); }
    setBusy(false);
  };
  const revoke = async () => {
    if (busy) return;
    setBusy(true); setMsg("");
    await fetch(`${API}&op=revoke`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: "{}" }).catch(() => null);
    setFresh(null); setTrial(null); await load(token); setBusy(false);
    setMsg(L("המפתח בוטל. אפשר להנפיק חדש בכל רגע.", "The key is closed. You can make a new one any time."));
  };
  const copy = async () => { try { await navigator.clipboard.writeText(fresh); setCopied(true); } catch { setCopied(false); } };
  const tryIt = async (e) => {
    e.preventDefault();
    if (!fresh || !q.trim()) return;
    setTrial({ loading: true });
    const b = await fetch(`${CHECK_PATH}?q=${encodeURIComponent(q.trim())}`, { headers: { Authorization: `Bearer ${fresh}` }, cache: "no-store" }).then((r) => r.json()).catch(() => null);
    setTrial(b || { ok: false });
  };

  const curl = `curl -H "Authorization: Bearer ${fresh ? `${fresh.slice(0, 8)}…` : "llf_…"}" \\\n  "https://likelink.ai${CHECK_PATH}?q=moon%20lamp"`;

  return (
    <>
      <section className="lx-profile">
        <div className="lx-wrap py-10 md:py-16">
          <p className="lx-kicker mb-3"><KeyRound size={14} aria-hidden="true" /> {L("מפתח בדיקה חינמי", "A free check key")}</p>
          <a className="inline-block py-2 underline font-bold" href={L("/radar-data?lang=he", "/radar-data?lang=en")}>{L("לנתוני העבר ולדוגמאות קוד בגישה ישירה", "Explore historical data and code samples without a key")}</a>
          <h1 className="lx-profile-name">{L("הרדאר עונה גם למערכת שלכם", "The radar answers your system too")}</h1>
          <p className="lx-profile-bio" style={{ fontSize: 16, maxWidth: "60ch" }}>
            {L(
              `מפתח אחד לכל חשבון, בחינם: שולחים שם של מוצר או קישור, ומקבלים מיד את מספר התוצאות לשם מול הקו של הרדאר, את סימני החיפוש, ומה אפשר להסיק מהם. עם אותו מפתח: GET /api/keys/passport?item=<מספר פריט> מחזיר את מה שהרדאר רשם על המודעה לאורך זמן (מחיר רגיל, נמוך וגבוה, ומצב ההזמנות). עד ${FREE_KEY.perDay} בדיקות ביום.`,
              `One key per account, free: send a product's name or link, and get at once the results count for the name against the radar's line, the search signs, and what can be concluded from them. The same key reads a listing's passport from the radar's memory. Up to ${FREE_KEY.perDay} answers a day.`,
            )}
          </p>
        </div>
      </section>

      <InstantKey />

      <section className="lx-wrap mt-10" aria-labelledby="keys-get">
        <h2 id="keys-get" className="lx-display text-[26px] md:text-[34px]">{L("המפתח שלכם", "Your key")}</h2>
        {token === undefined ? null : !token ? (
          <div className="mt-4 flex flex-wrap gap-3">
            <Go to={STUDIO_SIGNUP} className="lx-btn lx-btn-ink">{L("פתיחת חשבון בחינם", "Open a free account")}</Go>
            <Go to={STUDIO_LOGIN} className="lx-btn lx-btn-ghost">{L("כניסה לחשבון", "Log in")}</Go>
            <p className="lx-mute w-full text-[14px]">{L("אחרי הכניסה חוזרים לעמוד הזה ומקבלים את המפתח.", "After logging in, come back to this page for your key.")}</p>
          </div>
        ) : (
          <div className="mt-4 grid gap-4" style={{ maxWidth: 720 }}>
            {fresh ? (
              <div className="lx-card p-5" style={{ boxShadow: "none", border: "1px solid var(--lx-line-strong)" }} role="status">
                <p className="text-[15px] font-extrabold">{L("המפתח החדש שלכם. הוא מוצג עכשיו בלבד, אז שומרים אותו במקום בטוח:", "Your new key. It shows now only, so keep it somewhere safe:")}</p>
                <p className="mt-2 break-all font-mono text-[14px]" dir="ltr" style={{ background: "var(--lx-sunk)", padding: "10px 12px" }}>{fresh}</p>
                <button type="button" className="lx-btn lx-btn-ink mt-3" onClick={copy}>{copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />} {copied ? L("הועתק", "Copied") : L("העתקת המפתח", "Copy the key")}</button>
              </div>
            ) : mine ? (
              <div className="lx-card p-5" style={{ boxShadow: "none", border: "1px solid var(--lx-line)" }}>
                <p className="text-[15px] font-bold">{L(`המפתח הפעיל מתחיל ב־`, "Your live key starts with ")}<span dir="ltr" className="font-mono">{mine.prefix}…</span></p>
                <p className="lx-mute mt-1 text-[14px]">{L(`היום: ${mine.today} מתוך ${FREE_KEY.perDay} בדיקות.`, `Today: ${mine.today} of ${FREE_KEY.perDay} checks.`)}</p>
                <div className="mt-3 flex flex-wrap gap-3">
                  <button type="button" className="lx-btn lx-btn-ghost" onClick={create} disabled={!accept || busy}>{L("מפתח חדש במקומו", "A new key in its place")}</button>
                  <button type="button" className="lx-btn lx-btn-ghost" onClick={revoke} disabled={busy}>{L("ביטול המפתח", "Close the key")}</button>
                </div>
              </div>
            ) : null}
            {!fresh ? (
              <div>
                <label className="flex items-start gap-2 text-[14px] leading-6">
                  <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} className="mt-1" />
                  <span>{L("קראנו את התנאים שלמטה ואנחנו מסכימים להם", "We read the terms below and accept them")}</span>
                </label>
                {!mine ? <button type="button" className="lx-btn lx-btn-ink mt-3" onClick={create} disabled={!accept || busy}><KeyRound size={15} aria-hidden="true" /> {L("קבלת מפתח חינמי", "Get a free key")}</button> : null}
              </div>
            ) : null}
            {msg ? <p role="status" className="text-[14px] font-bold">{msg}</p> : null}
            {fresh ? (
              <form onSubmit={tryIt} className="grid gap-2">
                <label className="text-[14px] font-bold" htmlFor="keys-try">{L("נסו עכשיו: שם של מוצר או קישור", "Try it now: a product's name or link")}</label>
                <div className="flex flex-wrap gap-2">
                  <input id="keys-try" value={q} onChange={(e) => setQ(e.target.value)} placeholder="moon lamp" className="lx-input" style={{ flex: "1 1 240px", minHeight: 44, padding: "0 12px", border: "1px solid var(--lx-line-strong)" }} dir="auto" />
                  <button type="submit" className="lx-btn lx-btn-ink" disabled={!q.trim()}>{L("בדיקה", "Check")}</button>
                </div>
                {trial?.loading ? <p className="lx-mute text-[14px]">{L("בודקים…", "Checking…")}</p> : trial ? (
                  <p role="status" className="text-[15px] font-bold">{trial.ok ? `${trial.input?.phrase ? `${trial.input.phrase}: ` : ""}${he ? trial.verdict?.he : trial.verdict?.en}` : (he ? trial.message?.he : trial.message?.en) || L("הבדיקה חזרה ריקה הפעם.", "The check came back empty this time.")}</p>
                ) : null}
              </form>
            ) : null}
          </div>
        )}
      </section>

      <section className="lx-wrap mt-12" aria-labelledby="keys-answers">
        <h2 id="keys-answers" className="lx-display text-[26px] md:text-[34px]">{L("מה המפתח עונה", "What the key answers")}</h2>
        <ul className="mt-4 grid gap-3 md:grid-cols-2">
          {["OPEN", "SATURATED", "BUZZ", "UNMEASURED"].map((k) => (
            <li key={k} className="lx-card p-4" style={{ boxShadow: "none", border: "1px solid var(--lx-line)" }}>
              <p className="font-mono text-[13px] font-bold" dir="ltr">{k}</p>
              <p className="mt-1 text-[15px] leading-7">{he ? VERDICTS[k].he : VERDICTS[k].en}</p>
            </li>
          ))}
        </ul>
        <p className="lx-mute mt-3 max-w-3xl text-[14px] leading-7">{he ? RULE_TEXT.he : RULE_TEXT.en}</p>
      </section>

      <section className="lx-wrap mt-12" aria-labelledby="keys-how">
        <h2 id="keys-how" className="lx-display text-[26px] md:text-[34px]">{L("איך שולחים בדיקה", "How to send a check")}</h2>
        <pre className="mt-4 overflow-x-auto text-[13px] leading-6" dir="ltr" style={{ background: "var(--lx-sunk)", padding: "14px 16px" }}>{curl}</pre>
        <pre className="mt-3 overflow-x-auto text-[13px] leading-6" dir="ltr" style={{ background: "var(--lx-sunk)", padding: "14px 16px" }}>{EXAMPLE}</pre>
        <p className="lx-mute mt-3 max-w-3xl text-[14px] leading-7">{L(
          `שולחים מהשרת שלכם, עם הכותרת Authorization. מתקבל שם באנגלית, שם בעברית שהמילון של הרדאר מכיר, קישור לדף מוצר באליאקספרס או בכל חנות. עד ${FREE_KEY.perMinute} בדיקות בדקה. בזמן הסריקה של הבוקר (בערך 07:40–09:40 שעון ישראל) המפתח עונה ממדידות של חצי השעה האחרונה, כדי שהסריקה של הרדאר תרוץ במלואה.`,
          `Send from your own server, with the Authorization header. It takes an English name, a Hebrew name the radar's dictionary knows, or a link to a product page on AliExpress or any store. Up to ${FREE_KEY.perMinute} checks a minute. During the radar's morning reading (about 05:40–07:40 UTC) the key answers from readings of the last 30 minutes, so the radar's own reading runs in full.`,
        )}</p>
      </section>

      <section id="developers" className="lx-wrap mt-12" aria-labelledby="keys-dev">
        <h2 id="keys-dev" className="lx-display text-[26px] md:text-[34px]">{L("למפתחים ולסוכני AI", "For developers and AI agents")}</h2>
        <p className="mt-3 max-w-3xl text-[15px] leading-7">{L(
          "שלוש כתובות, מפתח אחד. כל ערך בתשובה אומר מה הוא (עובדה שנמדדה או סימן שנצפה) ואם הוא נמדד. מספר תוצאות הוא מספר תוצאות חיפוש, מצב הביקוש הוא מצב, וקריאה חסרה נשארת חסרה.",
          "Three addresses, one key. Every value in an answer says what it is (a measured fact or an observed sign) and whether it was measured. A results count is a count of search results, the demand state is a state, and a missing reading stays missing.",
        )}</p>
        <ul className="mt-4 grid gap-3 md:grid-cols-2">
          {[
                [`GET ${V1_PATHS.about}`, L("תיאור ה־API, הגבולות וקודי השגיאה. פתוח, בלי מפתח.", "The API's description, limits and error codes. Open, no key.")],
                [`GET ${V1_PATHS.check}?q=…`, L("קריאת הרדאר לשם מוצר או לקישור, נמדדת עכשיו.", "The radar's reading of a product name or link, measured now.")],
                [`GET ${V1_PATHS.passport}?item=…`, L("מה שזיכרון הרדאר מחזיק על מודעה אחת באליאקספרס: מתי נקראה, טווח המחירים שנרשם ומצב הביקוש.", "What the radar's memory holds of one AliExpress listing: when it was read, the recorded price range and the demand state.")],
                [`GET ${V1_PATHS.answer}?item=…&role=buy|sell|create`, L("כרטיס התשובה שדף הבדיקה באתר מציג למודעה, כנתונים: המסקנה, שלושת האורות, השלב כשהרדאר מדד אותו, וכמה מהמדידות נמדדו. אותו קוד, אותה תשובה.", "The answer card the site's check page shows for a listing, as data: the conclusion, its three lights, the stage when the radar measured it, and how many measurements were measured. The same code, the same answer.")],
                [`GET ${V1_PATHS.forecasts}`, L("התחזיות החתומות לפני הפתיחה: למנויים בתשלום.", "Sealed forecasts before they open: paying subscribers.")],
          ].map(([a, b]) => (
            <li key={a} className="lx-card p-4" style={{ boxShadow: "none", border: "1px solid var(--lx-line)", minWidth: 0 }}>
              <p className="font-mono text-[13px] font-bold" dir="ltr" style={{ overflowWrap: "anywhere" }}>{a}</p>
              <p className="mt-1 text-[15px] leading-7">{b}</p>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-[15px] leading-7">
          <a href={API_V1.openapi} className="font-bold underline" dir="ltr">OpenAPI 3.1</a>
          {L(" · הקובץ שכלי פיתוח וסוכני AI קוראים כדי להתחבר (למשל Actions של GPT או כלי של Claude).", " · the file developer tools and AI agents read to connect (GPT Actions or a Claude tool, for example).")}
        </p>
        <details className="mt-3">
          <summary className="cursor-pointer text-[15px] font-bold">{L("קודי השגיאה", "Error codes")}</summary>
          <ul className="mt-2 grid gap-1 text-[13.5px]" dir="ltr">
            {V1_ERRORS.map((e) => <li key={e.code}><span className="font-mono font-bold">{e.status} {e.code}</span> · {e.next}</li>)}
          </ul>
        </details>
        <p className="lx-mute mt-3 max-w-3xl text-[14px] leading-7">{L(
          "גבולות הידע: מודעה אחת לפי מספר הפריט שלה בחנות, אליאקספרס בלבד, מחירים בשקלים במשלוח לישראל. אותו מוצר אצל מוכר אחר הוא דרכון אחר.",
          "Limits of what is known: one listing by its store item number, AliExpress only, prices in shekels shipped to Israel. The same product at another seller is another passport.",
        )}</p>
      </section>

      <section id="mcp" className="lx-wrap mt-12" aria-labelledby="keys-mcp">
        <h2 id="keys-mcp" className="lx-display text-[26px] md:text-[34px]">{L("חיבור לסוכני AI (MCP)", "Connect AI agents (MCP)")}</h2>
        <p className="mt-3 max-w-[64ch] text-[15px] leading-7">{L("סוכני AI כמו Claude, ChatGPT ו־Cursor מתחברים לראדאר בכתובת אחת, ושואלים אותו בעצמם: האם השוק של מוצר רווי, האם מבצע אמיתי, ומה פתוח הבוקר. הבדיקה החיה משתמשת במפתח החינמי שלמעלה.", "AI agents such as Claude, ChatGPT and Cursor connect to the radar at one address and ask it themselves: is a product's market saturated, is a discount real, what is open this morning. The live check uses the free key above.")}</p>
        <pre dir="ltr" className="mt-3 overflow-x-auto rounded-2xl p-4 text-[13px]" style={{ background: "#0b0b0b", color: "#e2e8f0" }}>{`{
  "mcpServers": {
    "likelink-radar": {
      "type": "http",
      "url": "https://likelink.ai/mcp",
      "headers": { "Authorization": "Bearer llf_…" }
    }
  }
}`}</pre>
        <p className="lx-mute mt-2 text-[13px]" dir="ltr">get_open_market_products · check_product_saturation · verify_deal_authenticity · get_buyer_click_signal</p>
      </section>

      <section className="lx-wrap mt-12" aria-labelledby="keys-paid">
        <div className="lx-card p-5" style={{ boxShadow: "none", border: "1px solid var(--lx-line-strong)" }}>
          <h2 id="keys-paid" className="flex items-center gap-2 text-[20px] font-black"><Lock size={18} aria-hidden="true" /> {L("התחזיות החתומות: למנויים בתשלום", "The sealed forecasts: for paying subscribers")}</h2>
          <p className="mt-2 max-w-3xl text-[15px] leading-7">{L(
            "התחזיות שהרדאר נועל כל בוקר בביטקוין, לפני שהן נפתחות לכולם, זמינות למנויי Pro ו־Business. המפתח החינמי עונה על השוק של מוצר שאתם שולחים.",
            "The forecasts the radar locks in Bitcoin every morning, before they open to everyone, are for Pro and Business subscribers. The free key answers about the market of a product you send.",
          )}</p>
          <a href={PLANS_URL.replace("https://likelink2.vercel.app", "")} className="lx-btn lx-btn-ink mt-3">{L("למסלולים בתשלום", "See the paid plans")}</a>
        </div>
      </section>

      <section className="lx-wrap mt-12 mb-16" aria-labelledby="keys-terms">
        <h2 id="keys-terms" className="lx-display text-[22px] md:text-[28px]">{L("התנאים", "The terms")}</h2>
        <ul className="mt-3 grid gap-2">
          {(he ? KEY_TERMS.he : KEY_TERMS.en).map((t) => <li key={t} className="flex items-start gap-2 text-[14px] leading-7"><Check size={16} className="mt-1 shrink-0" aria-hidden="true" /> <span>{t}</span></li>)}
        </ul>
        <p className="lx-mute mt-2 text-[12px]" dir="ltr">{KEY_TERMS.version}</p>
      </section>
    </>
  );
}
