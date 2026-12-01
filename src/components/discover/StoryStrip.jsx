// The stories strip and its full-screen preview (the owner, 30.11: "a row of round stories with a gradient ring;
// a tap opens a clean full-screen story with one button and a clear close"). Shown at the top of the home and the
// radar. Every story is something the site already has (src/lib/v2/stories.js), bound to one product by its id:
// the radar's own sealed envelope, drawn abstract, and the products' videos with a small truth pill on screen.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { Go, useGraph, useL } from "./kit";
import { storiesOf, storyLabel } from "../../lib/v2/stories.js";
import { EditorialProductImage } from "./EditorialImage.jsx";
import { dmy } from "../../lib/v2Home.js";
import "./storyStrip.css";

function RadarCover({ big = false }) {
  return (
    <span className={`lx-st-radar${big ? " is-big" : ""}`} aria-hidden="true">
      <i /><i /><i />
      <svg viewBox="0 0 48 48" width={big ? 112 : 28} height={big ? 112 : 28} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
        <circle cx="24" cy="24" r="20" /><circle cx="24" cy="24" r="13" /><circle cx="24" cy="24" r="6" /><path d="M24 24 38 10" />
      </svg>
    </span>
  );
}

/** The full-screen story: the media, a small truth pill, a short name, one status line, one button, a clear close. */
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
  const truth = storyLabel(s);
  const status = s.kind === "radar"
    ? { he: `יום ${s.dayN} מתוך 14${s.due ? ` · נפתח ב־${dmy(s.due).replace(/\.\d{4}$/, "")}` : ""}`, en: `Day ${s.dayN} of 14${s.due ? ` · opens ${s.due}` : ""}` }
    : s.status;
  return (
    <div className="lx-st-view" role="dialog" aria-modal="true" aria-label={L(`סטורי: ${s.he}`, `Story: ${s.en}`)}>
      <div className="lx-st-media">
        {s.kind === "reel" ? (
          <video key={s.id} src={s.url} poster={s.cover} autoPlay muted playsInline preload="metadata" onEnded={next} onTimeUpdate={(e) => { const v = e.currentTarget; if (v.duration) setProgress(v.currentTime / v.duration); }} />
        ) : (
          <div className="lx-st-radar-full">
            <RadarCover big />
            <p className="lx-st-surge"><span dir="ltr">{s.change > 0 ? "+" : ""}{s.change}%</span></p>
            <p className="lx-st-line">{L("בהזמנות מאז הנעילה", "in orders since the seal")}</p>
          </div>
        )}
      </div>
      <div className="lx-st-top">
        <div className="lx-st-bars" aria-hidden="true">
          {stories.map((x, k) => <span key={x.id}><i style={{ transform: `scaleX(${k < i ? 1 : k === i ? progress : 0})` }} /></span>)}
        </div>
        <div className="lx-st-head">
          {truth ? <span className="lx-st-truth">{L(truth.he, truth.en)}</span> : <span className="lx-st-truth">{L("נחתם בביטקוין", "Sealed in Bitcoin")}</span>}
          <button ref={closeRef} type="button" className="lx-st-close" onClick={onClose} aria-label={L("סגירה", "Close")}><X size={20} strokeWidth={1.75} /></button>
        </div>
      </div>
      <button type="button" className="lx-st-tap is-prev" onClick={prev} aria-label={L("הקודם", "Previous")}>{he ? <ChevronRight size={22} strokeWidth={1.5} aria-hidden="true" /> : <ChevronLeft size={22} strokeWidth={1.5} aria-hidden="true" />}</button>
      <button type="button" className="lx-st-tap is-next" onClick={next} aria-label={L("הבא", "Next")}>{he ? <ChevronLeft size={22} strokeWidth={1.5} aria-hidden="true" /> : <ChevronRight size={22} strokeWidth={1.5} aria-hidden="true" />}</button>
      <div className="lx-st-foot">
        <p className="lx-st-name">{s.kind === "radar" ? L("המעטפה החמה של הרדאר", "The radar's hottest envelope") : L(s.he, s.en)}</p>
        {status ? <p className="lx-st-status">{L(status.he, status.en)}</p> : null}
        <Go to={s.to} className="lx-st-cta" onClick={onClose}>{L(s.ctaHe, s.ctaEn)}</Go>
      </div>
    </div>
  );
}

/** The strip: round stories with a hairline gradient ring; nothing is shown until there is a story to show. */
export function StoryStrip({ board, className = "" }) {
  const { L } = useL();
  const graph = useGraph();
  const [gone, setGone] = useState(() => new Set());
  // A story whose picture fails to load (or loads too small or misshapen) leaves the strip: never a grey circle.
  const drop = useCallback((id) => setGone((g) => (g.has(id) ? g : new Set([...g, id]))), []);
  const stories = storiesOf({ reels: graph?.reels, products: graph?.products, board }).filter((s) => !gone.has(s.id));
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
            <button type="button" className={`lx-st-item${s.kind === "radar" ? " is-radar" : ""}`} data-product={s.productId || "radar"} onClick={(e) => { last.current = e.currentTarget; setOpen(k); }}>
              <span className="lx-st-ring"><span className="lx-st-face">{s.kind === "radar" ? <RadarCover /> : <EditorialProductImage candidates={[s.cover]} round minWidth={120} eager cover="plain" onGiveUp={() => drop(s.id)} />}</span></span>
              <span className="lx-st-label">{s.kind === "radar" ? L("מהרדאר", "Radar") : L(s.he, s.en)}</span>
            </button>
          </li>
        ))}
      </ul>
      {/* The preview opens on the body itself, above the header and the dock (a transformed section would trap it). */}
      {open !== null && typeof document !== "undefined" ? createPortal(<div className="lx lx-st-portal" dir={document.documentElement.dir || "rtl"}><StoryViewer stories={stories} start={open} onClose={close} /></div>, document.body) : null}
    </section>
  );
}
