// Print only counts and validated machine names. Never log the raw cron payload.
module.exports = function verify(mode, data, core) {
  let errors = 0;
  function fail(message) { errors++; core.error(message); }
  const count = n => Number.isSafeInteger(n) && n >= 0;
  if (data?.ok !== true || data.error) return core.setFailed("Cloud operation failed or missing status");
  if (mode === "price-watch") {
    const rows = data.results;
    if (!Array.isArray(rows) || rows.length !== data.checked || !rows.length ||
        rows.some(r => typeof r?.ok !== "boolean" || (r.ok && !(Number.isFinite(r.live) && r.live > 0)))) {
      return core.setFailed("Missing or inconsistent price results");
    }
    const measured = rows.filter(r => r.ok).length;
    const missing = rows.filter(r => r.reason === "no_item_number").length;
    core.info(`Measured ${measured}/${rows.length}, no item number ${missing}`);
    if (!measured || (data.measured !== undefined && data.measured !== measured)) fail("No reliable price coverage");
    else if (measured < rows.length) core.warning(`Missing prices: ${rows.length - measured}`);
    if (count(data.selected) && rows.length < data.selected) fail("Price run ended before selected items were processed");
  } else {
    if (!["light", "daily"].includes(mode) || data.cron !== mode) return core.setFailed("Unexpected cron mode");
    const due = mode === "light" ? data.due : data;
    const holds = new Set(["no_dupe", "too_soon", "every_strong_candidate_was_posted_or_its_trend_is_recent", "nothing_clears_the_bar_today"]);
    const held = r => r?.ok === false && holds.has(r.held) && !r.error && !r.reason;
    if (due?.ok !== true || !Array.isArray(due.ran) || due.ran.some(r =>
      !held(r) && (r?.ok !== true || r.held || r.error))) fail("Due queue incomplete or failed");
    if (Array.isArray(due?.ran) && due.ran.some(held)) core.info("Editorial holds (no publication): " + due.ran.filter(held).length);
    if (due?.budgetHit) core.warning("Queue budget reached");
    if (mode === "daily" && data.daily?.skipped === "already_ran") {
      core.info("Daily duplicate suppressed");
    } else {
      if (mode === "daily") {
        for (const key of ["payoutRun", "siteCycle", "growthCycle", "cloudCycle", "ownerReport"]) {
          const r = data[key];
          if (key === "ownerReport" && r?.ok === false && !r.skipped && !r.error) {
            // Never expose provider response bodies, addresses or credential values.
            const code = typeof r.reason === "string" && /^(no_api_key|resend_error_[45][0-9]{2})$/.test(r.reason)
              ? r.reason : "delivery_failed";
            fail(key + " incomplete: " + code);
            continue;
          }
          if (!r || r.error || ["time_budget", "not_run"].includes(r.skipped) || (r.ok === false && !r.skipped)) fail(key + (r?.skipped === "time_budget" ? " incomplete: time_budget" : " incomplete"));
          else if (r.skipped) core.warning(key + " skipped");
        }
      }
      if (!Array.isArray(data.autonomousJobs)) fail("Missing autonomous job results");
      else for (const job of data.autonomousJobs) {
        const name = /^[a-z][a-z0-9-]{0,60}$/.test(job?.id || "") ? job.id : "unknown";
        if (name !== "unknown" && count(job.durationMs) && job.durationMs >= 45000 && mode === "light")
          core.warning(name + " used at least half of the 90s budget");
        if (name === "unknown" || job.error || job.summaryWriteError || (job.failures ?? 0) !== 0) {
          fail(name + " failed" + (count(job?.failures) ? ": " + job.failures : ""));
        } else if (job.deferred === true && job.skipped === "time_budget") core.warning(name + " deferred");
        else if (["cooldown", "campaign_already_ran_today"].includes(job.skipped)) core.info(name + " held");
        else if (job.ok !== true) fail(name + " unsuccessful");
        else {
          core.info(name + " ok" + (count(job.durationMs) ? " ms=" + job.durationMs : ""));
          if (job.deadLettered > 0 && count(job.deadLettered)) core.warning(name + " dead letters=" + job.deadLettered);
          if (Array.isArray(job.external)) core.info(name + " connections missing=" + job.external.filter(x => x?.status === "NEEDS_CONNECTION").length);
        }
      }
    }
  }
  if (errors) core.setFailed(`${errors} cloud checks failed. Inspect before any retry.`);
};
