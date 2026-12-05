// 🕯️ The quiet hours, in one place for the site's own servers.
//
// The owner's rule: nothing is posted on Saturday, or on Friday from 15:00, Israel time. Radar V2's feed and
// creative queue keep the same rule in their own files (V2 never loads the site's code); until 4.12 the
// site's own posting paths had none: the owner's channel engine sent a post on Saturday 21.11 at 18:44.
//
// Pure: no I/O. Every path that posts BY ITSELF (a schedule, a cron, a job) asks here first. A creator's
// own press on her own channel is her choice; the owner's channel is quiet whoever starts the run.

export const QUIET = Object.freeze({ zone: "Asia/Jerusalem", fridayFrom: 15, stepMs: 30 * 60_000, maxSteps: 120 });

/** The hours the scheduler posts in on an open day (Israel time, both ends included). */
export const DAYLIGHT = Object.freeze({ from: 9, to: 22 });

/** The weekday and the hour in Israel at `now` (daylight saving included: the zone decides, never an offset). */
export function israelClock(now = Date.now()) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: QUIET.zone, weekday: "short", hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date(now));
  return { weekday: parts.find((p) => p.type === "weekday")?.value || "", hour: Number(parts.find((p) => p.type === "hour")?.value) };
}

/** True on Saturday (all of it) and on Friday from 15:00, Israel time. An unreadable clock is quiet. */
export function quietNow(now = Date.now()) {
  const { weekday, hour } = israelClock(now);
  if (!weekday || !Number.isFinite(hour)) return true;
  return weekday === "Sat" || (weekday === "Fri" && hour >= QUIET.fridayFrom);
}

/**
 * The first moment from `from` on that is open: outside the quiet hours and, with `daylight`, inside the
 * posting hours. Friday 15:00 → Sunday 09:00 is 42 hours, so 60 hours of half-hour steps always find one.
 */
export function nextOpenSlot(from = Date.now(), { daylight = null } = {}) {
  let t = Number(from) || Date.now();
  for (let i = 0; i < QUIET.maxSteps; i++) {
    const { hour } = israelClock(t);
    const lit = !daylight || (hour >= daylight.from && hour <= daylight.to);
    if (lit && !quietNow(t)) return t;
    t += QUIET.stepMs;
  }
  return t;
}

/** The one line every quiet run writes to its log. */
export const QUIET_NOTE = "quiet_hours: Saturday and Friday from 15:00 (Israel) · nothing sent";
