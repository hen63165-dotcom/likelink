#!/usr/bin/env node
// ⛓️ The open ledger's archive of Bitcoin-anchored days (→ /ledger/anchors.json). The radar's board keeps the
// newest 10 anchored days only (otsUpgrade.js anchorsBoard), while a call is graded 14 days or more after its
// seal day: so every deploy adds today's anchors to the archive already published, and a graded call's seal
// day stays checkable in Bitcoin from /ledger. Public data only (the same anchors the locked board shows:
// days, roots, blocks and complete .ots proofs, never a call). A day already in the archive is never replaced.
//
//   node scripts/ledger/anchors-archive.mjs <board.json> <out.json> [previous-url] [seed.json]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { mergeAnchors } from "../../src/lib/standard/openLedger.js";

const [boardPath, outPath, previousUrl = "https://hen63165-dotcom.github.io/likelink/ledger/anchors.json", seedPath = "public/ledger/anchors.json"] = process.argv.slice(2);
const read = (p) => { try { return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : null; } catch { return null; } };

const board = read(boardPath);
const seed = read(seedPath);
let previous = null;
try {
  const res = await fetch(previousUrl, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(20_000) });
  previous = res.ok ? await res.json() : null;
} catch { previous = null; }

// The archive first: a day it already holds keeps its first published proof.
const list = mergeAnchors(previous?.list, seed?.list, board?.anchors?.list).slice(0, 4000);
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, `${JSON.stringify({ v: 1, at: new Date().toISOString().slice(0, 10), source: "radar board anchors (otsUpgrade.js anchorsBoard)", list }, null, 1)}\n`);
console.log(`ledger anchors: ${list.length} days (previous ${previous?.list?.length ?? 0}, seed ${seed?.list?.length ?? 0}, board ${board?.anchors?.list?.length ?? 0}); newest ${list[0]?.d || "-"}, oldest ${list.at(-1)?.d || "-"}`);
