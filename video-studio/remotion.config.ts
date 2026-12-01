// The LikeLink reels studio (video-studio/README.md). Local / CLI only: nothing here runs on Vercel.
import { Config } from "@remotion/cli/config";

Config.setEntryPoint("./src/index.ts");
Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);
