// The studio's look (the owner, 30.11): warm ivory, ink, gold for the key words — the same family as the
// luxury product frames (src/lib/social/templates.js) and the site. Heebo throughout, as on the site.
import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";

const face = (family: string, file: string, weight: string) => loadFont({ family, url: staticFile(`fonts/${file}`), weight });
export const fontsReady = Promise.all(
  ["500", "800", "900"].flatMap((w) => [face("HeeboHe", `heebo-hebrew-${w}-normal.woff2`, w), face("HeeboLa", `heebo-latin-${w}-normal.woff2`, w)]),
);

export const FONT = "HeeboHe, HeeboLa, sans-serif";
export const C = {
  ivory: "#FAF9F7",
  sand: "#EFE9E0",
  ink: "#151311",
  taupe: "#6F6A62",
  hair: "#DDD7CE",
  gold: "#FACC15",
  deepGold: "#B88A00",
  green: "#15803D",
} as const;
export const CLAMP = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
