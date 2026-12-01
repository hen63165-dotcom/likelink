// One reel from its data (reels/*.mjs): the scenes in order, each fading in over the one before.
// host → the host over the whole frame with the captions low in the safe area; split → the radar's card on
// top, the host in a podcast window below. The call to action ends the reel in big type.
import { AbsoluteFill, Sequence, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { FADE, timeline } from "../reels/radar-explainer.mjs";
import { C, CLAMP, FONT } from "./theme";
import { HostScene } from "./components/Host";
import { SplitScene } from "./components/Split";
import { Captions } from "./components/Captions";
import { GradeCard, ProofCard, TrendChart } from "./components/Cards";

export type ReelProps = { reel: any };

const Fade: React.FC<{ children: React.ReactNode; first: boolean }> = ({ children, first }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const o = first ? 1 : interpolate(frame, [0, FADE * fps], [0, 1], CLAMP);
  return <AbsoluteFill style={{ opacity: o }}>{children}</AbsoluteFill>;
};

export const Reel: React.FC<ReelProps> = ({ reel }) => {
  const { fps } = useVideoConfig();
  const t = timeline(reel);
  const facts = { ...reel.facts, asOf: reel.asOf };
  return (
    <AbsoluteFill style={{ backgroundColor: C.ivory, fontFamily: FONT }}>
      {t.scenes.map((s: any, i: number) => {
        const from = Math.round(s.start * fps);
        const dur = Math.round(s.seconds * fps) + (i < t.scenes.length - 1 ? Math.round(FADE * fps) : 0);
        const card = s.top === "chart" ? <TrendChart /> : s.top === "proof" ? <ProofCard facts={facts} /> : s.top === "grade" ? <GradeCard facts={facts} /> : null;
        return (
          <Sequence key={s.id} from={from} durationInFrames={dur} name={s.id}>
            <Fade first={i === 0}>
              {s.kind === "split" ? (
                <SplitScene host={reel.host} card={card} captions={s.captions} />
              ) : (
                <AbsoluteFill>
                  <HostScene host={reel.host} />
                  {/* low in the safe area: under her face and the microphone, above Instagram's caption zone (1500+) */}
                  <Captions captions={s.captions} top={1345} size={s.cta ? 76 : 68} />
                </AbsoluteFill>
              )}
            </Fade>
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
