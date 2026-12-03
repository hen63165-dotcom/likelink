// The radar page's display layer (the owner, 30.11: "zero emojis, thin monochrome line icons, universal words a
// first-time shopper understands in half a second"). Nothing here touches what the radar measures, seals or grades:
// the frozen modules keep their text as it is, and this file only changes how that text is drawn on the page.
//
// - usePlainL(): the site's language helper, with every emoji taken out of the words it returns (headings, lines,
//   buttons). A non-string passes through unchanged.
// - plain(): the same for a string that reaches the page from a frozen module ({x.he}).
// - RIcon: the line icon that stands where a heading's emoji stood (1.5 px stroke, current colour, aria-hidden).
import React, { useMemo } from "react";
import {
  Award, Bell, BookOpen, Bot, Brain, Camera, CircleAlert, CircleCheck, ClipboardList, Clock, Compass, Dices, DoorOpen, Download, Dna, Eye,
  Factory, Flag, Flame, FolderOpen, Gift, Globe, Handshake, Hourglass, Languages, Library, Link2, Lock, Mail, Map, MapPin, Megaphone,
  MessageCircle, Mountain, Newspaper, Package, PenLine, Radar, Receipt, RefreshCw, Rocket, Ruler, Scale, ScrollText, Search, ShieldCheck,
  Ship, Shirt, Smartphone, Sparkles, Sprout, Store, Swords, Target, TrendingUp, Trophy, Type, Users, VolumeX, Waves, Zap,
} from "lucide-react";
import { useL } from "./kit";
import { SmartTip } from "./SmartTip.jsx";
import { EditorialProductImage } from "./EditorialImage.jsx";
import { statusTip } from "../../lib/v2/tips.js";
import { plainWords } from "../../lib/radar/plainWords.js";
import { measuringWords } from "../../lib/radar/measuring.js";

// Pictographs, flags and their joiners/variation selectors, with the space after them.
const EMOJI = /(?:[\u{1F1E6}-\u{1F1FF}]{2}|(?:\p{Extended_Pictographic}|[\u{2190}-\u{21FF}\u{2B00}-\u{2BFF}\u{2700}-\u{27BF}\u{2600}-\u{26FF}\u{2300}-\u{23FF}])(?:\u{FE0F}|\u{20E3}|\u{200D}(?:\p{Extended_Pictographic}))*)(?:\u{FE0F})?\s*/gu;
const KEEP = new Set(["←", "→", "↑", "↓", "↔", "©", "®", "™"]);

/**
 * The text without emojis (arrows and legal marks stay) and in plain words (plainWords.js: the run receipt, the
 * gate, books and roots said the way anyone says them), a value still being measured said as "בבדיקה"/"measuring"
 * (measuring.js); anything that is not a string passes through.
 */
export function plain(t) {
  if (typeof t !== "string") return t;
  const bare = t.replace(EMOJI, (m) => (KEEP.has(m.trim()) ? m : "")).replace(/\s{2,}/g, " ");
  const out = measuringWords(plainWords(bare === t ? t : bare.replace(/^\s+/, "")));
  return out === t ? t : out;
}

/** The site's language helper for the radar page: the same words, drawn without emojis. */
export function usePlainL() {
  const x = useL();
  return useMemo(() => ({ ...x, L: (a, b) => plain(x.L(a, b)) }), [x.lang]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** The line icon for a heading's emoji (the emoji itself is never drawn). */
export const ICON_OF = Object.freeze({
  "🏭": Factory, "🚪": DoorOpen, "🔥": Flame, "✉️": Mail, "🧭": Compass, "🇬🇧": Globe, "🇺🇸": Globe, "🚢": Ship, "🔇": VolumeX,
  "🔤": Type, "🚀": Rocket, "🆕": Sparkles, "🧬": Dna, "⬇️": Download, "🗺️": Map, "📰": Newspaper, "🏁": Flag, "📋": ClipboardList,
  "🏔️": Mountain, "🔎": Search, "📡": Radar, "⏳": Hourglass, "📐": Ruler, "🧠": Brain, "👗": Shirt, "🔁": RefreshCw, "📦": Package,
  "🔍": Search, "🎲": Dices, "📜": ScrollText, "🥊": Swords, "📏": Ruler, "🧾": Receipt, "🌊": Waves, "🌍": Globe, "🔮": Sparkles,
  "👥": Users, "✨": Sparkles, "🎯": Target, "📚": Library, "🗣️": MessageCircle, "📢": Megaphone, "📣": Megaphone, "⛓️": Link2,
  "✍️": PenLine, "🏪": Store, "📸": Camera, "🔒": Lock, "🔏": Lock, "🎁": Gift, "📖": BookOpen, "📈": TrendingUp, "✅": CircleCheck,
  "⚠️": CircleAlert, "🇮🇱": MapPin, "⚖️": Scale, "📂": FolderOpen, "🤖": Bot, "🐣": Sprout, "🏆": Trophy, "⚡": Zap, "📍": MapPin,
  "⏰": Clock, "🤝": Handshake, "📲": Smartphone, "🔔": Bell, "⚔️": Swords, "🥇": Award, "👁️": Eye, "🛡️": ShieldCheck, "🇰🇷": Languages,
});

/** A heading's icon: thin, monochrome, decorative. */
export function RIcon({ e, size = 20 }) {
  const I = ICON_OF[e] || ICON_OF[String(e).replace(/️/g, "")] || Sparkles;
  return <I className="lx-rdr-hicon" size={size} strokeWidth={1.5} aria-hidden="true" focusable="false" />;
}

/** The cover of a product with no picture: a warm champagne-to-slate field and one thin radar mark. */
export function CoverFallback() {
  return (
    <span className="lx-ed-fallback" aria-hidden="true">
      <svg viewBox="0 0 48 48" width="44" height="44" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
        <circle cx="24" cy="24" r="19" /><circle cx="24" cy="24" r="12" opacity="0.7" /><circle cx="24" cy="24" r="2.5" fill="currentColor" stroke="none" /><path d="M24 24 37 11" />
      </svg>
    </span>
  );
}

/**
 * One editorial product card (the owner, 30.11: "a large picture, a floating status, a clean Hebrew title, one
 * button; the seller's raw words and the numbers in the details"). `media` is the picture (or null for the
 * branded cover), `status` the plain badge ({ tone, he, en }) and `pct` its measured number, `cta` the one button.
 */
export function EditorialCard({ images = null, media = null, status = null, pct = null, pctNote = null, title, kicker = null, cta = null, drawerLabel, children }) {
  const { L } = usePlainL();
  // A card with no picture, or whose picture fails, shows as a compact row: the status and the name, never a blank box.
  const [noPicture, setNoPicture] = React.useState(false);
  const giveUp = React.useCallback(() => setNoPicture(true), []);
  const compact = Array.isArray(images) && (images.filter(Boolean).length === 0 || noPicture);
  if (compact) {
    return (
      <article className="lx-ed is-compact">
        <div className="lx-ed-body">
          <div className="lx-ed-text">
            {status ? <span className={`lx-ed-pill is-${status.tone} is-inline`}><span className="lx-ed-pill-text">{L(status.he, status.en)}{pct !== null && pct !== undefined ? <span className="lx-ed-pct"><span dir="ltr">{pct > 0 ? "+" : ""}{pct}%</span>{pctNote ? ` ${pctNote}` : ""}</span> : null}</span></span> : null}
            {kicker ? <p className="lx-ed-kicker">{kicker}</p> : null}
            <h3 className="lx-ed-title">{title}</h3>
          </div>
          {cta}
        </div>
        {children ? (
          <details className="lx-ed-more">
            <summary>{drawerLabel || L("הפרטים המלאים", "Full details")}</summary>
            <div className="lx-ed-drawer">{children}</div>
          </details>
        ) : null}
      </article>
    );
  }
  return (
    <article className="lx-ed">
      <div className="lx-ed-media">
        {images ? <EditorialProductImage candidates={images} className="lx-ed-fill" cover="plain" onGiveUp={giveUp} /> : <><CoverFallback />{media}</>}
        {status ? (
          <span className={`lx-ed-pill is-${status.tone}`}>
            <SmartTip text={statusTip(status) ? L(statusTip(status).he, statusTip(status).en) : null} label={L("מה זה אומר?", "What does it mean?")}>
              <span className="lx-ed-pill-text">
                {L(status.he, status.en)}
                {pct !== null && pct !== undefined ? <span className="lx-ed-pct"><span dir="ltr">{pct > 0 ? "+" : ""}{pct}%</span>{pctNote ? ` ${pctNote}` : ""}</span> : null}
              </span>
            </SmartTip>
          </span>
        ) : null}
      </div>
      <div className="lx-ed-body">
        <div className="lx-ed-text">
          {kicker ? <p className="lx-ed-kicker">{kicker}</p> : null}
          <h3 className="lx-ed-title">{title}</h3>
        </div>
        {cta}
      </div>
      {children ? (
        <details className="lx-ed-more">
          <summary>{drawerLabel || L("הפרטים המלאים", "Full details")}</summary>
          <div className="lx-ed-drawer">{children}</div>
        </details>
      ) : null}
    </article>
  );
}
