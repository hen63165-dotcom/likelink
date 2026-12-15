// "It's already yours. Almost." (2026-12-15; the owner: "clearer, stronger, more powerful, in the style Apple makes
// today, built on the ownership effect"). Apple's current film language: black, one idea per screen, very large type,
// slow blur-to-sharp reveals, one accent. The ownership effect: the viewer first holds the product (it is in their cart,
// it is theirs), so losing it to a full market is felt; then the radar is theirs too (their check, their morning).
// Every number is the radar's own reading of the morning of 15.12.2026 (the hunter's race on the real pool, run
// 49550690123): 60 new listings that started selling fast, 46 SATURATED (over 2,000 similar listings), 3 early; 16 =
// Radar 2's sealed mornings in a row. Silent on purpose (TikTok's trending sound is added there). No "לא/אין", no promise.
import { loadFont } from "@remotion/fonts";
import { AbsoluteFill, Easing, interpolate, staticFile, useCurrentFrame } from "remotion";

const he = (w: string) => loadFont({ family: "HeeboHe", url: staticFile(`heebo-hebrew-${w}-normal.woff2`), weight: w });
const la = (w: string) => loadFont({ family: "HeeboLa", url: staticFile(`heebo-latin-${w}-normal.woff2`), weight: w });
Promise.all(["500", "800", "900"].flatMap((w) => [he(w), la(w)]));

export const RADAR_OWN_SECONDS = 21;
const FPS = 30;
const FONT = "HeeboHe, HeeboLa, sans-serif";
const BLACK = "#000000";
const WHITE = "#f5f5f7";
const GREY = "#86868b";
const DIM = "#2c2c2e";
const OPEN = "#30d158";
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ease = Easing.bezier(0.22, 1, 0.36, 1);
const s = (sec: number) => Math.round(sec * FPS);
const ramp = (f: number, a: number, b: number) => interpolate(f, [s(a), s(b)], [0, 1], { ...clamp, easing: ease });

// A word or line that arrives from soft blur to sharp and leaves the same way (Apple's current reveal).
const Reveal = ({ f, from, to, children, size, color = WHITE, weight = 800, y = 0 }: { f: number; from: number; to: number; children: React.ReactNode; size: number; color?: string; weight?: number; y?: number }) => {
  const a = ramp(f, from, from + 0.7);
  const b = 1 - ramp(f, to - 0.45, to);
  const o = Math.min(a, b);
  if (o <= 0) return null;
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 960 + y, transform: `translateY(-50%) scale(${0.96 + a * 0.04})`, opacity: o, filter: `blur(${(1 - a) * 18}px)`,
      fontFamily: FONT, fontWeight: weight, fontSize: size, color, textAlign: "center", direction: "rtl", lineHeight: 1.08, letterSpacing: -2, padding: "0 70px" }}>
      {children}
    </div>
  );
};

// The 60 products of that morning; which 46 were full and which 3 stayed open is fixed (positions only).
const OPEN_AT = new Set([14, 33, 51]);
const FULL_AT = new Set(Array.from({ length: 60 }, (_, i) => i).filter((i) => !OPEN_AT.has(i)).sort((a, b) => ((a * 37) % 61) - ((b * 37) % 61)).slice(0, 46));
if (FULL_AT.size !== 46 || [...OPEN_AT].some((i) => FULL_AT.has(i))) throw new Error("the reading is 46 full and 3 open");

const Cart = ({ glow }: { glow: number }) => (
  <svg width={420} height={360} viewBox="0 0 420 360">
    <path d="M30 60 H90 L135 250 H350 L385 110 H110" fill="none" stroke={WHITE} strokeWidth={18} strokeLinecap="round" strokeLinejoin="round" />
    <circle cx={165} cy={305} r={24} fill={WHITE} />
    <circle cx={325} cy={305} r={24} fill={WHITE} />
    <circle cx={245} cy={175} r={36 + glow * 6} fill={OPEN} opacity={0.35 + glow * 0.65} />
  </svg>
);

export const RadarOwn: React.FC = () => {
  const f = useCurrentFrame();
  // Beat timings (seconds)
  const cart = Math.min(ramp(f, 0.2, 1.0), 1 - ramp(f, 4.6, 5.2));
  const grid = Math.min(ramp(f, 5.4, 6.4), 1 - ramp(f, 12.2, 12.8));
  const grey = ramp(f, 7.6, 8.8);
  const others = ramp(f, 10.0, 10.8);
  const seal = Math.min(ramp(f, 13.0, 13.8), 1 - ramp(f, 16.6, 17.1));
  const chain = interpolate(f, [s(14.6), s(16.2)], [0, 16], clamp);
  const end = ramp(f, 17.4, 18.2);

  const COLS = 6, GAP = 98, DOT = 56;
  const ox = 540 - ((COLS - 1) * GAP) / 2, oy = 990 - (9 * GAP) / 2;

  return (
    <AbsoluteFill style={{ background: BLACK }}>
      {/* 1 — it's yours: the product in your cart */}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: cart, transform: `translateY(${170 + (1 - cart) * 30}px)` }}>
        <Cart glow={Math.sin(f / 9) * 0.5 + 0.5} />
      </AbsoluteFill>
      <Reveal f={f} from={0.1} to={2.6} size={112} y={-330}>יש לכם מוצר בעגלה.</Reveal>
      <Reveal f={f} from={2.6} to={5.0} size={112} y={-330}>הוא כמעט שלכם.</Reveal>

      {/* 2 — the market this morning */}
      <svg width={1080} height={1920} style={{ position: "absolute", inset: 0, opacity: grid }}>
        {Array.from({ length: 60 }, (_, i) => {
          const c = i % COLS, r = Math.floor(i / COLS);
          const isOpen = OPEN_AT.has(i), isFull = FULL_AT.has(i);
          const t = isFull ? grey : isOpen ? 0 : others;
          const col = t > 0.5 ? DIM : isOpen && others > 0.5 ? OPEN : WHITE;
          const rr = (DOT / 2) * (isOpen ? 1 + others * 0.35 : 1);
          return <circle key={i} cx={ox + c * GAP} cy={oy + r * GAP} r={rr} fill={col} />;
        })}
      </svg>
      <Reveal f={f} from={5.4} to={7.6} size={96} y={-700}>60 מוצרים חדשים התחילו לרוץ הבוקר.</Reveal>
      <Reveal f={f} from={7.6} to={10.0} size={78} y={-700} color={WHITE}><span style={{ color: GREY }}>46</span> מהם כבר נמכרים<br />אצל יותר מ־2,000 מוכרים.</Reveal>
      <Reveal f={f} from={10.0} to={12.6} size={96} y={-700}><span style={{ color: OPEN }}>3</span> עוד פתוחים.</Reveal>

      {/* 3 — the radar is yours */}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: seal, transform: `translateY(${150}px)` }}>
        <svg width={240} height={280} viewBox="0 0 260 300">
          <path d="M60 130 V90 a70 70 0 0 1 140 0 V130" fill="none" stroke={WHITE} strokeWidth={20} strokeLinecap="round" />
          <rect x={30} y={130} width={200} height={150} rx={22} fill={WHITE} />
          <circle cx={130} cy={205} r={22} fill={OPEN} />
        </svg>
        <div style={{ display: "flex", gap: 12, marginTop: 70, direction: "ltr" }}>
          {Array.from({ length: 16 }, (_, i) => <div key={i} style={{ width: 34, height: 34, borderRadius: 8, background: i < chain ? OPEN : DIM }} />)}
        </div>
      </AbsoluteFill>
      <Reveal f={f} from={12.8} to={14.8} size={104} y={-420}>הראדאר שלכם בודק לפני שאתם קונים.</Reveal>
      <Reveal f={f} from={14.8} to={17.0} size={88} y={-420}>כל בוקר. חתום מראש בביטקוין.</Reveal>

      {/* 4 — your first check */}
      <Reveal f={f} from={17.3} to={21.5} size={92} y={-340}>הבדיקה הראשונה שלכם.</Reveal>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: end, filter: `blur(${(1 - end) * 16}px)` }}>
        <div style={{ fontFamily: FONT, fontWeight: 900, fontSize: 150, color: WHITE, direction: "ltr", letterSpacing: -3 }}>likelink.ai</div>
        <div style={{ marginTop: 26, fontFamily: FONT, fontWeight: 500, fontSize: 52, color: GREY, direction: "rtl" }}>בחינם · הקישור בביו</div>
      </AbsoluteFill>

      {/* the source line */}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "flex-end", paddingBottom: 380 }}>
        <div style={{ fontFamily: FONT, fontWeight: 500, fontSize: 32, color: "#48484a", direction: "rtl" }}>נתוני הראדאר · בוקר 15.12.2026</div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
