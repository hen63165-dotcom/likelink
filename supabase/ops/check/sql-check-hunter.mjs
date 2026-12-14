// The hunter's recovery start, on the same throwaway database (see sql-check.mjs).
export function run({ psql, fn, check }) {
  let failed = 0;
  const ok = (n, c, e) => { if (!check(n, c, e)) failed++; };
  psql(fn("supabase/ops/hunter_recover.sql", "ops_hunter_recover"));
  const today = new Date().toISOString().slice(0, 10);
  const ago = (min) => new Date(Date.now() - min * 60_000).toISOString();
  const runOf = (o) => ({ head_branch: "main", status: "completed", conclusion: "success", created_at: ago(300), updated_at: ago(240), ...o });
  let n = 500;
  const play = ({ radar = [runOf({})], v2 = [runOf({ updated_at: ago(200) })], v3 = [runOf({ updated_at: ago(150) })], status = undefined, starts = [], answer = true } = {}) => {
    psql("truncate public.ops_hunter_recover, net._http_response, net.sent, public.kv;");
    const ids = { radar: ++n, v2: ++n, v3: ++n };
    psql(`insert into public.ops_hunter_recover (kind, at, detail) values ('ask', now() - interval '30 minutes', '${JSON.stringify({ day: today, ...ids })}');`);
    if (answer) for (const [k, runs] of Object.entries({ radar, v2, v3 })) psql(`insert into net._http_response (id, status_code, content) values (${ids[k]}, 200, '${JSON.stringify({ workflow_runs: runs })}');`);
    if (status !== undefined) psql(`insert into public.kv (key, value) values ('ops:hunter:status', '${JSON.stringify(status)}');`);
    for (const m of starts) psql(`insert into public.ops_hunter_recover (kind, at, detail) values ('start', now() - interval '${m} minutes', '${JSON.stringify({ day: today })}');`);
    const act = psql("select public.ops_hunter_recover();").trim();
    const sent = psql("select coalesce(json_agg(body), '[]') from net.sent where kind = 'post';").trim();
    return { act, sent: JSON.parse(sent) };
  };
  const complete = { day: today, sheet: true, worldDue: 0, birthsDue: 0 };

  let r = play({ status: { day: today, sheet: false, worldDue: 0, birthsDue: 0 } });
  ok("the hunter reported today's result incomplete, nothing runs → one recovery pass on main", r.act === "start" && r.sent.length === 1 && r.sent[0].ref === "main" && r.sent[0].inputs.pass === "recovery", JSON.stringify(r.sent));
  r = play({});
  ok("no report today at all (the morning hunt never ran or never reported) → one recovery pass", r.act === "start" && r.sent.length === 1);
  r = play({ status: complete });
  ok("today's result reported complete → no start", r.act === "ok" && r.sent.length === 0);
  r = play({ status: { ...complete, day: "2026-01-01" } });
  ok("a complete report of another day is not today's → a pass", r.act === "start");
  r = play({ radar: [runOf({ status: "in_progress", conclusion: null })] });
  ok("the radar is running → no start", r.act === "ok" && r.sent.length === 0);
  r = play({ v3: [runOf({ head_branch: "claude/x", status: "queued", conclusion: null })] });
  ok("a hunter run is queued on any branch → no start", r.act === "ok");
  r = play({ v2: [runOf({ updated_at: ago(20) })] });
  ok("Radar V2 ended 20 minutes ago → too early, no start", r.act === "ok");
  r = play({ v2: [runOf({ conclusion: "failure", updated_at: ago(200) })] });
  ok("Radar V2 did not succeed today → no start", r.act === "ok");
  r = play({ v3: [runOf({ updated_at: ago(5) })] });
  ok("the hunter ended 5 minutes ago → its report is awaited, no start", r.act === "ok");
  r = play({ starts: [30] });
  ok("a start 30 minutes ago → no second start yet", r.act === "ok");
  r = play({ starts: [130] });
  ok("a start more than two hours ago and still incomplete → the second start", r.act === "start");
  r = play({ starts: [300, 130] });
  ok("two starts today → never a third", r.act === "ok");
  r = play({ answer: false });
  ok("GitHub's answers are missing → no start (fail closed)", r.act === "ok" && r.sent.length === 0);
  ok("every tick asks GitHub again (three questions)", psql("select count(*) from net.sent where kind = 'get';").trim() === "3");
  return failed;
}
