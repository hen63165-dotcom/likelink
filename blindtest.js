// The blind-test vote page (/blindtest, /en/blindtest). Plain script, served from the site
// (the page's security policy allows scripts from the site only). Anonymous: one random number
// made by this browser, kept here, so each browser counts once (blindtest/core.js on the server).
(() => {
  "use strict";
  const LANG = document.documentElement.lang === "en" ? "en" : "he";
  const SITE = "https://likelink2.vercel.app";
  const PAGE = LANG === "en" ? "/en/blindtest" : "/blindtest";
  const API = "/api/store?mode=blindtest";
  const KEY = "ll.blindtest.v1";
  const CHOICES = ["radar", "ranking", "tie"];
  const T = {
    he: {
      choice: { radar: "הרדאר מנצח", ranking: "הדירוג הפשוט מנצח", tie: "תיקו" },
      mine: (c) => `הבחירה שלך: ${c}`,
      total: (n) => (n === 1 ? "הצבעה אחת עד עכשיו" : `${n.toLocaleString("he-IL")} הצבעות עד עכשיו`),
      closed: "ההצבעה הסתיימה ב־28.12. הדוח הגולמי מתפרסם ב־29.12 בערוץ הטלגרם.",
      busy: "השרת עמוס לרגע. נסו שוב בעוד כמה שניות.",
      offline: "החיבור נקטע. נסו שוב.",
      saved: "נשמר. תודה.",
      nicheRefused: "כתבו רק שם של מוצר או נישה, במילים.",
      voteFirst: "קודם בוחרים תשובה למעלה.",
      copied: "הקישור הועתק.",
      share: "מבחן עיוור של 30 בקרים: אלגוריתם מול דירוג פשוט. מי יבחר טוב יותר מוצרים שההזמנות שלהם יעלו? החוקים נעולים מראש בביטקוין, והתוצאה הגולמית ב־29.12. מה הניחוש שלך?",
    },
    en: {
      choice: { radar: "The radar wins", ranking: "The simple ranking wins", tie: "A tie" },
      mine: (c) => `Your call: ${c}`,
      total: (n) => (n === 1 ? "1 vote so far" : `${n.toLocaleString("en-US")} votes so far`),
      closed: "The vote closed on 28 December. The raw report goes out on 29 December on the Telegram channel.",
      busy: "The server is busy for a moment. Please try again in a few seconds.",
      offline: "The connection dropped. Please try again.",
      saved: "Saved. Thank you.",
      nicheRefused: "Just a product or niche name, in words.",
      voteFirst: "Pick an answer above first.",
      copied: "Link copied.",
      share: "A 30-morning blind test: an algorithm against a simple ranking. Which one picks the products whose orders grow? The rules are locked in advance in Bitcoin and the raw result comes out on 29 December. What's your call?",
    },
  }[LANG];

  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const t0 = Date.now();

  // ── This browser's own state (a random id, the choice) ──
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch { return {}; } };
  const save = (s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private window: this visit only */ } };
  let state = load();
  let fresh = false;
  if (!/^[0-9a-f]{32}$/.test(String(state.token || ""))) {
    const b = new Uint8Array(16);
    crypto.getRandomValues(b);
    state = { token: [...b].map((x) => x.toString(16).padStart(2, "0")).join("") };
    fresh = true;
    save(state);
  }

  const src = (() => {
    try {
      const u = new URLSearchParams(location.search).get("utm_source");
      if (u) return u.slice(0, 40);
      const r = document.referrer ? new URL(document.referrer).hostname : "";
      return r && r !== location.hostname ? r : "direct";
    } catch { return "direct"; }
  })();

  async function call(op, body) {
    const opts = body
      ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), keepalive: op === "event", credentials: "same-origin" }
      : { method: "GET", credentials: "same-origin" };
    const res = await fetch(`${API}&op=${op}`, opts);
    let data = {};
    try { data = await res.json(); } catch { data = {}; }
    return { status: res.status, data };
  }
  const event = (kind, extra = {}) => { call("event", { kind, lang: LANG, src, ...extra }).catch(() => {}); };

  // ── The vote ──
  const buttons = $$("[data-choice]");
  const note = $("[data-note]");
  const results = $("[data-results]");
  const after = $("[data-after]");
  const report = $("[data-report]");

  function lock(choice) {
    for (const b of buttons) {
      b.disabled = true;
      b.setAttribute("aria-pressed", String(b.dataset.choice === choice));
    }
  }
  function unlock() { for (const b of buttons) { b.disabled = false; b.removeAttribute("aria-pressed"); } }
  function say(text, warn = false) { note.textContent = text; note.classList.toggle("warn", warn); }

  function showTally(t, choice) {
    if (!t || !t.pct) return;
    results.hidden = false;
    $("[data-mine]").textContent = choice ? T.mine(T.choice[choice]) : "";
    for (const c of CHOICES) {
      const row = $(`[data-row="${c}"]`);
      row.classList.toggle("is-mine", c === choice);
      $("[data-pct]", row).textContent = `${t.pct[c]}%`;
      const fill = $(".fill", row);
      requestAnimationFrame(() => { fill.style.width = `${t.pct[c]}%`; });
    }
    $("[data-total]").textContent = T.total(t.total);
  }
  function showNext() {
    after.hidden = false;
    report.hidden = false;
    if (typeof state.early === "boolean") $("#early").checked = state.early;
    if (state.niche) $("#niche").value = state.niche;
  }

  async function vote(choice) {
    lock(choice);
    say("");
    try {
      const hp = $(".hp")?.value || "";
      const { status, data } = await call("vote", { token: state.token, choice, ms: Date.now() - t0, lang: LANG, src, hp });
      if (data.ok) {
        state.choice = data.choice;
        save(state);
        lock(data.choice);
        showTally(data, data.choice);
        showNext();
        return;
      }
      if (data.error === "closed") { lock(null); say(T.closed); return refreshTally(); }
      unlock();
      say(status === 429 || data.error === "busy" ? T.busy : T.offline, true);
    } catch {
      unlock();
      say(T.offline, true);
    }
  }
  for (const b of buttons) b.addEventListener("click", () => vote(b.dataset.choice));

  async function refreshTally() {
    try {
      const { data } = await call("tally");
      if (!data.ok) return;
      if (state.choice) { lock(state.choice); showTally(data, state.choice); showNext(); }
      else if (data.open === false) { lock(null); say(T.closed); showTally(data, null); report.hidden = false; }
    } catch { /* the buttons still work */ }
  }

  // ── After the vote: the next-round line and the early-access tick ──
  $("[data-after-form]").addEventListener("submit", async (e) => {
    e.preventDefault();
    const out = $("[data-saved]");
    out.classList.remove("warn");
    out.textContent = "";
    const niche = $("#niche").value.trim();
    const early = $("#early").checked;
    try {
      const { data } = await call("after", { token: state.token, niche, early, lang: LANG });
      if (data.ok) {
        state.niche = niche; state.early = early; save(state);
        out.textContent = T.saved;
        return;
      }
      out.classList.add("warn");
      out.textContent = data.error === "niche_refused" ? T.nicheRefused : data.error === "vote_first" ? T.voteFirst : T.busy;
    } catch {
      out.classList.add("warn");
      out.textContent = T.offline;
    }
  });

  // ── Sharing (each network gets its own counted link) ──
  const linkFor = (net) => `${SITE}${PAGE}?utm_source=${net}&utm_medium=share&utm_campaign=blindtest`;
  const native = $('[data-share="native"]');
  if (native && navigator.share) native.hidden = false;
  for (const b of $$("[data-share]")) {
    b.addEventListener("click", async () => {
      const net = b.dataset.share;
      const url = linkFor(net);
      const text = T.share;
      event("share", { net });
      if (net === "whatsapp") window.open(`https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`, "_blank", "noopener");
      else if (net === "telegram") window.open(`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`, "_blank", "noopener");
      else if (net === "linkedin") window.open(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`, "_blank", "noopener");
      else if (net === "native") { try { await navigator.share({ title: document.title, text, url }); } catch { /* closed */ } }
      else {
        try { await navigator.clipboard.writeText(`${text}\n${url}`); $("[data-copied]").textContent = T.copied; }
        catch { window.prompt("", url); }
      }
    });
  }
  for (const a of $$("[data-ev]")) a.addEventListener("click", () => event(a.dataset.ev));

  // ── One counted visit per browser session ──
  try {
    if (!sessionStorage.getItem("ll.blindtest.view")) { sessionStorage.setItem("ll.blindtest.view", "1"); event("view", { first: fresh }); }
  } catch { event("view", { first: fresh }); }

  if (state.choice) { lock(state.choice); }
  refreshTally();
})();
