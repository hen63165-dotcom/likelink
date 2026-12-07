// EditorialProductImage (the owner, 30.11: "one shared image for the whole site; never a grey circle, a broken
// thumbnail or a cube"). It tries the product's pictures cleanest first (src/lib/v2/editorial.js imageCandidates),
// keeps the first one that really loads at a usable size and shape, and otherwise shows the warm branded cover —
// or tells its parent to leave the item out (`onGiveUp`, the stories strip does that). One stage colour, one tonal
// polish and one inset hairline for every product picture, so a page reads as one magazine.
import React, { useEffect, useMemo, useRef, useState } from "react";
import "./editorialImage.css";

/** A picture is usable when it decoded, is at least `minWidth` wide and is neither a strip nor a banner. */
export function usable(img, minWidth = 240) {
  const w = img?.naturalWidth || 0;
  const h = img?.naturalHeight || 0;
  if (!(w > 0 && h > 0) || w < minWidth) return false;
  const r = w / h;
  return r >= 0.45 && r <= 2.2;
}

/** The warm branded cover: champagne to stone, one thin radar mark. Never a grey box, never a cube. */
export function BrandCover({ compact = false }) {
  return (
    <span className={`ll-ed-cover${compact ? " is-compact" : ""}`} aria-hidden="true">
      <svg viewBox="0 0 48 48" width={compact ? 26 : 42} height={compact ? 26 : 42} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
        <circle cx="24" cy="24" r="19" /><circle cx="24" cy="24" r="12" opacity="0.7" /><circle cx="24" cy="24" r="2.5" fill="currentColor" stroke="none" /><path d="M24 24 37 11" />
      </svg>
    </span>
  );
}

export function EditorialProductImage({ candidates = [], alt = "", ratio = "4 / 3", minHeight = null, round = false, minWidth = 240, eager = false, onGiveUp = null, cover = "brand", className = "", children = null }) {
  const list = useMemo(() => [...new Set((Array.isArray(candidates) ? candidates : [candidates]).filter(Boolean))], [candidates]);
  const key = list.join("|");
  const [i, setI] = useState(0);
  const [ready, setReady] = useState(false);
  useEffect(() => { setI(0); setReady(false); }, [key]);
  const src = list[i] || null;
  const next = () => { setReady(false); setI((x) => x + 1); };
  const img = useRef(null);
  // A picture already in the browser's cache can finish before React listens: check it once it is on the page. Only a
  // decoded picture is judged here (7.12: Safari reports a lazy picture it has not started loading as "complete" with
  // no size, and treating that as broken skipped every picture of a tile off the first screen, so the tiles and cards
  // of the trends page vanished on an iPhone). A broken picture still moves on through onError.
  useEffect(() => {
    const el = img.current;
    if (!el || !el.complete || !(el.naturalWidth > 0)) return;
    if (usable(el, minWidth)) setReady(true);
    else next();
  }, [src]); // eslint-disable-line react-hooks/exhaustive-deps
  const gaveUp = !src;
  useEffect(() => { if (gaveUp && onGiveUp) onGiveUp(); }, [gaveUp, onGiveUp]);
  return (
    <span className={`ll-ed-stage${round ? " is-round" : ""}${ready ? " is-ready" : ""} ${className}`} style={{ aspectRatio: round ? "1" : ratio, minHeight: minHeight || undefined }}>
      {src ? (
        <img
          key={src}
          ref={img}
          src={src}
          alt={alt}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          onLoad={(e) => (usable(e.currentTarget, minWidth) ? setReady(true) : next())}
          onError={next}
        />
      ) : null}
      {/* While a picture loads: a quiet stone shimmer (cards, tiles, circles) or the branded cover; never a grey box. */}
      {!ready ? (cover === "plain" ? <span className="ll-ed-loading" aria-hidden="true" /> : <BrandCover compact={round} />) : null}
      {children}
    </span>
  );
}
