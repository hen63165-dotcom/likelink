// The top half of the split-screen: what the radar shows, on warm ivory. Three cards —
//   TrendChart: a rising line drawn over the scene (labelled "איור להמחשה": a drawing, never a measurement);
//   ProofCard: a sealed call as the radar's public record says it (the seal day, its Bitcoin block, the
//              change in orders since the seal, the day it is true for) with the "ננעל לפני כולם" badge;
//   GradeCard: the grading day, hit or miss, kept in the book;
//   ProductCard: a product photo with its facts (for reels about one product).
import { Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { C, CLAMP, FONT } from "../theme";

const nf = new Intl.NumberFormat("he-IL");
const Ltr: React.FC<{ children: React.ReactNode }> = ({ children }) => <bdi dir="ltr" style={{ unicodeBidi: "isolate" }}>{children}</bdi>;

const Panel: React.FC<{ children: React.ReactNode; label?: string }> = ({ children, label }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 18, stiffness: 120 } });
  return (
    <div dir="rtl" style={{ position: "absolute", inset: 0, padding: "30px 56px 18px", display: "flex", flexDirection: "column", fontFamily: FONT, color: C.ink, opacity: enter, transform: `translateY(${(1 - enter) * 24}px)` }}>
      <div style={{ fontWeight: 800, fontSize: 28, letterSpacing: "0.3em", color: C.taupe, direction: "ltr", textAlign: "center" }}>LIKELINK RADAR</div>
      {children}
      {label ? <div style={{ marginTop: "auto", textAlign: "center", fontWeight: 500, fontSize: 24, color: C.taupe }}>{label}</div> : null}
    </div>
  );
};

export const Seal: React.FC<{ size?: number }> = ({ size = 96 }) => (
  <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="50" cy="50" r="46" fill="none" stroke={C.deepGold} strokeWidth="3" />
    <circle cx="50" cy="50" r="38" fill={C.gold} />
    <text x="50" y="64" textAnchor="middle" fontFamily="HeeboLa, sans-serif" fontWeight="900" fontSize="42" fill={C.ink}>₿</text>
  </svg>
);

export const Badge: React.FC<{ text: string }> = ({ text }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - 10, fps, config: { damping: 11, stiffness: 180 } });
  return <div style={{ display: "inline-flex", alignItems: "center", gap: 12, padding: "12px 26px", borderRadius: 999, background: C.ink, color: C.gold, fontWeight: 800, fontSize: 34, transform: `scale(${0.8 + 0.2 * s})`, opacity: s }}>{text}</div>;
};

export const TrendChart: React.FC = () => {
  const frame = useCurrentFrame();
  const draw = interpolate(frame, [8, 70], [0, 1], CLAMP);
  // A quiet line that turns up at the end: the shape the radar looks for (a drawing).
  const pts = [[0, 300], [90, 296], [180, 300], [270, 288], [360, 292], [450, 270], [540, 236], [630, 176], [720, 96], [800, 40]];
  const d = pts.map((p, i) => `${i ? "L" : "M"}${p[0]},${p[1]}`).join(" ");
  const len = 1100;
  const dotX = interpolate(draw, [0, 1], [0, 800], CLAMP);
  const dotY = pts.reduce((y, p, i) => (i && dotX >= pts[i - 1][0] && dotX <= p[0] ? pts[i - 1][1] + ((dotX - pts[i - 1][0]) / (p[0] - pts[i - 1][0])) * (p[1] - pts[i - 1][1]) : y), 300);
  return (
    <Panel label="איור להמחשה">
      <div style={{ marginTop: 20, textAlign: "center", fontWeight: 800, fontSize: 50, lineHeight: 1.15 }}>ככה נראית תחילת עלייה</div>
      <div style={{ marginTop: 22, display: "flex", justifyContent: "center", direction: "ltr" }}>
        <svg width="860" height="300" viewBox="-20 0 840 340">
          {[80, 160, 240, 320].map((y) => <line key={y} x1="-20" x2="820" y1={y} y2={y} stroke={C.hair} strokeWidth="2" />)}
          <path d={d} fill="none" stroke={C.ink} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={len} strokeDashoffset={len * (1 - draw)} />
          <circle cx={dotX} cy={dotY} r="16" fill={C.gold} stroke={C.ink} strokeWidth="5" />
        </svg>
      </div>
    </Panel>
  );
};

export type ProofFacts = { sealed: string; block: number; change: number; dayN: number; due: string; asOf: string };
const dm = (d: string) => `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}`;

export const ProofCard: React.FC<{ facts: ProofFacts }> = ({ facts }) => {
  const frame = useCurrentFrame();
  const count = interpolate(frame, [20, 60], [0, facts.change], CLAMP);
  return (
    <Panel label={`נכון ל־${dm(facts.asOf)}`}>
      <div style={{ marginTop: 22, display: "flex", justifyContent: "center" }}><Badge text="ננעל לפני כולם" /></div>
      <div style={{ marginTop: 24, display: "flex", alignItems: "center", justifyContent: "center", gap: 30 }}>
        <Seal size={118} />
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ fontWeight: 800, fontSize: 40 }}>נחתם ב־<Ltr>{dm(facts.sealed)}</Ltr></div>
          <div style={{ fontWeight: 500, fontSize: 32, color: C.taupe }}>בלוק ביטקוין <Ltr>{nf.format(facts.block)}</Ltr></div>
        </div>
      </div>
      <div style={{ marginTop: 20, textAlign: "center" }}>
        <div style={{ fontWeight: 900, fontSize: 92, lineHeight: 1, color: C.green }}><Ltr>+{count.toFixed(1)}%</Ltr></div>
        <div style={{ marginTop: 6, fontWeight: 500, fontSize: 30 }}>בהזמנות מאז החתימה · יום <Ltr>{facts.dayN}</Ltr> מתוך <Ltr>14</Ltr></div>
      </div>
    </Panel>
  );
};

export const GradeCard: React.FC<{ facts: ProofFacts }> = ({ facts }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const a = spring({ frame: frame - 6, fps, config: { damping: 15 } });
  const b = spring({ frame: frame - 16, fps, config: { damping: 15 } });
  const chip = (text: string, bg: string, fg: string, s: number) => <div style={{ padding: "18px 40px", borderRadius: 24, background: bg, color: fg, fontWeight: 900, fontSize: 52, transform: `scale(${0.85 + 0.15 * s})`, opacity: s }}>{text}</div>;
  return (
    <Panel label="כל קביעה נשארת בספר הפתוח">
      <div style={{ marginTop: 30, textAlign: "center", fontWeight: 800, fontSize: 52 }}>יום הציון: <Ltr>{dm(facts.due)}</Ltr></div>
      <div style={{ marginTop: 44, display: "flex", justifyContent: "center", gap: 28 }}>
        {chip("פגיעה", "#E7F5EE", C.green, a)}
        {chip("החטאה", "#FDF1E3", "#8A4B08", b)}
      </div>
      <div style={{ marginTop: 44, textAlign: "center", fontWeight: 500, fontSize: 38, color: C.taupe }}>בפומבי, לכל אחד</div>
    </Panel>
  );
};

export const ProductCard: React.FC<{ image: string; title: string; facts?: string }> = ({ image, title, facts }) => (
  <Panel label={facts}>
    <div style={{ marginTop: 24, display: "flex", justifyContent: "center" }}>
      <div style={{ width: 560, height: 560, borderRadius: 28, overflow: "hidden", background: C.sand }}><Img src={/^https?:/.test(image) ? image : staticFile(image)} style={{ width: "100%", height: "100%", objectFit: "cover" }} /></div>
    </div>
    <div style={{ marginTop: 20, textAlign: "center", fontWeight: 800, fontSize: 44 }}>{title}</div>
  </Panel>
);
