// EXP-013 feasibility only. Run in the existing protected research workspace
// after winner-study: node scripts/research/exp013-audit.mjs research-out
// No downloads, uploads, predictions or writes. Never log identifiers.
import { firstSeen, morning, bandOf, priceBand } from "../../research/lib/winnerStudy.js";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

export function audit(days) {
  const dates = Object.keys(days).sort(), first = firstSeen(days), seen = new Set();
  const groups = {}, ranked = new Set();
  const score = (id) => { let h = 2166136261; for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0),16777619); return h >>> 0; };
  function add(key, win) {
    const g = groups[key] ??= { eligible:0, missing:0, graded:0, hits:0 };
    g.eligible++;
    if (win == null) g.missing++;
    else { g.graded++; if (win) g.hits++; }
  }
  for (const d of dates) {
    const m = morning(days,d,{first,memStart:dates[0]});
    if (!m) continue;
    // Exploratory only. Never select on availability of the outcome.
    const phase = d < "2026-12-01" ? "early" : "late";
    const pool = m.rows.filter(r => r.pace == null && !seen.has(r.id) && r.base < 30);
    pool.sort((a,b) => score(d+"|"+a.id)-score(d+"|"+b.id));
    const rank = [...m.rows].filter(r => m.rankOf.has(r.id) && !ranked.has(r.id))
      .sort((a,b) => m.rankOf.get(a.id)-m.rankOf.get(b.id));
    const n = Math.min(20,pool.length,rank.length);
    for (let i=0;i<n;i++) {
      ranked.add(rank[i].id);
      add(phase+":paceTop",rank[i].win);
      add(phase+":smallSample",pool[i].win);
    }
    for (const r of m.rows) {
      if (r.pace != null) continue;
      add("allListingDays",r.win);
      if (seen.has(r.id)) continue;
      seen.add(r.id); // lock the first eligible day even if its label is missing
      const prior = new Date(Date.parse(d)-7*86400000).toISOString().slice(0,10);
      const reason = Number.isFinite(days[prior]?.o?.[r.id]) ? "nonPositiveBase"
        : r.age === 0 ? (r.censored ? "archiveStart" : "firstObserved")
        : r.age < 7 ? "shortHistory" : days[prior]?.o ? "missingListing" : "missingDay";
      add("unique",r.win);
      if (r.win == null) add("missing:"+r.obs,null);
      add(phase+(r.base<30?":small":":other"),r.win);
      if (r.base<30 && r.win==null) add("smallMissing:"+r.obs,null);
      add(reason,r.win);
      add("orders:"+bandOf(r.base),r.win);
      add("price:"+priceBand(r.price),r.win);
      for (const k of ["s","h","c"]) if (days[d][k]?.[r.id] != null) add("available:"+k,r.win);
    }
  }
  return { verdict:"DIAGNOSTIC_ONLY", groups };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2];
  if (dir === "--test") {
    const days = { "2026-11-01":{o:{a:10,b:10,c:0}}, "2026-11-02":{o:{a:20,b:11}},
      "2026-11-08":{o:{a:20,c:10,f:10}}, "2026-11-09":{o:{a:50,b:30},s:{b:99}},
      "2026-11-15":{o:{c:19,f:20}} };
    const g = audit(days).groups;
    assert.deepEqual(g.unique,{eligible:4,missing:1,graded:3,hits:2});
    assert.equal(g.allListingDays.eligible,6);
    assert.equal(g.nonPositiveBase.hits,0);
    assert.equal(g.firstObserved.hits,1);
    assert.equal(g["available:s"],undefined);
    assert.equal(g.archiveStart.missing,1);
    assert.deepEqual(audit({}).groups,{});
    console.log("EXP-013 fixture passed");
  } else {
    const { open } = await import("../../memory/lib/vault.js");
    const secret = process.env.MEMORY_KEY || process.env.AUTOPILOT_SECRET;
    if (!secret || !dir) throw Error("Requires protected winner-study workspace");
    const days = {};
    for (const name of readdirSync(dir).filter(n=>/^\d{4}-\d{2}\.enc$/.test(n)).sort()) {
      const month = open(readFileSync(join(dir,name)),secret);
      for (const [d,day] of Object.entries(month.days)) {
        if (days[d] || !d.startsWith(name.slice(0,7)+"-")) throw Error("Archive mismatch");
        days[d]=day;
      }
    }
    const out = audit(days);
    const ref = JSON.parse(readFileSync(join(dir,"winner-study.json"),"utf8")).tables.pace.NO_HISTORY;
    const g = out.groups.allListingDays;
    assert.ok(g && g.graded===ref.n && g.hits===ref.wins,"Reconcile with winner-study before use");
    console.log(JSON.stringify(out));
  }
}
