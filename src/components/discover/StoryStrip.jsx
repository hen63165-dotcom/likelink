// The stories strip and its full-screen preview (the owner, 30.11: "a row of round stories with a gradient ring;
// a tap opens a clean full-screen story with one button and a clear close"). Shown at the top of the home and the
// radar. Every story is something the site already has (src/lib/v2/stories.js): the radar's own sealed envelope,
// drawn abstract, and the products' videos with their truth label on screen.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { Go, useGraph, useL } from "./kit";
import { REEL_STYLE_LABELS } from "../../lib/publicDiscovery.js";
import { storiesOf } from "../../lib/v2/stories.js";
import { dmy } from "../../lib/v2Home.js";
import "./storyStrip.css";

function RadarCover({ big = false }) {
  return (
    <span className={`lx-st-radar${big ? " is-big" : ""}`} aria-hidden="true">
      <i /><i /><i />
      <svg viewBox="0 0 48 48" width={big ? 120 : 30} height={big ? 120 : 30} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
        <circle cx="24" cy="24" r="20" /><circle cx="24" cy="24" r="13" /><circle cx="24" cy="24" r="6" /><path d="M24 24 38 10" />
      </svg>
    </span>
  );
}

// Every video story says what it is. Two of the site's labels say it with a negative word; the story says the same
// fact positively. A style with no label of its own falls back to what the media itself is.
const LABEL_SAID_POSITIVELY = Object.freeze({
  ugc_style: { he: "UGC סינתטי · ממוחשב כולו", en: "UGC-style · fully computer-made" },
  ai_ugc: { he: "יוצרת וירטואלית (AI) · דמות ממוחשבת · המוצר בתמונה אמיתית", en: "Virtual AI creator · a computer-made character · real product photo" },
});
export function storyLabel(s) {
  return LABEL_SAID_POSITIVELY[s.style] || REEL_STYLE_LABELS[s.style] || (s.synthetic ? { he: "אנימציה ממוחשבת", en: "Computer animation" } : { he: "סרטון המוצר", en: "The product's video" });
}

/** The full-screen story: the media, the truth label, one button, a clear close. Tap a side or use the arrows. */
function StoryViewer({ stories, start, onClose }) {
  const { L, he } = useL();
  const [i, setI] = useState(start);
  const [progress, setProgress] = useState(0);
  const closeRef = useRef(null);
  const s = stories[i];
  const next = useCallback(() => { if (i + 1 < stories.length) setI(i + 1); else onClose(); }, [i, stories.length, onClose]);
  const prev = useCallback(() => setI(Math.max(0, i - 1)), [i]);
  useEffect(() => { setProgress(0); }, [i]);
  useEffect(() => {
    closeRef.current?.focus();
    const was = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
      // In Hebrew the story moves the way the text reads: left is forward.
      if (e.key === "ArrowLeft") (he ? next : prev)();
      if (e.key === "ArrowRight") (he ? prev : next)();
    };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = was; };
  }, [he, next, prev, onClose]);
  // A story without a video (the radar's) stays six seconds.
  useEffect(() => {
    if (s?.kind === "reel") return undefined;
    const t0 = Date.now();
    const id = setInterval(() => {
      const p = Math.min(1, (Date.now() - t0) / 6000);
      setProgress(p);
      if (p >= 1) { clearInterval(id); next(); }
    }, 100);
    return () => clearInterval(id);
  }, [s, next]);
  if (!s) return null;
  const label = s.kind === "reel" ? storyLabel(s) : null;
  return (
    <div className="lx-st-view" role="dialog" aria-modal="true" aria-label={L(`סטורי: ${s.he}`, `Story: ${s.en}`)}>
      <div className="lx-st-media">
        {s.kind === "reel" ? (
          <video key={s.id} src={s.url} poster={s.cover} autoPlay muted playsInline preload="metadata" onEnded={next} onTimeUpdate={(e) => { const v = e.currentTarget; if (v.duration) setProgress(v.currentTime / v.duration); }} />
        ) : (
          <div className="lx-st-radar-full">
            <RadarCover big />
            <p className="lx-st-kicker">{L("המעטפה החמה של הרדאר", "The radar's hottest envelope")}</p>
            <p className="lx-st-surge"><span dir="ltr">{s.change > 0 ? "+" : ""}{s.change}%</span></p>
            <p className="lx-st-line">{L(`בהזמנות מאז הנעילה · יום ${s.dayN} מתוך 14`, `in orders since the seal · day ${s.dayN} of 14`)}</p>
            {s.due ? <p className="lx-st-fine">{L(`התוכן נפתח לכולם ב־${dmy(s.due).replace(/\.\d{4}$/, "")}, פגיעה או החטאה`, `It opens to everyone on ${s.due}, hit or miss`)}</p> : null}
          </div>
        )}
      </div>
      <div className="lx-st-top">
        <div className="lx-st-bars" aria-hidden="true">
          {stories.map((x, k) => <span key={x.id}><i style={{ transform: `scaleX(${k < i ? 1 : k === i ? progress : 0})` }} /></span>)}
        </div>
        <div className="lx-st-head">
          <span className="lx-st-who">{s.kind === "radar" ? L("מהרדאר", "From the radar") : L(s.he, s.en)}</span>
          <button ref={closeRef} type="button" className="lx-st-close" onClick={onClose} aria-label={L("סגירה", "Close")}><X size={24} strokeWidth={1.75} /></button>
        </div>
        {label ? <span className="lx-st-label">{L(label.he, label.en)}</span> : null}
      </div>
      <button type="button" className="lx-st-tap is-prev" onClick={prev} aria-label={L("הקודם", "Previous")}>{he ? <ChevronRight size={22} strokeWidth={1.5} aria-hidden="true" /> : <ChevronLeft size={22} strokeWidth={1.5} aria-hidden="true" />}</button>
      <button type="button" className="lx-st-tap is-next" onClick={next} aria-label={L("הבא", "Next")}>{he ? <ChevronLeft size={22} strokeWidth={1.5} aria-hidden="true" /> : <ChevronRight size={22} strokeWidth={1.5} aria-hidden="true" />}</button>
      <div className="lx-st-foot">
        <Go to={s.to} className="lx-st-cta" onClick={onClose}>{L(s.ctaHe, s.ctaEn)}</Go>
      </div>
    </div>
  );
}

/** The strip: round stories with a gradient ring; nothing is shown until there is a story to show. */
export function StoryStrip({ board, className = "" }) {
  const { L } = useL();
  const graph = useGraph();
  const stories = storiesOf({ reels: graph?.reels, products: graph?.products, board });
  const [open, setOpen] = useState(null);
  const last = useRef(null);
  const close = useCallback(() => { setOpen(null); setTimeout(() => last.current?.focus(), 0); }, []);
  if (!stories.length) return null;
  return (
    <section className={`lx-st ${className}`} aria-label={L("סטורי חם", "Hot stories")}>
      <p className="lx-st-heading">{L("סטורי חם", "Hot stories")}</p>
      <ul className="lx-st-row">
        {stories.map((s, k) => (
          <li key={s.id}>
            <button type="button" className={`lx-st-item${s.kind === "radar" ? " is-radar" : ""}`} onClick={(e) => { last.current = e.currentTarget; setOpen(k); }}>
              <span className="lx-st-ring"><span className="lx-st-face">{s.kind === "radar" ? <RadarCover /> : <img src={s.cover} alt="" width="60" height="60" loading="lazy" decoding="async" />}</span></span>
              <span className="lx-st-name">{s.kind === "radar" ? L("מהרדאר", "Radar") : L(s.he, s.en)}</span>
            </button>
          </li>
        ))}
      </ul>
      {/* The preview opens on the body itself, above the header and the dock (a transformed section would trap it). */}
      {open !== null && typeof document !== "undefined" ? createPortal(<div className="lx lx-st-portal" dir={document.documentElement.dir || "rtl"}><StoryViewer stories={stories} start={open} onClose={close} /></div>, document.body) : null}
    </section>
  );
}
