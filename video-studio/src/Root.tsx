import { Composition, staticFile } from "remotion";
import { REEL, timeline } from "../reels/radar-explainer.mjs";
import { PODCAST, podcastTimeline } from "../reels/radar-podcast.mjs";
import { Reel } from "./Reel";
import { PodcastReel } from "./PodcastReel";
import { fontsReady } from "./theme";

fontsReady.catch(() => {});

export const RemotionRoot: React.FC = () => (
  <>
    <Composition
      id="RadarExplainer"
      component={Reel}
      width={REEL.width}
      height={REEL.height}
      fps={REEL.fps}
      durationInFrames={timeline(REEL).frames}
      defaultProps={{ reel: REEL }}
    />
    {/* The podcast reel's length is its narration's: read from the report render.mjs puts in public/voice. */}
    <Composition
      id="RadarPodcast"
      component={PodcastReel}
      width={PODCAST.width}
      height={PODCAST.height}
      fps={PODCAST.fps}
      durationInFrames={900}
      defaultProps={{ reel: PODCAST, report: null as any }}
      calculateMetadata={async ({ props }) => {
        const report = props.report || (await fetch(staticFile(PODCAST.voice.report)).then((r) => r.json()));
        return { durationInFrames: podcastTimeline(PODCAST, report).frames, props: { ...props, report } };
      }}
    />
  </>
);
