// 🌦️ V2's morning context: weather and holidays as background, read politely, never guessed.
import test from "node:test";
import assert from "node:assert/strict";
import { CITIES, contextDay, hebcalOf, holidaysOf, keepContext, metUrl, weekOf } from "../radar-v2/lib/context.js";
import { GAP_COUNTRIES } from "../src/lib/growth/worldGap.js";
import { collectContext } from "../scripts/radar-v2/context.mjs";

test("one city for every country the world gap reads", () => {
  assert.deepEqual(Object.keys(CITIES).sort(), GAP_COUNTRIES.map((c) => c.id).sort());
  for (const [lat, lon] of Object.values(CITIES)) assert.ok(Math.abs(lat) <= 90 && Math.abs(lon) <= 180);
  assert.equal(metUrl(CITIES.il), "https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=32.09&lon=34.78");
});

test("a forecast becomes per-day mean temperature and precipitation; nothing is invented for a missing day", () => {
  const ts = (time, t, p6, p1) => ({ time, data: { instant: { details: { air_temperature: t } }, ...(p6 != null ? { next_6_hours: { details: { precipitation_amount: p6 } } } : {}), ...(p1 != null ? { next_1_hours: { details: { precipitation_amount: p1 } } } : {}) } });
  const w = weekOf({ properties: { timeseries: [ts("2026-11-30T00:00:00Z", 10, 1), ts("2026-11-30T06:00:00Z", 14, 0.5), ts("2026-11-30T07:00:00Z", 15, null, 0.2), ts("2026-12-01T00:00:00Z", 8, 0)] } });
  assert.deepEqual(w.days, [{ d: "2026-11-30", t: 13, p: 1.5 }, { d: "2026-12-01", t: 8, p: 0 }]);
  assert.equal(weekOf({}), null);
});

test("holidays: only the next 45 days, national only; Israel from Hebcal", () => {
  const h = holidaysOf([{ date: "2026-12-25", name: "Christmas Day", global: true }, { date: "2026-12-26", name: "St. Stephen's Day", global: false }, { date: "2027-03-01", name: "Far", global: true }], "2026-11-30");
  assert.deepEqual(h, [{ d: "2026-12-25", name: "Christmas Day" }]);
  const il = hebcalOf({ items: [{ category: "holiday", date: "2026-12-05", title: "Chanukah: 1 Candle" }, { category: "candles", date: "2026-12-04T16:00:00+02:00", title: "Candle lighting" }] }, "2026-11-30");
  assert.deepEqual(il, [{ d: "2026-12-05", name: "Chanukah: 1 Candle" }]);
});

test("the collector reads robots.txt first; a closed door reads nothing; a failed answer is unmeasured, never zero", async () => {
  const asked = [];
  const fetchImpl = async (url) => {
    asked.push(url);
    const u = new URL(url);
    if (u.pathname === "/robots.txt") return new Response(u.host === "date.nager.at" ? "User-agent: *\nDisallow: /" : "", { status: u.host === "www.hebcal.com" ? 404 : 200 });
    if (u.host === "api.met.no") return u.searchParams.get("lat") === "32.09" ? new Response(JSON.stringify({ properties: { timeseries: [{ time: "2026-11-30T00:00:00Z", data: { instant: { details: { air_temperature: 20 } }, next_6_hours: { details: { precipitation_amount: 0 } } } }] } }), { status: 200 }) : new Response("", { status: 500 });
    if (u.host === "www.hebcal.com") return new Response(JSON.stringify({ items: [] }), { status: 200 });
    return new Response("", { status: 404 });
  };
  const { day, doors } = await collectContext("2026-11-30", { fetchImpl });
  assert.deepEqual(doors, { met: true, nager: false, hebcal: true });
  assert.ok(!asked.some((u) => u.includes("date.nager.at/api")), "a closed door is never asked");
  assert.equal(day.weather.il.t, 20);
  assert.equal(day.counts.weather, 1, "the 51 failed answers are left out, never counted as weather");
  assert.deepEqual(day.holidays.il, []);
  assert.equal(day.counts.holidays, 1);
  const kept = keepContext(keepContext({}, contextDay("2026-11-29", {}, {})), day);
  assert.deepEqual(kept.days.map((x) => x.d), ["2026-11-29", "2026-11-30"]);
});
