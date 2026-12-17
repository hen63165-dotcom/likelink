// Prints fresh pilot codes and their links (node scripts/pilot/codes.mjs [n]). Who gets which code is kept by the
// owner, outside this repository; nothing is sent from here.
import { randomBytes } from "node:crypto";
import { pilotCodes, pilotLink, PILOT } from "../../src/lib/growth/pilot.js";
const n = Math.min(50, Number(process.argv[2]) || PILOT.size);
for (const c of pilotCodes(randomBytes(n * 16), n)) console.log(`${c}\t${pilotLink(c)}`);
