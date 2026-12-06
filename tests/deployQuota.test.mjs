// Vercel's Hobby plan allows 100 deployments a day, and Vercel builds every branch pushed to the repository. On 6.12
// the GitHub Pages mirror (gh-pages, force-pushed after every site run) took 32 of a day's 100, and main's production
// deploy of PR #329 was refused with "Deployment rate limited". The mirror now carries its own vercel.json that turns
// Vercel's Git deployments off for that branch (git.deploymentEnabled false, read from the pushed commit).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const wf = readFileSync(new URL("../.github/workflows/deploy-frontend.yml", import.meta.url), "utf8");

test("the gh-pages mirror tells Vercel to skip it, before it is pushed", () => {
  const write = wf.indexOf(`printf '{"git":{"deploymentEnabled":false}}\\n' > "$stage/vercel.json"`);
  const push = wf.indexOf("git push --force origin gh-pages");
  assert.ok(write > 0, "the mirror writes its own vercel.json");
  assert.ok(push > write, "written into the stage before the push");
  const json = JSON.parse(`{"git":{"deploymentEnabled":false}}`);
  assert.equal(json.git.deploymentEnabled, false);
});

test("the main site's own vercel.json keeps Git deployments on for main", () => {
  const v = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  assert.notEqual(v.git?.deploymentEnabled, false, "main must keep deploying");
});
