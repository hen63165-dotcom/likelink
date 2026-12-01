// SmartTip (the owner, 30.11: "one clean reusable tooltip: hover or keyboard focus on a computer, a small ⓘ to tap on
// a phone; outside tap or Escape closes it"). One sentence, dark, with a small arrow pointing at what it explains.
// The popover opens on the body (a portal, fixed position) so a card's rounded clip or a scrolling row never cuts it.
import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "./smartTip.css";

const canHover = () => typeof window !== "undefined" && window.matchMedia?.("(hover: hover) and (pointer: fine)").matches;

/** The small ⓘ: a thin circle and an i, 14 px, the current colour. */
export function InfoGlyph({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true" focusable="false">
      <circle cx="8" cy="8" r="6.6" /><path d="M8 7.2v4" /><circle cx="8" cy="4.9" r="0.55" fill="currentColor" stroke="none" />
    </svg>
  );
}

/**
 * Wraps a label. `text` is the one sentence. `icon` shows the ⓘ button (always on a phone, quiet on a computer);
 * `hoverOnly` keeps it to a hover hint (the quick-tap samples, whose tap already does the job).
 */
export function SmartTip({ text, children, icon = true, hoverOnly = false, label = "מה זה?", className = "", tone = "dark" }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const wrap = useRef(null);
  const pop = useRef(null);
  const timer = useRef(0);
  const id = useId();
  const place = useCallback(() => {
    const r = wrap.current?.getBoundingClientRect();
    if (!r) return;
    const vw = window.innerWidth;
    const above = r.top > 120;
    setPos({ x: r.left + r.width / 2, y: above ? r.top - 10 : r.bottom + 10, above, vw });
  }, []);
  const show = useCallback(() => { clearTimeout(timer.current); place(); setOpen(true); }, [place]);
  const hide = useCallback(() => { clearTimeout(timer.current); timer.current = setTimeout(() => setOpen(false), 60); }, []);
  // Keep the bubble on screen: measured once it exists, then clamped 8 px from each edge; the arrow keeps pointing.
  useLayoutEffect(() => {
    if (!open || !pos || !pop.current) return;
    const w = pop.current.offsetWidth;
    const left = Math.min(Math.max(8, pos.x - w / 2), pos.vw - w - 8);
    pop.current.style.left = `${left}px`;
    pop.current.style.setProperty("--arrow", `${Math.min(Math.max(14, pos.x - left), w - 14)}px`);
  }, [open, pos]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    const onDown = (e) => { if (!wrap.current?.contains(e.target) && !pop.current?.contains(e.target)) setOpen(false); };
    const onMove = () => setOpen(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown, true);
    window.addEventListener("scroll", onMove, { passive: true, capture: true });
    window.addEventListener("resize", onMove);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("scroll", onMove, { capture: true });
      window.removeEventListener("resize", onMove);
    };
  }, [open]);
  useEffect(() => () => clearTimeout(timer.current), []);
  if (!text) return children ?? null;
  return (
    <span
      ref={wrap}
      className={`ll-tip ${className}`}
      onMouseEnter={() => { if (canHover()) { clearTimeout(timer.current); timer.current = setTimeout(show, 80); } }}
      onMouseLeave={() => { if (canHover()) hide(); }}
      onFocus={() => { if (canHover()) show(); }}
      onBlur={() => { if (canHover()) hide(); }}
    >
      {children}
      {icon && !hoverOnly ? (
        <button
          type="button"
          className="ll-tip-i"
          aria-label={label}
          aria-expanded={open}
          aria-describedby={open ? id : undefined}
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); if (open) setOpen(false); else show(); }}
        >
          <InfoGlyph />
        </button>
      ) : null}
      {open && pos && typeof document !== "undefined"
        ? createPortal(
          <span ref={pop} id={id} role="tooltip" className={`ll-tip-pop is-${pos.above ? "above" : "below"} is-${tone}`} style={{ top: `${pos.y}px`, left: `${Math.max(8, pos.x - 120)}px` }} dir={document.documentElement.dir || "rtl"}>
            {text}
          </span>,
          document.body
        )
        : null}
    </span>
  );
}
