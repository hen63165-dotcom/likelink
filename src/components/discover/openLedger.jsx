// 📖 /ledger — "ספר ההוכחות הפתוח", the LikeLink Global Standard (the owner, 30.11). One page that shows the
// radar's record exactly as the sealed books say it: the hit rate (30 days and all time), the lead time, every
// graded call with its seal day and the Bitcoin block that holds that day's root, a certificate to share for
// every hit (and for every call sealed and still open), today's market pulse and the "before everyone" calls.
// Every number comes from src/lib/standard/openLedger.js over the radar's public records; nothing is typed in.
// Behind the radar's lock a call stays a sealed envelope until its grading day (radarGate.js), here too.
// Voice: skill-zero-hype-authority; the owner's rule of 16.11 (what IS, never "לא"/"אין"/"ללא").
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Activity, BookOpenCheck, Copy, Download, ExternalLink, FileCheck2, Hourglass, Link2, ListChecks, Lock, Send, Share2, ShieldCheck, Sparkles, TrendingUp } from "lucide-react";
import { Go, useL as useKitL } from "./kit";
import { plainWords } from "../../lib/radar/plainWords.js";

/** The site's language helper, every sentence in plain words (the owner, 3.12: books → lists, a root → a seal). */
function useL() {
  const x = useKitL();
  return useMemo(() => ({ ...x, L: (a, b) => plainWords(x.L(a, b)) }), [x.lang]); // eslint-disable-line react-hooks/exhaustive-deps
}
import { EditorialProductImage } from "./EditorialImage.jsx";
import { sanitizeBoard } from "../../lib/growth/radarBoard.js";
import { sparesCloud } from "../../lib/automation.js";
import { getSessionToken } from "../../lib/auth.js";
import { BASE } from "../../lib/basePath.js";
import { trustedPulse } from "../../lib/v2Home.js";
import { checkAnchor } from "../../lib/standard/anchorCheck.js";
import {
  COPY, KIND_EN, TREND_BOOKS, bitcoinOfDay, dmy, fmt, hitCertificate, israelDay, ledgerSummary, marketPulse, mergeAnchors,
  otherRecords, sealCertificate, shareText, signed, spotlight, telegramUrl, v2Status, whatsappUrl,
} from "../../lib/standard/openLedger.js";
import "./openLedger.css";

const PAGES = "https://hen63165-dotcom.github.io/likelink";
const Ltr = ({ children }) => <bdi dir="ltr">{children}</bdi>;
const short = (h) => (h ? `${h.slice(0, 8)}…${h.slice(-4)}` : "");

async function firstJson(urls) {
  for (const u of [...new Set(urls.filter(Boolean))]) {
    try {
      const res = await fetch(u, { cache: "no-cache", headers: { accept: "application/json" } });
      if (!res.ok) continue;
      return await res.json();
    } catch { /* an SPA fallback page or a network error: the next address */ }
  }
  return null;
}

/** The radar's board as the visitor may see it (the server first, then the public file), with its lock state. */
async function loadBoard() {
  // Our own automated checks read the public file, not the server (src/lib/automation.js).
  if (!sparesCloud()) try {
    const token = await getSessionToken().catch(() => null);
    const res = await fetch("/api/store?mode=radar-board", { cache: "no-store", headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (res.ok || res.status === 402) {
      const body = await res.json();
      const board = sanitizeBoard(res.ok ? body?.board : body?.teaser);
      if (board) return { board, locked: !res.ok };
    }
  } catch { /* the public file */ }
  const origin = typeof location !== "undefined" ? `${location.origin}${BASE}` : "";
  const raw = await firstJson([origin && `${origin}/radar/board.json`, `${PAGES}/radar/board.json`]);
  const board = sanitizeBoard(raw);
  return board ? { board, locked: raw?.teaser === true } : { board: null, locked: true };
}

function useLedgerData() {
  const [data, setData] = useState({ loading: true });
  useEffect(() => {
    let alive = true;
    const origin = typeof location !== "undefined" ? `${location.origin}${BASE}` : "";
    Promise.all([
      loadBoard(),
      firstJson([origin && `${origin}/radar/evidence.json`, `${PAGES}/radar/evidence.json`]),
      firstJson([`${PAGES}/ledger/anchors.json`, origin && `${origin}/ledger/anchors.json`]),
      firstJson(["/api/v2/pulse"]),
    ]).then(([b, evidence, archive, pulse]) => {
      if (!alive) return;
      const anchors = mergeAnchors(b.board?.anchors?.list, archive?.list);
      const p = trustedPulse(pulse);
      setData({ loading: false, board: b.board, locked: b.locked, evidence: evidence && Array.isArray(evidence.calls) ? evidence : null, anchors, v2: v2Status(p) });
    });
    return () => { alive = false; };
  }, []);
  return data;
}

// ───────────────────────────── The certificate as a picture ─────────────────────────────
function wrap(ctx, text, max) {
  const out = [];
  let line = "";
  for (const w of String(text).split(/\s+/)) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width > max && line) { out.push(line); line = w; } else line = t;
  }
  if (line) out.push(line);
  return out;
}
function drawCertificate(canvas, cert, he) {
  const W = 1080, H = 1350;
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#0e1a2b"; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "rgba(168,212,255,0.35)"; ctx.lineWidth = 2; ctx.strokeRect(48, 48, W - 96, H - 96);
  ctx.direction = he ? "rtl" : "ltr"; ctx.textAlign = he ? "right" : "left";
  const x = he ? W - 100 : 100;
  ctx.fillStyle = "#a8d4ff"; ctx.font = "600 36px Heebo, Inter, Arial, sans-serif";
  ctx.fillText(he ? "LikeLink Radar · תעודת חתימה" : "LikeLink Radar · Seal certificate", x, 150);
  ctx.fillStyle = "#eef3f8"; ctx.font = "700 62px 'Frank Ruhl Libre', Georgia, serif";
  let y = 290;
  for (const l of wrap(ctx, he ? cert.he : cert.en, W - 200).slice(0, 5)) { ctx.fillText(l, x, y); y += 84; }
  ctx.font = "500 36px Heebo, Inter, Arial, sans-serif"; ctx.fillStyle = "#c9d6e4";
  y += 30;
  const facts = [];
  if (cert.title) facts.push(cert.title.slice(0, 60));
  facts.push(he ? `נחתם ב־${dmy(cert.sealed)}` : `Sealed ${cert.sealed}`);
  if (cert.btc?.state === "ANCHORED") facts.push(he ? `שורש היום בבלוק ביטקוין ${fmt(cert.btc.height)}` : `The day's root in Bitcoin block ${cert.btc.height}`);
  if (cert.kind === "SEALED" && cert.due) facts.push(he ? `הציון בפומבי ב־${dmy(cert.due)}` : `Graded in public on ${cert.due}`);
  if (cert.kind === "HIT" && Number.isFinite(cert.base) && Number.isFinite(cert.final)) facts.push(he ? `הזמנות: ${fmt(cert.base)} → ${fmt(cert.final)}` : `Orders: ${cert.base} → ${cert.final}`);
  for (const f of facts) { ctx.fillText(f, x, y); y += 58; }
  ctx.fillStyle = "#a8d4ff"; ctx.font = "600 30px Inter, Heebo, Arial, sans-serif"; ctx.direction = "ltr"; ctx.textAlign = "left";
  ctx.fillText("likelink2.vercel.app/ledger", 100, H - 110);
}

// ───────────────────────────── Pieces ─────────────────────────────
function Tile({ label, value, sub, tone = "" }) {
  return (
    <div className={`lgr-tile ${tone}`}>
      <p className="lgr-tile-label">{label}</p>
      <p className="lgr-tile-value">{value}</p>
      {sub ? <p className="lgr-tile-sub">{sub}</p> : null}
    </div>
  );
}

function VerifyButton({ anchor, small = false }) {
  const { L } = useL();
  const [st, setSt] = useState(null);
  if (!anchor?.b64) return null;
  const run = async () => { setSt({ busy: true }); setSt(await checkAnchor(anchor).catch(() => ({ state: "EXPLORER_ERROR" }))); };
  const msg = !st || st.busy ? null
    : st.state === "VERIFIED" ? L(`נבדק עכשיו: שורש ${dmy(anchor.d)} מגיע לשורש המרקל של בלוק ${fmt(st.height)}`, `Checked now: the ${anchor.d} root reaches the Merkle root of block ${st.height}`)
      : st.state === "PENDING" ? L("ההוכחה עוד בדרך לבלוק", "The proof is still on its way to a block")
        : st.state === "EXPLORER_ERROR" ? L("סייר הבלוקים עונה לאט כרגע, אפשר לנסות שוב", "The block explorer is slow right now; try again")
          : L("התוצאה שונה מהבלוק: כדאי לבדוק ידנית בקובץ ההוכחה", "The result differs from the block: check the proof file by hand");
  return (
    <span className="lgr-verify">
      <button type="button" className={`lgr-chip ${small ? "is-small" : ""}`} onClick={run} disabled={st?.busy}><ShieldCheck size={small ? 14 : 15} aria-hidden="true" />{st?.busy ? L("בודקת…", "Checking…") : small ? L("בדיקה בביטקוין", "Check in Bitcoin") : L(COPY.verify.he, COPY.verify.en)}</button>
      {msg ? <span className={`lgr-verify-msg ${st.state === "VERIFIED" ? "is-ok" : ""}`} role="status">{msg}{st.state === "VERIFIED" ? <> · <a href={st.url} target="_blank" rel="noopener noreferrer"><Ltr>{short(st.merkleRoot)}</Ltr></a></> : null}</span> : null}
    </span>
  );
}

function BlockLink({ btc }) {
  const { L } = useL();
  if (btc?.state === "ANCHORED") return <a className="lgr-block" href={btc.url} target="_blank" rel="noopener noreferrer"><Link2 size={14} aria-hidden="true" />{L("בלוק", "Block")} <Ltr>{fmt(btc.height)}</Ltr></a>;
  if (btc?.state === "SEALED") return <span className="lgr-block is-wait"><Hourglass size={14} aria-hidden="true" />{L("נשלח היום לבלוק", "Sent today to a block")}</span>;
  return <a className="lgr-block is-wait" href="/radar#ledger"><Link2 size={14} aria-hidden="true" />{L("שורש היום בספר", "The day's root")}</a>;
}

function Certificate({ cert, focus }) {
  const { L, he, lang } = useL();
  const [note, setNote] = useState("");
  const ref = useRef(null);
  useEffect(() => { if (focus && ref.current) ref.current.scrollIntoView({ block: "center", behavior: "smooth" }); }, [focus]);
  const text = shareText(cert, lang);
  const bare = text.split("\n").slice(0, -1).join("\n");
  const copy = async () => { try { await navigator.clipboard.writeText(text); setNote(L(COPY.copied.he, COPY.copied.en)); } catch { setNote(text); } };
  const share = async () => {
    if (typeof navigator !== "undefined" && navigator.share) {
      try { await navigator.share({ title: L("תעודת חתימה של LikeLink", "LikeLink seal certificate"), text: bare, url: cert.url }); return; } catch { /* closed: copy instead */ }
    }
    copy();
  };
  const image = () => {
    const c = document.createElement("canvas");
    drawCertificate(c, cert, he);
    c.toBlob(async (blob) => {
      if (!blob) return;
      const file = new File([blob], `likelink-certificate-${cert.sealed}.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], text: bare }); return; } catch { /* download */ } }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }, "image/png");
  };
  return (
    <article ref={ref} id={cert.key} className={`lgr-cert ${cert.kind === "HIT" ? "is-hit" : ""} ${focus ? "is-focus" : ""}`}>
      <p className="lgr-cert-kicker"><FileCheck2 size={16} aria-hidden="true" />{L("LikeLink Radar · תעודת חתימה", "LikeLink Radar · Seal certificate")}</p>
      <h3 className="lgr-cert-line">{he ? cert.he : cert.en}</h3>
      <dl className="lgr-cert-facts">
        {cert.title ? <div><dt>{L("הקביעה", "The call")}</dt><dd>{cert.title}</dd></div> : <div><dt>{L("הקביעה", "The call")}</dt><dd>{L(`${cert.bookHe} · מעטפה חתומה`, `${cert.bookEn} · sealed envelope`)}</dd></div>}
        <div><dt>{L("נחתם", "Sealed")}</dt><dd><Ltr>{dmy(cert.sealed)}</Ltr></dd></div>
        {cert.kind === "SEALED" ? <div><dt>{L("עד עכשיו", "So far")}</dt><dd>{L(`יום ${cert.dayN ?? "?"} מתוך 14`, `Day ${cert.dayN ?? "?"} of 14`)}{Number.isFinite(cert.change) ? <> · {signed(cert.change)} {L("בהזמנות", "in orders")}</> : null}</dd></div> : null}
        {cert.kind === "HIT" ? <div><dt>{L("נמדד", "Measured")}</dt><dd>{fmt(cert.base)} → {fmt(cert.final)} ({signed(cert.growth)})</dd></div> : null}
        <div><dt>{L("ביטקוין", "Bitcoin")}</dt><dd><BlockLink btc={cert.btc} /></dd></div>
      </dl>
      <div className="lgr-actions">
        <button type="button" className="lgr-btn" onClick={share}><Share2 size={16} aria-hidden="true" />{L(COPY.share.he, COPY.share.en)}</button>
        <a className="lgr-chip" href={whatsappUrl(text)} target="_blank" rel="noopener noreferrer"><Send size={15} aria-hidden="true" />WhatsApp</a>
        <a className="lgr-chip" href={telegramUrl(cert.url, bare)} target="_blank" rel="noopener noreferrer"><Send size={15} aria-hidden="true" />Telegram</a>
        <button type="button" className="lgr-chip" onClick={copy}><Copy size={15} aria-hidden="true" />{L(COPY.copy.he, COPY.copy.en)}</button>
        <button type="button" className="lgr-chip" onClick={image}><Download size={15} aria-hidden="true" />{L(COPY.image.he, COPY.image.en)}</button>
        {cert.btc?.anchor ? <VerifyButton anchor={cert.btc.anchor} /> : null}
      </div>
      {note ? <p className="lgr-note" role="status">{note}</p> : null}
      <pre className="lgr-share-preview" aria-label={L("הטקסט לשיתוף", "The text to share")}>{text}</pre>
    </article>
  );
}

const SHORT = Object.freeze({ fresh: { he: "מוצר חדש", en: "new product" }, early: { he: "קביעה מוקדמת", en: "early call" }, kinds: { he: "סוג חדש", en: "new kind" }, stages: { he: "סוג בעלייה", en: "rising kind" }, prelaunch: { he: "לפני מכירה ראשונה", en: "before the first sale" } });

function AnchorDay({ a }) {
  return (
    <li>
      <span className="lgr-day"><Ltr>{dmy(a.d)}</Ltr></span>
      <code className="lgr-root"><Ltr>{short(a.sha256)}</Ltr></code>
      <span className="lgr-day-actions">
        <BlockLink btc={{ state: "ANCHORED", height: a.height, url: `https://mempool.space/block/${a.block}` }} />
        {a.b64 ? <a className="lgr-chip is-small" download={`likelink-radar-${a.d}.ots`} href={`data:application/octet-stream;base64,${a.b64}`}><Download size={14} aria-hidden="true" /><Ltr>.ots</Ltr></a> : null}
        <VerifyButton anchor={a} small />
      </span>
    </li>
  );
}

// ───────────────────────────── The page ─────────────────────────────
export default function LedgerPage() {
  const { L, he, lang } = useL();
  const data = useLedgerData();
  const focus = useMemo(() => { try { return new URLSearchParams(location.search).get("c") || ""; } catch { return ""; } }, []);
  const today = israelDay();
  const s = useMemo(() => (data.loading ? null : ledgerSummary({ board: data.board, evidence: data.evidence, today })), [data, today]);
  const pulse = useMemo(() => (data.board ? marketPulse(data.board, { locked: data.locked }) : null), [data]);
  const spot = useMemo(() => (data.board ? spotlight(data.board, lang, { locked: data.locked }) : { mode: "EMPTY", items: [] }), [data, lang]);
  const anchors = data.anchors || [];
  const hitCerts = useMemo(() => (s ? s.rows.map((r) => hitCertificate(r, { anchors, board: data.board })).filter(Boolean) : []), [s, anchors, data.board]);
  const sealCerts = useMemo(() => (spot.mode === "SEALED" ? spot.items.map((e, i) => sealCertificate(e, i, { anchors, board: data.board })).filter(Boolean) : []), [spot, anchors, data.board]);
  const others = useMemo(() => otherRecords(data.board), [data.board]);
  const [picked, setPicked] = useState("");

  if (data.loading) return <main className="lgr" aria-busy="true"><div className="lgr-wrap lgr-hero"><p className="lgr-kicker">{L(COPY.kicker.he, COPY.kicker.en)}</p><h1>{L(COPY.title.he, COPY.title.en)}</h1><p className="lgr-lead">{L("טוענת את הרשומות החתומות…", "Loading the sealed records…")}</p></div></main>;
  const first = s?.firstGrade;
  const building = L("נבנה", "Building");
  const firstLine = first ? L(`הציון הראשון ב־${dmy(first)}`, `The first grade on ${first}`) : "";
  const rate = (r) => (r === null ? null : `${r}%`);
  const span = anchors.length ? { from: anchors.at(-1), to: anchors[0] } : null;
  const certs = hitCerts.length ? hitCerts : sealCerts;
  const chosen = certs.find((c) => c.key === picked) || certs.find((c) => c.key === focus) || certs[0] || null;
  const FASTEST = pulse ? (
<Tile label={L("התחום המאיץ היום", "Fastest-accelerating area today")}
              value={pulse.fastest ? (he ? pulse.fastest.he : pulse.fastest.en) : pulse.fastestLocked ? <Go to="/radar" className="lgr-open"><Lock size={16} aria-hidden="true" />{L("פתוח בניסיון של 7 ימים", "Open in the 7-day trial")}</Go> : "—"}
              sub={pulse.fastest ? L(`חציון ${signed(pulse.fastest.medianWeekPct)} בשבוע, ${pulse.fastest.kinds} סוגים`, `median ${pulse.fastest.medianWeekPct}% a week, ${pulse.fastest.kinds} kinds`) : L("לפי קצב ההזמנות של הסוגים שהרדאר קורא", "By the order pace of the kinds the radar reads")} />
  ) : null;
  const openCert = (key) => { setPicked(key); setTimeout(() => document.getElementById("cert")?.scrollIntoView({ behavior: "smooth", block: "start" }), 30); };

  return (
    <main className="lgr" dir={he ? "rtl" : "ltr"}>
      <header className="lgr-wrap lgr-hero">
        <p className="lgr-kicker"><BookOpenCheck size={16} aria-hidden="true" />{L(COPY.kicker.he, COPY.kicker.en)}</p>
        <h1>{L(COPY.title.he, COPY.title.en)}</h1>
        <p className="lgr-lead">{L(COPY.lead.he, COPY.lead.en)}</p>
        {data.board?.ledger?.sha256 ? <p className="lgr-meta"><span>{L("השורש של היום", "Today's root")}</span> · <Ltr>{dmy(data.board.ledger.d)}</Ltr> · <code><Ltr>{short(data.board.ledger.sha256)}</Ltr></code> · <bdi>{L(`${data.board.ledger.count} ספרים`, `${data.board.ledger.count} books`)}</bdi></p> : null}
      </header>

      {pulse ? (
        <section className="lgr-wrap lgr-section" aria-labelledby="lgr-pulse">
          <div className="lgr-head"><h2 id="lgr-pulse"><Activity size={20} aria-hidden="true" />{L(COPY.pulse.he, COPY.pulse.en)}</h2>{pulse.readAt ? <p className="lgr-head-note">{L("קריאת הבוקר", "The morning reading")} · <Ltr>{dmy(pulse.readDay)} {new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(pulse.readAt))}</Ltr></p> : null}</div>
          <div className="lgr-strip">
            {pulse.fastest ? FASTEST : null}
            <Tile label={L("מוצרים חדשים שנחתמו היום", "New products sealed today")} value={fmt(pulse.flaggedToday)} sub={pulse.flaggedToday ? L("כל אחד נחתם מראש ונבדק אחרי 14 יום", "Each sealed in advance, graded after 14 days") : L("היום עוד שקט: הקביעה הבאה נחתמת כשכל הבדיקות מסכימות", "Quiet today: the next call is sealed when every check agrees")} />
            {pulse.rising !== null ? <Tile label={L("סוגים בעלייה היום", "Kinds rising today")} value={fmt(pulse.rising)} sub={L(`${fmt(pulse.passed ?? 0)} עברו את השער${pulse.keptOut?.world ? ` · ${pulse.keptOut.world} כבר מוכרים בעולם` : ""}${pulse.keptOut?.israel ? ` · ${pulse.keptOut.israel} כבר הגיעו לישראל` : ""}`, `${pulse.passed ?? 0} passed the gate${pulse.keptOut?.world ? ` · ${pulse.keptOut.world} already known worldwide` : ""}${pulse.keptOut?.israel ? ` · ${pulse.keptOut.israel} already in Israel` : ""}`)} /> : null}
            {pulse.firstListings !== null ? <Tile label={L("רשימות ראשונות היום", "First listings today")} value={fmt(pulse.firstListings)} sub={L(`מ־${fmt(pulse.stores ?? 0)} חנויות, לפני המכירה הראשונה`, `from ${pulse.stores ?? 0} stores, before the first sale`)} /> : null}
            {pulse.demandFaster !== null ? <Tile label={L("ביקוש מהיר מהמוכרים", "Demand faster than sellers")} value={fmt(pulse.demandFaster)} sub={L(`מתוך ${fmt(pulse.supplyMeasured ?? 0)} סוגים שנמדדו`, `of ${pulse.supplyMeasured ?? 0} kinds measured`)} /> : null}
            {!pulse.fastest ? FASTEST : null}
          </div>
          {pulse.kindsRead || pulse.worldCategories ? <p className="lgr-foot">{L(`נקראו הבוקר ${fmt(pulse.kindsRead ?? 0)} סוגים ו־${fmt(pulse.worldCategories ?? 0)} קטגוריות עולמיות של אליאקספרס.`, `Read this morning: ${pulse.kindsRead ?? 0} kinds and ${pulse.worldCategories ?? 0} AliExpress world categories.`)}</p> : null}
        </section>
      ) : null}

      <section className="lgr-wrap lgr-section" aria-labelledby="lgr-record">
        <div className="lgr-slab">
          <h2 id="lgr-record" className="lgr-slab-title"><ShieldCheck size={20} aria-hidden="true" />{L("הרקורד המאומת", "The verified record")}</h2>
          <div className="lgr-grid">
            <Tile tone="on-slab" label={`${L(COPY.rate.he, COPY.rate.en)} · ${L(COPY.rolling.he, COPY.rolling.en)}`} value={rate(s.rolling.rate) ?? building} sub={<>{L(`${fmt(s.rolling.hits)} פגיעות מתוך ${fmt(s.rolling.graded)} ציונים`, `${s.rolling.hits} hits of ${s.rolling.graded} grades`)}{s.rolling.rate === null && firstLine ? <><br />{firstLine}</> : null}</>} />
            <Tile tone="on-slab" label={`${L(COPY.rate.he, COPY.rate.en)} · ${L(COPY.allTime.he, COPY.allTime.en)}`} value={rate(s.allTime.rate) ?? building} sub={<>{L(`${fmt(s.allTime.hits)} פגיעות מתוך ${fmt(s.allTime.graded)} ציונים`, `${s.allTime.hits} hits of ${s.allTime.graded} grades`)}{s.allTime.rate === null && firstLine ? <><br />{firstLine}</> : null}</>} />
            <Tile tone="on-slab" label={L(COPY.lead2.he, COPY.lead2.en)} value={s.lead.mean !== null ? L(`${s.lead.mean} ימים`, `${s.lead.mean} days`) : building} sub={s.lead.n ? L(`חציון ${s.lead.median} ימים · ${s.lead.n} פגיעות עם קריאות יומיות`, `median ${s.lead.median} days · ${s.lead.n} hits with daily readings`) : L(COPY.leadHow.he, COPY.leadHow.en)} />
            <Tile tone="on-slab" label={L(COPY.btc.he, COPY.btc.en)} value={fmt(anchors.length)} sub={span ? <>{L("מ־", "From ")}<Ltr>{dmy(span.from.d)}</Ltr>{L(" עד ", " to ")}<Ltr>{dmy(span.to.d)}</Ltr><br />{L("בלוקים ", "Blocks ")}<span className="lgr-nowrap"><Ltr>{fmt(span.from.height)}–{fmt(span.to.height)}</Ltr></span></> : null} />
            <Tile tone="on-slab" label={L("קביעות חתומות ממתינות לציון", "Sealed calls awaiting a grade")} value={`${fmt(s.open)}${s.books.fresh.capped ? "+" : ""}`} sub={first ? L(`הציון הראשון ב־${dmy(first)}`, `The first grade on ${first}`) : null} />
            {data.v2 && data.v2.sealedDays > 0 ? <Tile tone="on-slab" label={L("רדאר V2 · טענות חתומות", "Radar V2 · sealed claims")} value={fmt(data.v2.claims)} sub={L(`נחתמו ב־${dmy(data.v2.latest)}${data.v2.nextGrade ? ` · הציון הראשון ב־${dmy(data.v2.nextGrade)}` : ""}`, `Sealed on ${data.v2.latest}${data.v2.nextGrade ? ` · the first grade on ${data.v2.nextGrade}` : ""}`)} /> : null}
          </div>
          <p className="lgr-slab-note">{L(`אחוז הפגיעה מחושב מהספרים שהציונים שלהם פתוחים לכולם: ${Object.values(TREND_BOOKS).map((b) => b.he).join(", ")}. כל ספר לפי הכלל החתום שלו.`, `The hit rate is computed over the books whose grades are open to everyone: ${Object.values(TREND_BOOKS).map((b) => b.en).join(", ")}. Each book by its own sealed rule.`)}</p>
        </div>
      </section>

      <section className="lgr-wrap lgr-section" aria-labelledby="lgr-before">
        <div className="lgr-head"><h2 id="lgr-before"><Sparkles size={20} aria-hidden="true" />{L(COPY.before.he, COPY.before.en)}</h2></div>
        <p className="lgr-sub">{spot.mode === "OPEN" ? L(COPY.beforeLead.he, COPY.beforeLead.en) : L(COPY.sealedLead.he, COPY.sealedLead.en)}</p>
        {spot.items.length ? (
          <div className="lgr-cards">
            {spot.mode === "OPEN" ? spot.items.map((it) => (
              <article key={it.id} className="lgr-card">
                <EditorialProductImage candidates={[it.image]} alt={it.title} ratio="1 / 1" cover="plain" />
                <div className="lgr-card-body">
                  <h3>{it.title}</h3>
                  <p className="lgr-why">{it.why}</p>
                  <p className="lgr-card-meta">{L(`נחתם ב־${dmy(it.called)} · הציון ב־${dmy(it.due)}`, `Sealed ${it.called} · graded ${it.due}`)}</p>
                  <div className="lgr-actions">
                    {it.buy ? <a className="lgr-chip" href={it.buy} target="_blank" rel="noopener noreferrer sponsored"><ExternalLink size={15} aria-hidden="true" />{L("לחנות", "To the store")}</a> : null}
                    {it.check ? <Go to={it.check} className="lgr-chip"><ShieldCheck size={15} aria-hidden="true" />{L("בדיקה בכפתור הקסם", "Check with the magic button")}</Go> : null}
                  </div>
                </div>
              </article>
            )) : spot.items.map((e) => {
              const btc = bitcoinOfDay(e.sealed, anchors, data.board);
              return (
                <article key={e.key} className="lgr-card is-sealed">
                  <div className="lgr-envelope" aria-hidden="true"><Lock size={28} /></div>
                  <div className="lgr-card-body">
                    <h3>{L(`מעטפה חתומה · ${SHORT[e.book]?.he || "קביעה"}`, `Sealed envelope · ${SHORT[e.book]?.en || "call"}`)}</h3>
                    <p className="lgr-why">{[
                      e.areaHe ? L(`תחום: ${e.areaHe}`, `Area: ${KIND_EN[e.area] || e.area}`) : null,
                      Number.isFinite(e.pace) ? L(`קצב היום ${signed(e.pace)} בשבוע`, `pace today ${e.pace > 0 ? "+" : ""}${e.pace}% a week`) : null,
                      Number.isFinite(e.change) ? L(`${signed(e.change)} בהזמנות מאז החתימה`, `${e.change > 0 ? "+" : ""}${e.change}% in orders since the seal`) : null,
                    ].filter(Boolean).join(" · ")}</p>
                    <p className="lgr-card-meta">{L(`נחתם ב־${dmy(e.sealed)} · יום ${e.dayN ?? "?"} מתוך 14 · נפתח ב־${dmy(e.due)}`, `Sealed ${e.sealed} · day ${e.dayN ?? "?"} of 14 · opens ${e.due}`)}</p>
                    <div className="lgr-actions"><BlockLink btc={btc} /><button type="button" className="lgr-chip" onClick={() => openCert(e.key)}><FileCheck2 size={15} aria-hidden="true" />{L("תעודת החתימה", "The seal certificate")}</button></div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : <p className="lgr-empty">{L("היום עוד שקט: הקביעה הבאה נחתמת כשכל הבדיקות מסכימות.", "Quiet today: the next call is sealed when every check agrees.")}</p>}
        {spot.mode === "SEALED" ? <p className="lgr-foot"><Go to="/radar" className="lgr-open"><Lock size={15} aria-hidden="true" />{L("פתיחת המעטפות עכשיו: ניסיון של 7 ימים ברדאר", "Open the envelopes now: a 7-day radar trial")}</Go></p> : <p className="lgr-foot">{L("#פרסומת · כפתור החנות הוא קישור שותפים", "#ad · the store button is an affiliate link")}</p>}
      </section>

      <section className="lgr-wrap lgr-section" id="cert" aria-labelledby="lgr-certs">
        <div className="lgr-head"><h2 id="lgr-certs"><FileCheck2 size={20} aria-hidden="true" />{L(COPY.certs.he, COPY.certs.en)}</h2></div>
        <p className="lgr-sub">{hitCerts.length ? L("תעודה לכל קביעה שקיבלה ציון פגיעה: מתי נחתמה, כמה ימים לפני הזינוק בהזמנות, ובאיזה בלוק ביטקוין שמור היום שלה.", "A certificate for every call graded a hit: when it was sealed, how many days before the surge in orders, and which Bitcoin block holds its day.")
          : L(`תעודת פגיעה נוצרת ביום שבו קביעה מקבלת ציון פגיעה${first ? `, החל מ־${dmy(first)}` : ""}. עד אז: תעודת חתימה לכל קביעה פתוחה, עם יום החתימה והבלוק שלו.`, `A hit certificate is made on the day a call is graded a hit${first ? `, from ${first}` : ""}. Until then: a seal certificate for every open call, with its seal day and block.`)}</p>
        {certs.length > 1 ? (
          <div className="lgr-pick" role="tablist" aria-label={L("בחירת תעודה", "Choose a certificate")}>
            {certs.slice(0, 12).map((c) => (
              <button key={c.key} type="button" role="tab" aria-selected={chosen?.key === c.key} className={`lgr-pill ${chosen?.key === c.key ? "is-on" : ""}`} onClick={() => setPicked(c.key)}>
                {c.kind === "HIT" && c.title ? c.title.slice(0, 28) : <><Ltr>{dmy(c.sealed).slice(0, -5)}</Ltr> · {L(SHORT[c.book]?.he || "קביעה", SHORT[c.book]?.en || "call")}</>}
              </button>
            ))}
          </div>
        ) : null}
        {chosen ? <div className="lgr-certs"><Certificate key={chosen.key} cert={chosen} focus={focus === chosen.key && !picked} /></div> : null}
      </section>

      <section className="lgr-wrap lgr-section" aria-labelledby="lgr-log">
        <div className="lgr-head"><h2 id="lgr-log"><TrendingUp size={20} aria-hidden="true" />{L(COPY.log.he, COPY.log.en)}</h2>{s.rows.length ? <p className="lgr-head-note">{L(`${fmt(s.regrade.match)} נבדקו שוב בדפדפן מהקריאות עצמן ותאמו`, `${s.regrade.match} re-graded in the browser from the readings themselves and matched`)}</p> : null}</div>
        {s.rows.length ? (
          <div className="lgr-table-wrap">
            <table className="lgr-table">
              <thead><tr><th>{L("נחתם", "Sealed")}</th><th>{L("הקביעה", "The call")}</th><th>{L("הכלל", "The rule")}</th><th>{L("התוצאה", "The result")}</th><th>{L("ביטקוין", "Bitcoin")}</th></tr></thead>
              <tbody>{s.rows.slice(0, 60).map((r) => {
                const btc = bitcoinOfDay(r.sealed, anchors, data.board);
                const book = TREND_BOOKS[r.book];
                return (
                  <tr key={r.key}>
                    <td><Ltr>{dmy(r.sealed)}</Ltr></td>
                    <td>{r.page ? <a href={r.page} target="_blank" rel="noopener noreferrer">{r.title || r.id}</a> : r.title}<span className="lgr-book">{he ? book?.he : book?.en}</span></td>
                    <td>{he ? book?.ruleHe : book?.ruleEn}</td>
                    <td><span className={`lgr-res ${r.result === "HIT" ? "is-hit" : "is-miss"}`}>{r.result === "HIT" ? L("פגיעה", "Hit") : L("החטאה", "Miss")}</span> {signed(r.growth)}{r.surge ? <span className="lgr-book">{L(`הזינוק ב־${dmy(r.surge.day)}`, `surge on ${r.surge.day}`)}</span> : null}</td>
                    <td><BlockLink btc={btc} />{btc.anchor ? <VerifyButton anchor={btc.anchor} /> : null}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        ) : <p className="lgr-empty">{L(`היומן נפתח עם הציון הראשון${first ? `, ב־${dmy(first)}` : ""}. עכשיו ${fmt(s.open)} קביעות חתומות ממתינות לציון, וכל אחת מהן תופיע כאן עם התוצאה שלה, פגיעה או החטאה.`, `The log opens with the first grade${first ? `, on ${first}` : ""}. Right now ${s.open} sealed calls await a grade, and each will appear here with its result, hit or miss.`)}</p>}
      </section>

      <section className="lgr-wrap lgr-section" aria-labelledby="lgr-btc">
        <div className="lgr-head"><h2 id="lgr-btc"><Link2 size={20} aria-hidden="true" />{L("הימים העגונים בביטקוין", "The days anchored in Bitcoin")}</h2></div>
        <p className="lgr-sub">{L("כל בוקר הרדאר מחשב שורש אחד לכל הספרים שלו ושולח אותו לחותמת זמן בביטקוין. הבדיקה רצה כאן בדפדפן: קובץ ההוכחה מחושב צעד אחר צעד משורש היום ומושווה לשורש המרקל של הבלוק עצמו.", "Every morning the radar computes one root over all its books and timestamps it in Bitcoin. The check runs here in the browser: the proof file is computed step by step from the day's root and compared with the block's own Merkle root.")}</p>
        <ul className="lgr-days">{anchors.slice(0, 5).map((a) => <AnchorDay key={a.d} a={a} />)}</ul>
        {anchors.length > 5 ? (
          <details className="lgr-more">
            <summary>{L(`עוד ${anchors.length - 5} ימים עגונים`, `${anchors.length - 5} more anchored days`)}</summary>
            <ul className="lgr-days">{anchors.slice(5, 120).map((a) => <AnchorDay key={a.d} a={a} />)}</ul>
          </details>
        ) : null}
      </section>

      {others.length ? (
        <section className="lgr-wrap lgr-section" aria-labelledby="lgr-others">
          <div className="lgr-head"><h2 id="lgr-others"><ListChecks size={20} aria-hidden="true" />{L(COPY.others.he, COPY.others.en)}</h2></div>
          <p className="lgr-sub">{L("ספרים נוספים שכבר קיבלו ציון, כל אחד לפי ההגדרה שלו. מוצגים גם כשהם מתחת לרמה שלהם.", "More books already graded, each by its own definition. Shown also when they sit under their own level.")}</p>
          <ul className="lgr-others">{others.map((o) => (
            <li key={o.id}>
              {o.kind === "range" ? <><span>{L(`טווח ${o.h} ימים ברמת ${o.level}%`, `${o.h}-day range at ${o.level}%`)}</span><b>{L(`החזיק ב־${o.rate}% מתוך ${fmt(o.n)}`, `held in ${o.rate}% of ${o.n}`)}</b><span className={`lgr-res ${o.atLevel ? "is-hit" : "is-miss"}`}>{o.atLevel ? L("ברמה", "At its level") : L("מתחת לרמה", "Under its level")}</span></> : null}
              {o.kind === "chance" || o.kind === "window" ? <><span>{o.kind === "chance" ? L(`סיכוי מכויל ל־${o.h} ימים`, `Calibrated ${o.h}-day chance`) : L(`שעון החלון ל־${o.h} ימים`, `${o.h}-day window clock`)}</span><b>{L(`Brier ${o.brier} מול ${o.constant} לניחוש קבוע · ${fmt(o.n)} נבדקו`, `Brier ${o.brier} vs ${o.constant} for a constant guess · ${o.n} graded`)}</b><span className={`lgr-res ${o.brier < o.constant ? "is-hit" : "is-miss"}`}>{o.brier < o.constant ? L("טוב מניחוש קבוע", "Better than a constant guess") : L("חלש מניחוש קבוע", "Weaker than a constant guess")}</span></> : null}
              {o.kind === "versus" ? <><span>{L(`הדו־קרב החתום, ${o.h} ימים`, `The sealed head-to-head, ${o.h} days`)}</span><b>{L(`הרדאר ${o.radar.hits}/${o.radar.of} · הדירוג הפשוט ${o.rank.hits}/${o.rank.of} · אקראי ${o.random.hits}/${o.random.of}`, `Radar ${o.radar.hits}/${o.radar.of} · simple ranking ${o.rank.hits}/${o.rank.of} · random ${o.random.hits}/${o.random.of}`)}</b><span className="lgr-res">{L(`${o.days ?? 0} בקרים`, `${o.days ?? 0} mornings`)}</span></> : null}
            </li>
          ))}</ul>
        </section>
      ) : null}

      <section className="lgr-wrap lgr-section" aria-labelledby="lgr-method">
        <details className="lgr-method">
          <summary id="lgr-method">{L(COPY.method.he, COPY.method.en)}</summary>
          <ul>
            <li>{L("אחוז פגיעה: פגיעות חלקי ציונים, מתוך הקביעות שקיבלו ציון. 30 הימים האחרונים לפי יום הציון.", "Hit rate: hits over grades, among the calls already graded. The last 30 days by grading day.")}</li>
            <li>{L("זמן הקדמה: לכל פגיעה של מוצר חדש, הימים מיום החתימה ועד הקריאה היומית הראשונה שבה ההזמנות של 30 הימים בחנות עברו את קו הפגיעה (+50% מהבסיס החתום). הממוצע והחציון מחושבים מהקריאות שבקובץ הראיות הפתוח.", "Lead time: for every new-product hit, the days from the seal to the first daily reading on which the store's 30-day orders crossed the hit line (+50% over the sealed base). The mean and median come from the readings in the open evidence file.")}</li>
            <li>{L("ביטקוין: כל יום נחתם שורש אחד לכל הספרים. הבדיקה כאן קוראת את קובץ ההוכחה, מחשבת את המסלול עד שורש המרקל ומשווה אותו לבלוק אצל mempool.space.", "Bitcoin: every day one root is sealed over all the books. The check here reads the proof file, computes the path to the Merkle root and compares it with the block at mempool.space.")}</li>
            <li>{L("מעטפות: כשהרדאר נעול, תוכן כל קביעה נפתח לכולם ביום הציון שלה, פגיעה או החטאה.", "Envelopes: while the radar is locked, each call's content opens to everyone on its grading day, hit or miss.")}</li>
          </ul>
          <p className="lgr-foot"><a href={`${PAGES}/radar/evidence.json`} target="_blank" rel="noopener noreferrer">evidence.json</a> · <a href={`${PAGES}/ledger/anchors.json`} target="_blank" rel="noopener noreferrer">anchors.json</a> · <Go to="/radar">{L("הרדאר", "The radar")}</Go> · <a href="/v2">{L("רדאר V2", "Radar V2")}</a></p>
        </details>
      </section>
    </main>
  );
}
