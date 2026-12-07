import { useEffect, useRef, useState } from "react";
import { tipForHref } from "../lib/pageTips.js";

/**
 * One explanation layer for the whole site: the public pages (.lx) and the Studio (.ll-studio). Hover (or keyboard focus)
 * over an icon-only button shows its name; any element with data-tip shows
 * that explanation (a badge, a price note). On a phone, tapping an explained
 * badge shows it. Never on top of a native title (no double tooltips).
 */
export function HoverTips() {
  const [tip, setTip] = useState(null);
  const active = useRef(null);
  const timer = useRef(0);

  useEffect(() => {
    const find = (node) => {
      const el = node instanceof Element ? node.closest("[data-tip], button[aria-label], a[aria-label], a[href]") : null;
      if (!el || !el.closest(".lx, .ll-studio") || el.hasAttribute("title") || el.hasAttribute("data-notip")) return null;
      const explicit = el.getAttribute("data-tip");
      if (explicit) return { el, text: explicit };
      // A link to one of the site's places explains where it leads (src/lib/pageTips.js), like everywhere on the web.
      if (el.tagName === "A") {
        const lang = el.closest("[dir]")?.getAttribute("dir") === "ltr" ? "en" : "he";
        const place = tipForHref(el.getAttribute("href"), lang);
        if (place) return { el, text: place };
      }
      if ((el.innerText || "").trim()) return null;
      const label = el.getAttribute("aria-label");
      return label ? { el, text: label } : null;
    };
    const hide = () => {
      clearTimeout(timer.current);
      active.current = null;
      setTip(null);
    };
    const show = ({ el, text }) => {
      const r = el.getBoundingClientRect();
      if (!r.width && !r.height) return;
      const below = r.top < 64;
      const vw = window.innerWidth;
      const half = Math.min(130, vw / 2 - 8);
      const x = Math.min(Math.max(r.left + r.width / 2, half + 8), vw - half - 8);
      setTip({ text, x, y: below ? r.bottom + 8 : r.top - 8, below });
    };
    const onOver = (e) => {
      if (e.pointerType === "touch") return;
      const hit = find(e.target);
      if (hit && hit.el === active.current) return;
      hide();
      if (!hit) return;
      active.current = hit.el;
      timer.current = setTimeout(() => show(hit), 280);
    };
    const onFocus = (e) => {
      const hit = find(e.target);
      let keyboard = false;
      try { keyboard = e.target.matches(":focus-visible"); } catch { keyboard = false; }
      if (!hit || !keyboard) return;
      hide();
      active.current = hit.el;
      show(hit);
    };
    const onClick = (e) => {
      const el = e.target instanceof Element ? e.target.closest("[data-tip]") : null;
      // Buttons and links act on a tap; only plain explained text toggles a tip.
      if (!el || el.closest("a,button")) {
        if (active.current) hide();
        return;
      }
      if (active.current === el) return hide();
      hide();
      active.current = el;
      show({ el, text: el.getAttribute("data-tip") });
    };
    const onKey = (e) => e.key === "Escape" && hide();
    document.addEventListener("pointerover", onOver);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("focusout", hide);
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", hide, { passive: true, capture: true });
    window.addEventListener("resize", hide);
    return () => {
      clearTimeout(timer.current);
      document.removeEventListener("pointerover", onOver);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("focusout", hide);
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", hide, { capture: true });
      window.removeEventListener("resize", hide);
    };
  }, []);

  if (!tip) return null;
  return (
    <div role="tooltip" className={`lx-tip ${tip.below ? "is-below" : ""}`} style={{ left: tip.x, top: tip.y }}>
      {tip.text}
    </div>
  );
}
