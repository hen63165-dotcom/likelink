// 🧊 The freeze guard hook (.claude/hooks/freeze-guard.mjs, .claude/settings.json): a pinned file is refused
// before a tool writes it, until the freeze's last day; reading it, and every other file, stays open.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pinnedFiles, verdict } from "../.claude/hooks/freeze-guard.mjs";

const F = ["radar-v2", "lib", "score.js"].join("/");
const bash = (command) => ({ tool_name: "Bash", tool_input: { command } });

test("the hook reads one pinned list from the freeze tests and refuses writes to it until 29.12", () => {
  const pins = pinnedFiles();
  const v1 = Object.keys(JSON.parse(readFileSync("tests/fixtures/v1-freeze.json", "utf8")).files);
  for (const f of v1) assert.ok(pins.has(f), f);
  for (const f of [F, "scripts/radar-v2/run.mjs", "docs/radar-v2/FREEZE.md", "src/lib/growth/radarVersus.js"]) assert.ok(pins.has(f), f);
  const day = "2026-12-03";
  assert.equal(verdict({ tool_name: "Edit", tool_input: { file_path: F } }, day, pins), F);
  assert.equal(verdict(bash(`sed -i 's/a/b/' ${F}`), day, pins), F);
  assert.equal(verdict(bash(`echo x > ${F}`), day, pins), F);
  assert.equal(verdict(bash(`cat > ${F} <<'EOF'\nx\nEOF`), day, pins), F, "a here-document's target is checked");
  assert.equal(verdict(bash(`cat > tests/note.txt <<'EOF'\necho x > ${F}\nEOF`), day, pins), null, "its body is data");
  assert.equal(verdict(bash(`cat ${F} | head`), day, pins), null);
  assert.equal(verdict({ tool_name: "Edit", tool_input: { file_path: "src/components/discover/radar.jsx" } }, day, pins), null);
  assert.equal(verdict({ tool_name: "Edit", tool_input: { file_path: F } }, "2026-12-30", pins), null);
  const settings = JSON.parse(readFileSync(".claude/settings.json", "utf8"));
  assert.match(JSON.stringify(settings.hooks.PreToolUse), /freeze-guard\.mjs/);
});
