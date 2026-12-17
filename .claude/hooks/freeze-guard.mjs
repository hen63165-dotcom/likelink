#!/usr/bin/env node
// 🧊 The owner's freeze, enforced before a tool runs (the owner, 1.12: "no parameter of Radar V2's algorithm,
// scoring or proof definitions changes… until 29.12"). A PreToolUse hook: an Edit/Write/NotebookEdit of a pinned
// file, or a shell command that writes one, is refused (exit 2) until the freeze's last day. The pinned set is
// read from the tests that already pin it (tests/fixtures/v1-freeze.json, tests/v2Freeze.test.mjs,
// tests/blindTestFreeze.test.mjs), so there is one list. Reading a pinned file is always allowed.
import { readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const read = (f) => { try { return readFileSync(join(root, f), "utf8"); } catch { return ""; } };

export function pinnedFiles() {
  const out = new Map();
  try {
    const v1 = JSON.parse(read("tests/fixtures/v1-freeze.json"));
    for (const f of Object.keys(v1.files || {})) out.set(f, v1.until || "2026-12-29");
  } catch { /* an unreadable pin file pins nothing new */ }
  const v2 = read("tests/v2Freeze.test.mjs");
  const v2Until = (v2.match(/until:\s*"(\d{4}-\d{2}-\d{2})"/) || [])[1] || "2026-12-29";
  const block = (v2.match(/const PINNED = \{([\s\S]*?)\n\};/) || [])[1] || "";
  for (const m of block.matchAll(/"([^"]+)":\s*"[0-9a-f]{64}"/g)) out.set(m[1], v2Until);
  const bt = read("tests/blindTestFreeze.test.mjs");
  for (const m of bt.matchAll(/"((?:src|scripts|radar-v2)\/[^"]+)":\s*"[0-9a-f]{64}"/g)) out.set(m[1], "2026-12-29");
  return out;
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The owner's written exceptions (tests/fixtures/v1-freeze.json `exceptions`): one file, a window of days, her
 * words and the reason. Only an Edit/Write of that exact file inside its window passes; a shell write never does.
 * 17.12: "מאשרת חריג אחד, תכבה ותמזגי" (the YouTube haul collection, a compliance change).
 */
export function freezeExceptions() {
  try {
    const list = JSON.parse(read("tests/fixtures/v1-freeze.json")).exceptions;
    return Array.isArray(list) ? list.filter((e) => e && e.file && e.from && e.until && e.approved && e.why) : [];
  } catch { return []; }
}

export function verdict(input, today = new Date().toISOString().slice(0, 10), pins = pinnedFiles(), exceptions = freezeExceptions()) {
  const tool = String(input?.tool_name || "");
  const ti = input?.tool_input || {};
  const excepted = (f) => /^(Edit|Write|MultiEdit)$/.test(tool) && exceptions.some((e) => e.file === f && e.from <= today && today <= e.until);
  const live = [...pins].filter(([f, until]) => today <= until && !excepted(f)).map(([f]) => f);
  if (!live.length) return null;
  if (/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(tool)) {
    const p = String(ti.file_path || ti.notebook_path || "");
    const rel = relative(root, resolve(root, p)).split("\\").join("/");
    return live.includes(rel) ? rel : null;
  }
  if (tool === "Bash") {
    // A here-document's body is data (a test, a note); its first line, where a redirect would name the
    // target, stays checked.
    const cmd = String(ti.command || "").replace(/(<<-?\s*(['"]?)(\w+)\2[^\n]*)\n[\s\S]*?\n\3(?=\s|$)/g, "$1");
    for (const f of live) {
      if (!cmd.includes(f)) continue;
      const F = esc(f);
      const writes = [
        new RegExp(`>>?\\s*['"]?(?:\\./)?${F}`),
        new RegExp(`\\b(?:sed|perl)\\b[^|;&]*\\s-i[^|;&]*${F}`),
        new RegExp(`\\btee\\b[^|;&]*${F}`),
        new RegExp(`\\b(?:mv|cp|rm|truncate|install|ln)\\b[^|;&]*${F}`),
        new RegExp(`\\bgit\\s+(?:checkout|restore|rm|mv|apply|am|cherry-pick|revert|stash\\s+pop)\\b`),
        /writeFileSync|appendFileSync|createWriteStream|\.write_text\(|open\([^)]*['"][wa]\+?['"]/,
      ];
      if (writes.some((re) => re.test(cmd))) return f;
    }
  }
  return null;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let raw = "";
  process.stdin.on("data", (c) => { raw += c; });
  process.stdin.on("end", () => {
    let input = {};
    try { input = JSON.parse(raw || "{}"); } catch { process.exit(0); }
    const hit = verdict(input);
    if (hit) {
      process.stderr.write(`🧊 ${hit} is frozen until 29.12.2026 (the owner's freeze: docs/radar-v2/FREEZE.md, tests/fixtures/v1-freeze.json). Build beside it in a new file; a change waits for her explicit approval after the freeze.\n`);
      process.exit(2);
    }
    process.exit(0);
  });
}
