// The radar, explained from zero (2026-12-15; the owner: "clearer: which check, what the radar is, what it solves,
// which problem there is, how it helps people make money"). Same film language as RadarOwn (black, one idea per screen,
// blur-to-sharp, one green accent). For sellers and creators who choose a product to sell.
// Every number is the radar's own reading of the morning of 15.12.2026 (the hunter's race on the real pool, run
// 49550690123): 60 new ones that started selling fast, 46 of them over 2,000 similar listings, 3
// with the market open and the world quiet; 16 = Radar 2's sealed mornings in a row. The money part is the mechanism
// only (fewer sellers, room to sell), never an amount or a promise. The check is /magic as it is: paste a product's
// link, get its market (how many sellers, buzz) and its price record. Silent; nothing posted; no "לא/אין".
import { loadFont } from "@remotion/fonts";
import { AbsoluteFill, Easing, interpolate, staticFile, useCurrentFrame } from "remotion";

const he = (w: string) => loadFont({ family: "HeeboHe", url: staticFile(`heebo-hebrew-${w}-normal.woff2`), weight: w });
const la = (w: string) => loadFont({ family: "HeeboLa", url: staticFile(`heebo-latin-${w}-normal.woff2`), weight: w });
Promise.all(["500", "800", "900"].flatMap((w) => [he(w), la(w)]));

export const RADAR_EXPLAIN_SECONDS = 32;
const FPS = 30;
const FONT = "HeeboHe, HeeboLa, sans-serif";
const BLACK = "#000000";
const WHITE = "#f5f5f7";
const GREY = "#86868b";
const DIM = "#2c2c2e";
const OPEN = "#30d158";
const RED = "#ff453a";
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ease = Easing.bezier(0.22, 1, 0.36, 1);
const s = (sec: number) => Math.round(sec * FPS);
const ramp = (f: number, a: number, b: number) => interpolate(f, [s(a), s(b)], [0, 1], { ...clamp, easing: ease });
const live = (f: number, a: number, b: number) => Math.min(ramp(f, a, a + 0.6), 1 - ramp(f, b - 0.45, b));

const Reveal = ({ f, from, to, children, size, color = WHITE, weight = 800, y = 0 }: { f: number; from: number; to: number; children: React.ReactNode; size: number; color?: string; weight?: number; y?: number }) => {
  const a = ramp(f, from, from + 0.7);
  const o = Math.min(a, 1 - ramp(f, to - 0.45, to));
  if (o <= 0) return null;
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 960 + y, transform: `translateY(-50%) scale(${0.96 + a * 0.04})`, opacity: o, filter: `blur(${(1 - a) * 18}px)`,
      fontFamily: FONT, fontWeight: weight, fontSize: size, color, textAlign: "center", direction: "rtl", lineHeight: 1.1, letterSpacing: -2, padding: "0 70px" }}>
      {children}
    </div>
  );
};

const OPEN_AT = new Set([14, 33, 51]);
const FULL_AT = new Set(Array.from({ length: 60 }, (_, i) => i).filter((i) => !OPEN_AT.has(i)).sort((a, b) => ((a * 37) % 61) - ((b * 37) % 61)).slice(0, 46));
if (FULL_AT.size !== 46 || [...OPEN_AT].some((i) => FULL_AT.has(i))) throw new Error("the reading is 46 full and 3 open");

const Pill = ({ children, color = WHITE, bg = DIM }: { children: React.ReactNode; color?: string; bg?: string }) => (
  <div style={{ background: bg, color, fontFamily: FONT, fontWeight: 800, fontSize: 46, padding: "18px 30px", borderRadius: 24, whiteSpace: "nowrap", direction: "rtl", textAlign: "center" }}>{children}</div>
);

export const RadarExplain: React.FC = () => {
  const f = useCurrentFrame();
  // 1 · who and the problem (0–8)
  const crowd = live(f, 2.6, 8.0);
  const crowdN = Math.round(interpolate(f, [s(3.0), s(5.4)], [1, 2000], { ...clamp, easing: Easing.out(Easing.cubic) }));
  // 2 · what the radar is (8–13)
  const scan = live(f, 8.2, 13.2);
  const sweep = ((f - s(8.2)) / 40) * Math.PI * 2;
  // 3 · this morning's reading (13–20)
  const grid = live(f, 13.4, 20.2);
  const grey = ramp(f, 15.4, 16.4);
  const others = ramp(f, 17.6, 18.4);
  // 4 · how it helps you earn (20–24.5) · 5 · trust (24.5–27) · 6 · the check (27–32)
  const lock = live(f, 24.6, 27.2);
  const chain = interpolate(f, [s(25.2), s(26.6)], [0, 16], clamp);
  const check = live(f, 27.2, 32.5);
  const pasted = ramp(f, 27.9, 28.5), answer = ramp(f, 28.9, 29.5);

  const COLS = 6, GAP = 98, DOT = 56;
  const ox = 540 - ((COLS - 1) * GAP) / 2, oy = 1000 - (9 * GAP) / 2;

  return (
    <AbsoluteFill style={{ background: BLACK }}>
      {/* 1 */}
      <Reveal f={f} from={0.1} to={2.6} size={118} y={-80}>מוכרים באונליין?</Reveal>
      <Reveal f={f} from={2.6} to={5.6} size={92} y={-560}>הבעיה: בוחרים מוצר<br />שכבר כולם מוכרים.</Reveal>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: crowd }}>
        <div style={{ fontFamily: FONT, fontWeight: 900, fontSize: 260, color: f < s(5.6) ? WHITE : RED, letterSpacing: -6, direction: "ltr" }}>{crowdN.toLocaleString("en-US")}{crowdN >= 2000 ? "+" : ""}</div>
        <div style={{ fontFamily: FONT, fontWeight: 800, fontSize: 64, color: GREY, direction: "rtl", marginTop: -10 }}>מוכרים על אותו מוצר</div>
      </AbsoluteFill>
      <Reveal f={f} from={5.6} to={8.0} size={86} y={-560}>כולם מתחרים<br />על אותו קונה.</Reveal>

      {/* 2 */}
      <Reveal f={f} from={8.2} to={10.8} size={96} y={-600}>הראדאר של LikeLink</Reveal>
      <Reveal f={f} from={10.8} to={13.2} size={80} y={-600}>סורק כל בוקר<br />אלפי מוצרים באליאקספרס.</Reveal>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: scan, transform: "translateY(60px)" }}>
        <svg width={560} height={560} viewBox="-280 -280 560 560">
          {[90, 170, 250].map((r) => <circle key={r} r={r} fill="none" stroke={DIM} strokeWidth={4} />)}
          <line x1={0} y1={0} x2={Math.cos(sweep) * 250} y2={Math.sin(sweep) * 250} stroke={OPEN} strokeWidth={8} strokeLinecap="round" />
          <circle r={14} fill={OPEN} />
        </svg>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", maxWidth: 940, gap: 16, marginTop: 50, direction: "rtl", opacity: ramp(f, 11.2, 11.8) }}>
          <Pill>כמה מוכרים</Pill><Pill>כמה הזמנות</Pill><Pill>מי מחפש בעולם</Pill>
        </div>
      </AbsoluteFill>

      {/* 3 */}
      <svg width={1080} height={1920} style={{ position: "absolute", inset: 0, opacity: grid }}>
        {Array.from({ length: 60 }, (_, i) => {
          const c = i % COLS, r = Math.floor(i / COLS);
          const isOpen = OPEN_AT.has(i), isFull = FULL_AT.has(i);
          const t = isFull ? grey : isOpen ? 0 : others;
          const col = t > 0.5 ? DIM : isOpen && others > 0.5 ? OPEN : WHITE;
          return <circle key={i} cx={ox + c * GAP} cy={oy + r * GAP} r={(DOT / 2) * (isOpen ? 1 + others * 0.35 : 1)} fill={col} />;
        })}
      </svg>
      <Reveal f={f} from={13.4} to={15.4} size={80} y={-720}>הבוקר: 60 מוצרים חדשים<br />התחילו לרוץ.</Reveal>
      <Reveal f={f} from={15.4} to={17.6} size={78} y={-720}><span style={{ color: GREY }}>46</span> מהם כבר נמכרים<br />אצל יותר מ־2,000 מוכרים.</Reveal>
      <Reveal f={f} from={17.6} to={20.2} size={80} y={-720}>הראדאר מצא<br /><span style={{ color: OPEN }}>3</span> שעוד פתוחים.</Reveal>

      {/* 4 */}
      <Reveal f={f} from={20.4} to={24.4} size={84} y={-240}>מוצר פתוח =<br />פחות מתחרים =<br /><span style={{ color: OPEN }}>מקום למכור</span><br />לפני שהשוק מתמלא.</Reveal>

      {/* 5 */}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: lock, transform: "translateY(140px)" }}>
        <svg width={220} height={260} viewBox="0 0 260 300">
          <path d="M60 130 V90 a70 70 0 0 1 140 0 V130" fill="none" stroke={WHITE} strokeWidth={20} strokeLinecap="round" />
          <rect x={30} y={130} width={200} height={150} rx={22} fill={WHITE} />
          <circle cx={130} cy={205} r={22} fill={OPEN} />
        </svg>
        <div style={{ display: "flex", gap: 12, marginTop: 60, direction: "ltr" }}>
          {Array.from({ length: 16 }, (_, i) => <div key={i} style={{ width: 34, height: 34, borderRadius: 8, background: i < chain ? OPEN : DIM }} />)}
        </div>
      </AbsoluteFill>
      <Reveal f={f} from={24.6} to={27.2} size={78} y={-430}>כל תחזית ננעלת מראש<br />בביטקוין, ונבדקת בפומבי.</Reveal>

      {/* 6 */}
      <Reveal f={f} from={27.2} to={32.5} size={84} y={-640}>בדקו מוצר בעצמכם:</Reveal>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: check }}>
        <div style={{ width: 860, background: "#1c1c1e", borderRadius: 40, padding: "44px 44px 50px", display: "flex", flexDirection: "column", gap: 26 }}>
          <div style={{ fontFamily: FONT, fontWeight: 500, fontSize: 44, color: GREY, direction: "rtl" }}>מדביקים קישור למוצר</div>
          <div style={{ background: "#2c2c2e", borderRadius: 22, padding: "24px 30px", fontFamily: FONT, fontWeight: 500, fontSize: 40, color: WHITE, direction: "ltr", opacity: pasted, whiteSpace: "nowrap", overflow: "hidden" }}>aliexpress.com/item/…</div>
          <div style={{ display: "flex", gap: 18, opacity: answer, transform: `translateY(${(1 - answer) * 20}px)`, direction: "rtl" }}>
            <Pill color={BLACK} bg={OPEN}>השוק פתוח</Pill>
            <Pill>או מלא</Pill>
          </div>
          <div style={{ fontFamily: FONT, fontWeight: 500, fontSize: 40, color: GREY, direction: "rtl", opacity: answer }}>כמה מוכרים · באז · היסטוריית מחיר</div>
        </div>
        <div style={{ marginTop: 70, fontFamily: FONT, fontWeight: 900, fontSize: 132, color: WHITE, direction: "ltr", letterSpacing: -3, opacity: ramp(f, 29.8, 30.4) }}>likelink.ai</div>
        <div style={{ marginTop: 14, fontFamily: FONT, fontWeight: 500, fontSize: 50, color: GREY, direction: "rtl", opacity: ramp(f, 30.0, 30.6) }}>בחינם · הקישור בביו</div>
      </AbsoluteFill>

      {/* the source line */}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "flex-end", paddingBottom: 380, opacity: f >= s(13.4) && f < s(27.2) ? 1 : 0 }}>
        <div style={{ fontFamily: FONT, fontWeight: 500, fontSize: 32, color: "#48484a", direction: "rtl" }}>נתוני הראדאר · בוקר 15.12.2026</div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
