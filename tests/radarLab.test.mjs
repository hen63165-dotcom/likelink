// The lab's follow-the-leader (radarLab.js, 28.11: an outside audit found the radar's own orders behind
// the simple ranking on its history): each morning the rule with the best record over days whose outcome
// was already known that morning, never its own day or a later one; the simple ranking with no record.
import test from "node:test";
import assert from "node:assert/strict";
import { LEADER_POOL, followLeader } from "../src/lib/growth/radarLab.js";

const row = (d, hits) => ({ d, v: Object.fromEntries(Object.entries(hits).map(([id, h]) => [id, { hits: h, k: 20 }])) });

test("follow the leader is walk-forward: a day never sees its own outcome or a later one", () => {
  const rows = [
    row("2026-11-20", { ranking: 4, confirmed: 9, "beats-noise": 1 }),
    row("2026-11-21", { ranking: 5, confirmed: 2, "beats-noise": 3 }),
    row("2026-11-24", { ranking: 6, confirmed: 1, "beats-noise": 8 }),
    row("2026-11-25", { ranking: 7, confirmed: 0, "beats-noise": 2 }),
  ];
  const fl = followLeader(rows, 3);
  // 20.11 and 21.11: nothing known yet (20.11 + 3 = 23.11) → the simple ranking.
  assert.deepEqual(fl.map((r) => r.leader), ["ranking", "ranking", "confirmed", "confirmed"]);
  // 24.11 knows 20.11 and 21.11: confirmed 11/40 beats ranking 9/40. 25.11 knows the same two days only.
  assert.equal(fl[2].hits, 1);
  assert.equal(fl[2].rank, 6);
  // Changing a later day's outcome never changes an earlier choice.
  const changed = followLeader([...rows.slice(0, 3), row("2026-11-25", { ranking: 0, confirmed: 20, "beats-noise": 0 })], 3);
  assert.deepEqual(changed.slice(0, 3).map((r) => r.leader), fl.slice(0, 3).map((r) => r.leader));
});

test("on a tie the simple ranking leads, and every pooled rule exists in the lab", async () => {
  const fl = followLeader([row("2026-11-20", { ranking: 5, confirmed: 5 }), row("2026-11-24", { ranking: 1, confirmed: 9 })], 3);
  assert.equal(fl[1].leader, "ranking");
  const { VARIANTS } = await import("../src/lib/growth/radarLab.js");
  for (const id of LEADER_POOL) assert.ok(VARIANTS.some((v) => v.id === id), id);
});
