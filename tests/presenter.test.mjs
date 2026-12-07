// The radar presenter (the owner, 6.12): her own AI presenter, made once in Gemini, says each new line in his cloned
// voice with his lips redrawn (scripts/media/presenter/, .github/workflows/presenter.yml). Every line file is public
// copy, so it keeps the site's wording rules: what IS (never "לא" / "אין" / "ללא"), no exclamation mark, no promise,
// and it ends on the comment word the account's AutoDM answers ("רדאר").
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const dir = "scripts/media/presenter/lines";
const files = readdirSync(new URL(`../${dir}`, import.meta.url)).filter((f) => f.endsWith(".json"));
const NEGATIVE = /(?:^|[^א-ת])[ושכלבמה]{0,2}(?:לא|אין|ללא)(?=[^א-ת]|$)/;
const PROMISE = /מובטח|בטוח|הבטח|הכי |מספר 1|מספר אחת|היחיד|לפני כולם|תתפוצץ|להתפוצץ|רווח|תרוויח|הכנסה|חינם|מתנ/;

test("presenter: every line file is clean public copy", () => {
  assert.ok(files.length >= 1, "at least one line file");
  for (const f of files) {
    const spec = JSON.parse(read(`${dir}/${f}`));
    assert.match(spec.id, /^presenter-[a-z0-9-]+$/, `${f}: id`);
    assert.ok(Array.isArray(spec.lines) && spec.lines.length >= 2 && spec.lines.length <= 8, `${f}: 2–8 lines`);
    for (const [i, line] of spec.lines.entries()) {
      for (const key of ["say", "show"]) {
        const text = String(line[key] || "");
        assert.ok(text.length > 0, `${f} line ${i + 1}: ${key}`);
        assert.doesNotMatch(` ${text} `, NEGATIVE, `${f} line ${i + 1}: ${key} says what is`);
        assert.doesNotMatch(text, /!/, `${f} line ${i + 1}: no exclamation mark`);
        assert.doesNotMatch(text, PROMISE, `${f} line ${i + 1}: no promise or hype`);
      }
      const rows = line.show.split("|");
      assert.ok(rows.length <= 2 && rows.every((r) => r.length <= 30), `${f} line ${i + 1}: two short caption rows`);
    }
    const last = spec.lines.at(-1);
    assert.match(last.say, /כתבו רדאר בתגובות/, `${f}: ends on the comment word`);
    assert.ok(spec.variants?.length >= 1, `${f}: a voice variant`);
  }
});

test("presenter: the voice is his clip's, the lips are the studio's, nothing is posted from the run", () => {
  const wf = read(".github/workflows/presenter.yml");
  assert.match(wf, /cp scripts\/media\/presenter\/source\/ref\.wav/);
  assert.match(wf, /speak\.py --script "\$LINES"/);
  assert.match(wf, /presenter\.py --base/);
  assert.match(wf, /gh release upload presenter-preview/);
  assert.doesNotMatch(wf, /upload-post|instagram|graph\.facebook|api\.linkedin/i, "the run never posts");
  const py = read("scripts/media/presenter/presenter.py");
  assert.match(py, /import musetalk as mt/);
  assert.match(py, /וידאו AI/);
  assert.match(read("scripts/media/voice/speak.py"), /never a real person's voice/);
});
