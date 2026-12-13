// The 1999 / 2000 reproduction (the owner's directive, 13.12): what the check answers around the listings line,
// with no search echo. Prints one row per scenario; run before and after a change to the interpretation layer.
import { hypeOf } from "../../src/lib/growth/hypeMeter.js";
import { oneAnswer } from "../../src/lib/growth/oneAnswer.js";
import { lightOf, LIGHT_NAMES } from "../../src/lib/v2/trapCheck.js";

const rows = [];
for (const listings of [1998, 1999, 2000, 2001, 2002]) {
  for (const [name, orders, weekPct] of [["orders missing, trend missing", null, null], ["500 orders, -20% a week", 500, -20]]) {
    // The server's own conversion of the store's field (api/_utils/magicHandler.mjs measureHype).
    const hype = hypeOf({ phrase: "soap dispenser", suggestions: ["soap dispenser refill"], listings, orders: orders === null ? Number(undefined) : orders });
    const sell = oneAnswer({ hype, weekPct, role: "sell" });
    const light = lightOf(hype.demand ? hype : hype.level);
    rows.push({ listings, scenario: name, level: hype.level, sellTitle: sell.title, sellTone: sell.tone, marketLabel: sell.lights[0].label, homeLight: light.light, homeName: LIGHT_NAMES[light.light][0] });
  }
}
// Number(null) is 0: a missing order count read as a measured zero.
rows.push({ note: "Number(null)", value: Number(null), "Number('')": Number("") });
console.log(JSON.stringify(rows, null, 1));
