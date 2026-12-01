import { Composition } from "remotion";
import { REEL, timeline } from "../reels/radar-explainer.mjs";
import { Reel } from "./Reel";
import { fontsReady } from "./theme";

fontsReady.catch(() => {});

export const RemotionRoot: React.FC = () => (
  <Composition
    id="RadarExplainer"
    component={Reel}
    width={REEL.width}
    height={REEL.height}
    fps={REEL.fps}
    durationInFrames={timeline(REEL).frames}
    defaultProps={{ reel: REEL }}
  />
);
