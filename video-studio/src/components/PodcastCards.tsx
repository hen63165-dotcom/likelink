// The podcast reel's top cards (reels/radar-podcast.mjs), on warm ivory above the presenter's window:
//   CompassCard: the scenario machine — its three roles light up as the voice names them, each with its first move
//                (the reviewed playbook titles of src/lib/compass/compass.js);
//   LockCard:    a sealed call exactly as the radar's public record says it — sealed in advance, the day's ledger root,
//                the Bitcoin block that holds it, the measured change since the seal, the public grading day.
// (The rising curve is TrendChart in Cards.tsx: a drawing, and it says so.)
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { C, CLAMP, FONT } from "../theme";
import { Badge, Seal } from "./Cards";

const nf = new Intl.NumberFormat("he-IL");
const Ltr: React.FC<{ children: React.ReactNode }> = ({ children }) => <bdi dir="ltr" style={{ unicodeBidi: "isolate" }}>{children}</bdi>;
const dm = (d: string) => `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}`;

const Frame: React.FC<{ children: React.ReactNode; title: string; foot?: string }> = ({ children, title, foot }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 18, stiffness: 140 } });
  return (
    <div dir="rtl" style={{ position: "absolute", inset: 0, padding: "26px 56px 14px", display: "flex", flexDirection: "column", alignItems: "center", fontFamily: FONT, color: C.ink, opacity: enter, transform: `translateY(${(1 - enter) * 26}px)` }}>
      <div style={{ fontWeight: 800, fontSize: 26, letterSpacing: "0.3em", color: C.taupe, direction: "ltr" }}>LIKELINK RADAR</div>
      <div style={{ marginTop: 14, fontWeight: 900, fontSize: 56, lineHeight: 1.1 }}>{title}</div>
      {children}
      {foot ? <div style={{ marginTop: "auto", fontWeight: 500, fontSize: 26, color: C.taupe }}>{foot}</div> : null}
    </div>
  );
};

/** The rising curve: a drawing of the shape the radar looks for (a flat line that turns up), and it says so. */
export const ChartCard: React.FC = () => {
  const frame = useCurrentFrame();
  const draw = interpolate(frame, [6, 60], [0, 1], CLAMP);
  const pts = [[0, 330], [100, 326], [200, 332], [300, 318], [400, 322], [500, 298], [600, 258], [700, 186], [800, 92], [880, 30]];
  const d = pts.map((p, i) => `${i ? "L" : "M"}${p[0]},${p[1]}`).join(" ");
  const len = 1250;
  const dotX = interpolate(draw, [0, 1], [0, 880], CLAMP);
  const dotY = pts.reduce((y, p, i) => (i && dotX >= pts[i - 1][0] && dotX <= p[0] ? pts[i - 1][1] + ((dotX - pts[i - 1][0]) / (p[0] - pts[i - 1][0])) * (p[1] - pts[i - 1][1]) : y), 330);
  const glow = 0.5 + 0.5 * Math.sin(frame / 5);
  return (
    <Frame title="ככה נראית תחילת עלייה" foot="איור להמחשה">
      <div style={{ marginTop: 26, direction: "ltr" }}>
        <svg width="940" height="400" viewBox="-30 0 940 380">
          <defs>
            <linearGradient id="fillUp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={C.gold} stopOpacity="0.35" /><stop offset="1" stopColor={C.gold} stopOpacity="0" /></linearGradient>
          </defs>
          {[90, 180, 270, 360].map((y) => <line key={y} x1="-30" x2="910" y1={y} y2={y} stroke={C.hair} strokeWidth="2" />)}
          <path d={`${d} L880,370 L0,370 Z`} fill="url(#fillUp)" opacity={draw} />
          <path d={d} fill="none" stroke={C.ink} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={len} strokeDashoffset={len * (1 - draw)} />
          <circle cx={dotX} cy={dotY} r={26 + 8 * glow} fill={C.gold} opacity={0.25} />
          <circle cx={dotX} cy={dotY} r="17" fill={C.gold} stroke={C.ink} strokeWidth="5" />
        </svg>
      </div>
    </Frame>
  );
};

export type Role = { id: string; short: string; move: string; at: number | null };

/** `roles[].at` is seconds from this card's start; the newest role named so far is lit. */
export const CompassCard: React.FC<{ roles: Role[] }> = ({ roles }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const now = frame / fps;
  const named = roles.filter((r) => r.at !== null && now >= (r.at as number));
  const active = named.at(-1) || null;
  const pop = active ? spring({ frame: frame - Math.round((active.at as number) * fps), fps, config: { damping: 12, stiffness: 190 } }) : 0;
  return (
    <Frame title="מכונת התרחישים" foot={"נקודת הכרעה · ⁦48–72⁩ שעות אחרי הכניסה"}>
      <div style={{ marginTop: 34, width: "100%", display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 14, padding: 10, borderRadius: 999, background: "rgba(200,169,106,.14)", boxShadow: "inset 0 0 0 2px rgba(200,169,106,.5)" }}>
        {roles.map((r) => {
          const on = active?.id === r.id;
          const was = named.some((x) => x.id === r.id);
          return (
            <div key={r.id} style={{ height: 92, borderRadius: 999, display: "flex", alignItems: "center", justifyContent: "center", gap: 12, background: on ? C.ink : "transparent", color: on ? C.ivory : C.taupe, fontWeight: 900, fontSize: 44, transform: on ? `scale(${0.94 + 0.06 * pop})` : undefined }}>
              {was && !on ? <span style={{ width: 14, height: 14, borderRadius: 7, background: C.gold }} /> : null}
              {r.short}
            </div>
          );
        })}
      </div>
      <div style={{ marginTop: 40, fontWeight: 500, fontSize: 32, color: C.taupe }}>הצעד הראשון ל־<Ltr>24</Ltr> השעות הקרובות</div>
      <div style={{ marginTop: 10, height: 76, fontWeight: 900, fontSize: 58, opacity: active ? 0.4 + 0.6 * pop : 0.25, color: C.ink }}>
        {active ? <span style={{ background: C.gold, padding: "0 18px", borderRadius: 14 }}>{active.move}</span> : "סוחרים · משפיענים · קונים"}
      </div>
    </Frame>
  );
};

export type LockFacts = { sealed: string; root: string; block: number; change: number; dayN: number; due: string; asOf: string };

export const LockCard: React.FC<{ facts: LockFacts }> = ({ facts }) => {
  const frame = useCurrentFrame();
  const count = interpolate(frame, [18, 54], [0, facts.change], CLAMP);
  return (
    <Frame title="הנעילה בביטקוין" foot={`הציון בפומבי ב־${dm(facts.due)} · נכון ל־${dm(facts.asOf)}`}>
      <div style={{ marginTop: 20 }}><Badge text="ננעל מראש" /></div>
      <div style={{ marginTop: 22, display: "flex", alignItems: "center", gap: 28 }}>
        <Seal size={112} />
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ fontWeight: 800, fontSize: 40 }}>נחתם ב־<Ltr>{dm(facts.sealed)}</Ltr> · בלוק <Ltr>{nf.format(facts.block)}</Ltr></div>
          <div style={{ fontWeight: 500, fontSize: 28, color: C.taupe }}>שורש היום <Ltr><span style={{ fontFamily: "ui-monospace, monospace", color: C.ink }}>{facts.root.slice(0, 12)}…</span></Ltr></div>
        </div>
      </div>
      <div style={{ marginTop: 16, fontWeight: 900, fontSize: 100, lineHeight: 1, color: C.green }}><Ltr>+{count.toFixed(1)}%</Ltr></div>
      <div style={{ marginTop: 6, fontWeight: 500, fontSize: 30 }}>בהזמנות מאז החתימה · יום <Ltr>{facts.dayN}</Ltr> מתוך <Ltr>14</Ltr></div>
    </Frame>
  );
};
