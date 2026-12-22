// EXP-015: the truth ledger under the second protocol, read only. node scripts/research/genesis-truth2.mjs <board.json>
// Verifies the board's root (SHA-256), its Ed25519 signature under the pinned key and each book's line in the root with
// the radar's own verifiers (read only), probes what each capability needs (files, env names as booleans), and prints
// one state per capability plus what every failure owes. Writes nothing. Never prints a key or a value.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { truthLedger2 } from "../../research/lib/genesisTruth2.mjs";
import { verifyBooks } from "../../src/lib/growth/radarVerify.js";
import { verifyRootSig } from "../../src/lib/growth/radarSign.js";
import { RADAR_KEY } from "../../src/lib/growth/radarKey.js";

const [boardPath, ...flags] = process.argv.slice(2);
const flag = flags.includes("--json") ? "--json" : null;
const LIVE = flags.includes("--live");
if (!boardPath) { console.error("usage: genesis-truth2.mjs <board-public.json> [--json]"); process.exit(2); }
const board = JSON.parse(readFileSync(boardPath, "utf8"));
const exps = {};
for (const f of readdirSync("research/experiments")) if (f.endsWith(".json")) exps[f.replace(/\.json$/, "")] = JSON.parse(readFileSync(`research/experiments/${f}`, "utf8"));

const books = await verifyBooks(board);
const sig = await verifyRootSig(board.ledger, RADAR_KEY);
const bookRow = (name) => books.rows.find((r) => r.book === name);
const evidenceOf = (name) => ({ rootOk: books.root?.ok === true, sig: sig.state, inRoot: bookRow(name)?.root === true });
const share = (t) => { const m = /(\d+)\/(\d+)/.exec(String(t || "")); return m ? { hits: +m[1], of: +m[2] } : null; };
const last = (id) => { const r = exps[id]?.results; return Array.isArray(r) ? r[r.length - 1] || {} : {}; };
const env = (n) => Boolean(process.env[n]);
// --live: ask the live server itself what is connected (a public GET that answers booleans only, never a value).
let liveWa = null;
if (LIVE) {
  try {
    const r = await fetch("https://vjitiuirqfysexsxdxqx.supabase.co/functions/v1/api/store?mode=whatsapp", { headers: { Origin: "https://likelink2.vercel.app" }, signal: AbortSignal.timeout(15000) });
    const j = await r.json();
    if (r.ok && j?.connected) liveWa = { code: true, connected: Boolean(j.connected.token && j.connected.appSecret && j.connected.verifyToken) };
    else liveWa = { code: r.status !== 404, connected: null };
  } catch { liveWa = { code: null, connected: null }; }
}
const file = (p) => existsSync(p);

const capabilities = [
  { id: "whatsapp-advisor", area: "customer value", what: "the WhatsApp shopping advisor", yardstick: "WhatsApp price bots",
    requirements: [
      { what: LIVE ? "the bot's code answering on the live server" : "the bot's code (api/_utils/whatsappHandler.mjs)", ok: LIVE ? liveWa.code : file("api/_utils/whatsappHandler.mjs") },
      { what: LIVE ? "the owner's Meta connection, as the live server reports it" : "the owner's Meta connection (secrets in this environment)", ok: LIVE ? liveWa.connected : ["WHATSAPP_TOKEN", "WHATSAPP_APP_SECRET", "WHATSAPP_VERIFY_TOKEN"].every(env) },
    ],
    alternatives: [{ id: "site-magic", what: "the same check on the site's /magic page, already live", equivalent: false, requirements: [{ what: "magic handler", ok: file("api/_utils/magicHandler.mjs") }] }] },
  { id: "agentic-benchmark", area: "decision quality", what: "a public shopping-agent benchmark run", yardstick: "Visa Agentic Commerce Benchmark, EComAgentBench",
    requirements: [{ what: "an approved budget for language-model calls (PAID_GENERATION=enabled)", ok: process.env.PAID_GENERATION === "enabled" }],
    alternatives: [{ id: "sealed-decisions", what: "deterministic decision tasks graded on LikeLink's own sealed records (EXP-016's look back)", equivalent: false, requirements: [{ what: "the autopsy code", ok: file("research/lib/genesisAutopsy.mjs") }] }] },
  { id: "wholesale-sourcing", area: "coverage", what: "wholesale (factory) prices for bulk orders", yardstick: "1688 buying agents",
    requirements: [{ what: "an official 1688 cross-border API account (a whitelisted buyer account; the owner's application)", ok: env("ALI1688_APP_KEY") }],
    alternatives: [{ id: "retail-upper-bound", what: "the store's own retail price the radar already records, used as an upper bound of the unit cost in the merchant unit", equivalent: false, requirements: [{ what: "the merchant unit", ok: file("src/lib/merchant/merchantUnit.js") }] }] },
];
const lookBacks = [
  { id: "genesis-exp-009", what: "GENESIS (EXP-009), look back", yardstick: "momentum", source: "research/experiments/EXP-009.json", side: share(last("EXP-009").evaluation_precision?.genesis), base: share(last("EXP-009").evaluation_precision?.momentum) },
  { id: "genesis-exp-011", what: "GENESIS NEXT (EXP-011), its chosen contender, look back", yardstick: "the radar's rule", source: "research/experiments/EXP-011.json", side: share(last("EXP-011").evaluation_once_per_listing?.accel), base: share(last("EXP-011").evaluation_once_per_listing?.radar) },
].filter((x) => x.side && x.base);
const day = (board.at || new Date().toISOString()).slice(0, 10);
const studies = { "genesis-exp-009": "EXP-016", "genesis-exp-011": "EXP-016" };
const g = board.googleRace?.all, rv = board.rivals?.all;
const races = [
  { id: "before-google", what: "sealed calls against Google's own search", yardstick: "Google's search box and trending", source: "board.googleRace", counts: g ? { ahead: g.ahead, behind: g.googleFirst, lateRead: g.lateRead, quiet: g.quiet } : null },
  { id: "before-rivals", what: "sealed calls against the trend companies' open feeds", yardstick: "the trend companies' feeds", source: "board.rivals", counts: rv ? { ahead: rv.ahead, behind: rv.rivalFirst, quiet: rv.quiet } : null },
];
const L = truthLedger2(board, { evidence: { versus: evidenceOf("versus") }, capabilities, lookBacks, races, day, studies });
if (flag === "--json") { console.log(JSON.stringify({ evidence: { root: books.root, signature: sig, books: books.rows.length, matched: books.matched, broken: books.broken }, ...L }, null, 2)); process.exit(0); }
console.log(`EXP-015 evidence: root ${books.root?.ok ? "hash OK" : "NOT VERIFIED"} (${books.root?.d}) · signature ${sig.state} (key ${sig.kid || "-"}) · books in the root ${books.rows.filter((r) => r.root === true).length}/${books.rows.length} · broken ${books.broken.length}`);
console.log(`EXP-015 truth ledger · ${Object.entries(L.count).map(([k, v]) => `${k} ${v}`).join(" · ")}`);
for (const r of L.rows) {
  const ev = r.decided != null ? ` · mornings ${r.wins}-${r.losses}-${r.ties} p ${r.p == null ? "-" : r.p.toFixed(4)} adj ${r.pAdj == null ? "-" : r.pAdj.toFixed(4)}${r.interval ? ` · diff ${r.interval.diff.toFixed(1)} pts [${r.interval.lo.toFixed(1)}, ${r.interval.hi.toFixed(1)}] (DEFF 3)` : ""}${r.worst ? ` · worst case ${r.worst.diff.toFixed(1)}` : ""} · evidence ${r.evidence}`
    : r.race ? ` · ahead ${r.race.ahead} behind ${r.race.behind} quiet ${r.race.quiet}${r.race.lateRead != null ? ` late read ${r.race.lateRead}` : ""}`
    : r.interval ? ` · diff ${r.interval.diff.toFixed(1)} pts [${r.interval.lo.toFixed(1)}, ${r.interval.hi.toFixed(1)}]` : "";
  console.log(`${r.state.padEnd(20)} ${r.id} — ${r.what} vs ${r.yardstick} (${r.why})${ev}`);
}
for (const q of L.queue) console.log(`research queue: ${q.id} [${q.state}] → ${q.nextInvestigation}${q.study ? ` · studied by ${q.study}` : q.owed ? " · OWED: no registered study" : ""}`);
