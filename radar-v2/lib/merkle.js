// 🌳 The day's Merkle tree over every claim (the owner, 29.11: "Uncopyable Hash-Chained Merkle Log", selective
// disclosure). Every claim line of the day's sheets (growth, arrival and trap books, in BOOKS order, each book's
// lines in their sealed order) is one leaf, salted with 16 random bytes kept only in V2's encrypted state:
//   leaf  = SHA-256("v2leaf|<day>|<book>|<salt>|<line>")
//   node  = SHA-256("v2node|<left>|<right>"); an odd node at the end of a level goes up unchanged (never doubled)
//   empty = SHA-256("v2empty|<day>") on a day with no claim (a NO_LOCK day)
// The root is sealed in the day's book m, which is in the day's root, which is in the chain, which is signed and
// sent to Bitcoin. A graded claim is then proven alone: its line, its salt and the sibling hashes up to the root —
// never another claim of the day (each sibling is a hash of a salted leaf, so nothing behind it can be guessed).
// Pure: the SHA-256 function is passed in (node's crypto in the runner and the tests).
import { BOOKS, SHEET } from "./registry.js";

const HEX = /^[0-9a-f]{64}$/;
const SALT = /^[0-9a-f]{32}$/;

export const leafText = (d, book, salt, line) => `v2leaf|${d}|${book}|${salt}|${line}`;
export const nodeText = (l, r) => `v2node|${l}|${r}`;
export const emptyText = (d) => `v2empty|${d}`;

/** The day's leaves in order: [{ book, line }] from the sealed texts (each sheet's header line is not a leaf). */
export function leavesOf(texts = {}) {
  const out = [];
  for (const b of BOOKS) {
    if (!SHEET.test(b) || typeof texts[b] !== "string") continue;
    for (const line of texts[b].split("\n").slice(1)) if (line) out.push({ book: b, line });
  }
  return out;
}

/** Every level of the tree, from the leaf hashes (level 0) to the root. */
export function levelsOf(hashes = [], sha256) {
  const levels = [hashes.slice()];
  while (levels.at(-1).length > 1) {
    const prev = levels.at(-1);
    const next = [];
    for (let i = 0; i < prev.length; i += 2) next.push(i + 1 < prev.length ? sha256(nodeText(prev[i], prev[i + 1])) : prev[i]);
    levels.push(next);
  }
  return levels;
}

/** The tree of a day: { leaves: [{ book, line, salt, hash }], root, n }. `salts[i]` belongs to leaf i. */
export function treeOf(d, texts = {}, salts = [], sha256) {
  const leaves = leavesOf(texts).map((x, i) => {
    const salt = String(salts[i] || "");
    if (!SALT.test(salt)) throw new Error("merkle: every leaf needs its salt");
    return { ...x, salt, hash: sha256(leafText(d, x.book, salt, x.line)) };
  });
  if (!leaves.length) return { leaves, root: sha256(emptyText(d)), n: 0, levels: [] };
  const levels = levelsOf(leaves.map((l) => l.hash), sha256);
  return { leaves, root: levels.at(-1)[0], n: leaves.length, levels };
}

/** The book m's lines: where each book's leaves start and how many, then the whole day's root. */
export function merkleLines(tree) {
  const lines = [];
  let at = 0;
  for (const b of BOOKS) {
    if (!SHEET.test(b)) continue;
    const n = tree.leaves.filter((l) => l.book === b).length;
    if (n) lines.push(`m|${b}|${at}|${n}`);
    at += n;
  }
  lines.push(`m|all|${tree.n}|${tree.root}`);
  return lines;
}

/** The day's Merkle root a sealed m book's text holds: { n, root } or null. */
export function merkleOfText(t) {
  const m = /(?:^|\n)m\|all\|(\d+)\|([0-9a-f]{64})(?:\n|$)/.exec(String(t || ""));
  return m ? { n: Number(m[1]), root: m[2] } : null;
}

/** The sibling path of leaf i: ["L:<hash>" | "R:<hash>", …] from the leaf up (L = the sibling is on the left). */
export function pathOf(levels = [], i) {
  const path = [];
  let k = i;
  for (let l = 0; l < levels.length - 1; l++) {
    const row = levels[l];
    const sib = k % 2 ? k - 1 : k + 1;
    if (sib < row.length) path.push(`${k % 2 ? "L" : "R"}:${row[sib]}`);
    k = Math.floor(k / 2);
  }
  return path;
}

/** The root a leaf and its path arrive at. */
export function rootFromPath(leafHash, path = [], sha256) {
  let h = leafHash;
  for (const step of path) {
    const m = /^([LR]):([0-9a-f]{64})$/.exec(String(step));
    if (!m) return null;
    h = m[1] === "L" ? sha256(nodeText(m[2], h)) : sha256(nodeText(h, m[2]));
  }
  return h;
}

/** One claim's inclusion proof (what is published once it is graded): { d, book, i, line, salt, leaf, path, n, root }. */
export function proofOf(d, tree, i) {
  const x = tree?.leaves?.[i];
  if (!x) return null;
  return { d, book: x.book, i, line: x.line, salt: x.salt, leaf: x.hash, path: pathOf(tree.levels, i), n: tree.n, root: tree.root };
}

/** Anyone's check of one inclusion proof: the leaf from its own text, the path to the root. */
export function checkProof(p, sha256) {
  if (!p || !SALT.test(String(p.salt || "")) || !HEX.test(String(p.root || ""))) return { ok: false, why: "shape" };
  const leaf = sha256(leafText(p.d, p.book, p.salt, p.line));
  if (leaf !== p.leaf) return { ok: false, why: "leaf" };
  return rootFromPath(leaf, p.path, sha256) === p.root ? { ok: true } : { ok: false, why: "path" };
}
