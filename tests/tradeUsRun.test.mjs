// 🇺🇸 US customs inside the real run (scripts/catalog/trend-radar.mjs run()) with every answer faked:
// 28.11 api.census.gov answered its robots.txt with a firewall page to every runner while its API answered
// the owner's own key with data. With the key the official API is asked; a rule that closes the path is
// always respected; without the key nothing is asked; the key never reaches the board or the log.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { run } from "../scripts/catalog/trend-radar.mjs";

const KEY = "census-key-0123456789abcdef";
const WAF = "<html><head><title>Request Rejected</title></head><body>The requested URL was rejected.</body></html>";

function net({ robots = WAF, robotsStatus = 200 } = {}) {
  const asked = [];
  const res = (body, status = 200, type = "application/json") => ({ ok: status === 200, status, headers: { get: (h) => (h.toLowerCase() === "content-type" ? type : null) }, json: async () => JSON.parse(body), text: async () => body, clone: () => res(body, status, type) });
  const fetchImpl = async (url) => {
    const u = new URL(String(url));
    if (u.hostname !== "api.census.gov") return res("{}", 404);
    asked.push(u);
    if (u.pathname === "/robots.txt") return res(robots, robotsStatus, robotsStatus === 200 && robots.startsWith("<html") ? "text/html" : "text/plain");
    if (u.searchParams.get("key") !== KEY) return res("<html><head><title>Missing Key</title></head></html>", 200, "text/html");
    const month = u.searchParams.get("time");
    if (month > "2026-09") return res("", 204);
    if (u.searchParams.get("COMM_LVL") === "HS2") return res(JSON.stringify([["GEN_VAL_MO", "COMM_LVL", "I_COMMODITY", "CTY_CODE", "time"], ["2106998514", "HS2", "95", "5700", month]]));
    // Every partner, every month: one toy line that doubled from a year earlier.
    const recent = month >= "2026-07";
    return res(JSON.stringify([["I_COMMODITY", "I_COMMODITY_SDESC", "GEN_VAL_MO", "GEN_QY1_MO", "COMM_LVL", "CTY_CODE", "time"], ["9503000090", "TOYS NESOI", recent ? "4000000" : "1500000", recent ? "40000" : "15000", "HS10", u.searchParams.get("CTY_CODE"), month]]));
  };
  return { asked, fetchImpl };
}
const go = (env, n) => run(mkdtempSync(join(tmpdir(), "us-")), { env: { RADAR_SUGGEST: "0", RADAR_DISCOVER: "0", ...env }, fetchImpl: n.fetchImpl, now: Date.parse("2026-11-28T06:00:00Z"), politeMs: 0 });

test("with the owner's key: an unreadable rules file (a firewall page) leaves the official API open", async () => {
  const n = net();
  const r = await go({ CENSUS_API_KEY: KEY }, n);
  assert.equal(r.sources.tradeUs, "OK");
  assert.equal(r.board.tradeUs.reporter, "US");
  assert.equal(r.board.tradeUs.latest, "2026-09");
  assert.ok(r.board.tradeUs.partners.length > 0);
  assert.ok(r.log.some((l) => l.includes("official API is asked with the owner's own key")));
  assert.doesNotMatch(JSON.stringify(r.board) + r.log.join("\n"), new RegExp(KEY), "the key never reaches the board or the log");
});

test("a rule that closes the path is respected, key or not; without the key nothing is asked", async () => {
  const closed = net({ robots: "User-agent: *\nDisallow: /data/", robotsStatus: 200 });
  const r = await go({ CENSUS_API_KEY: KEY }, closed);
  assert.equal(r.sources.tradeUs, "ROBOTS_DISALLOW");
  assert.ok(closed.asked.every((u) => u.pathname === "/robots.txt"), "only the rules file was read");
  const none = net();
  const r2 = await go({}, none);
  assert.equal(r2.sources.tradeUs, "REQUIRES_CONNECTION");
  assert.equal(none.asked.length, 0);
});
