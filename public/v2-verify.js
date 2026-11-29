// 🔐 Radar V2's ledger, checked in the visitor's own browser (Web Crypto only; nothing is sent anywhere
// but V2's own public endpoints). The texts below are the ledger's own formats (radar-v2/lib/ledger.js);
// tests/v2Page.test.mjs keeps them equal to it byte for byte.
// Format 2 (from the first seal, 30.11.2026): the registry's order (a test keeps this copy equal to it).
export const BOOKS = Object.freeze(["g3", "g7", "g14", "g30", "a7", "a14", "a30", "t3", "t7", "t14", "w", "v1", "k", "i", "m", "r"]);
export const GENESIS = "0".repeat(64);
export const START = "2026-11-30";
const HEX = /^[0-9a-f]{64}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export const rootText = (d, shas = {}) => [`v2root|${d}|v2`, ...BOOKS.map((b) => `${b}=${HEX.test(String(shas[b] || "")) ? shas[b] : "-"}`)].join("\n");
export const chainText = (d, root, prev) => `likelink2-radar-v2|chain|${d}|${root}|${prev}`;
export const signMessage = (d, chain) => `likelink2-radar-v2|chain|v1|${d}|${chain}`;

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const fromB64 = (s) => Uint8Array.from(atob(String(s)), (c) => c.charCodeAt(0));
export const sha256hex = async (t) => hex(await crypto.subtle.digest("SHA-256", enc.encode(t)));

/** The key line sealed in the genesis book `k`. */
export function keyFromText(t) {
  const m = /(?:^|\n)k\|(Ed25519)\|([0-9a-f]{16})\|([A-Za-z0-9+/=]{44})\|since=(\d{4}-\d{2}-\d{2})/.exec(String(t || ""));
  return m ? { alg: m[1], kid: m[2], pub: m[3], since: m[4] } : null;
}

/**
 * One sealed day, recomputed here: its root from its books' hashes, its chain link from the root and
 * the day before, and its signature with the key the chain itself sealed on the first day.
 * sig: OK · BAD · OTHER_KEY · NO_SIG · NO_KEY · UNSUPPORTED (a browser without Ed25519).
 */
export async function checkDay(view, key) {
  if (!view || !DAY.test(String(view.d)) || !HEX.test(String(view.root)) || !HEX.test(String(view.chain))) return { ok: false, root: false, chain: false, sig: "NO_SIG" };
  const shas = Object.fromEntries(Object.entries(view.books || {}).map(([b, x]) => [b, x?.sha256]));
  const root = (await sha256hex(rootText(view.d, shas))) === view.root;
  const chain = (await sha256hex(chainText(view.d, view.root, view.prev))) === view.chain;
  let sig = "NO_SIG";
  if (view.signature?.b64) {
    if (!key) sig = "NO_KEY";
    else if (view.signature.kid !== key.kid) sig = "OTHER_KEY";
    else if (hex(await crypto.subtle.digest("SHA-256", fromB64(key.pub))).slice(0, 16) !== key.kid) sig = "NO_KEY";
    else {
      try {
        const pub = await crypto.subtle.importKey("raw", fromB64(key.pub), { name: "Ed25519" }, false, ["verify"]);
        sig = (await crypto.subtle.verify({ name: "Ed25519" }, pub, fromB64(view.signature.b64), enc.encode(signMessage(view.d, view.chain)))) ? "OK" : "BAD";
      } catch { sig = "UNSUPPORTED"; }
    }
  }
  return { ok: root && chain && sig !== "BAD" && sig !== "OTHER_KEY", root, chain, sig };
}

/** Everything the page shows, from V2's public endpoints only. */
export async function loadLedger({ fetchImpl = fetch, base = "" } = {}) {
  const get = async (p) => {
    const r = await fetchImpl(`${base}${p}`, { headers: { accept: "application/json" } });
    const type = r.headers?.get?.("content-type") || "";
    if (!/json/.test(type)) return { status: 0, body: null };
    return { status: r.status, body: await r.json() };
  };
  let pulse;
  try { pulse = await get("/api/v2/pulse"); } catch { return { state: "UNAVAILABLE" }; }
  if (pulse.status !== 200 || !pulse.body) return { state: pulse.status === 503 ? "PAUSED" : "UNAVAILABLE" };
  const p = pulse.body;
  if (!p.sealedDays || !p.latest) return { state: "BEFORE_START", pulse: p };
  const [latest, genesis] = await Promise.all([get(`/api/v2/verify/${p.latest.d}`), get(`/api/v2/verify/${p.first}?book=k`)]);
  if (latest.status !== 200 || !latest.body?.found) return { state: "UNAVAILABLE", pulse: p };
  const key = genesis.status === 200 ? keyFromText(genesis.body?.text) : null;
  const check = await checkDay(latest.body, key);
  return { state: "SEALED", pulse: p, latest: latest.body, key, check };
}

/** The verifiable days ahead: each horizon's first grading day and the day its sheet's text is revealed (due + 3). */
export function milestones(start = START, today = new Date().toISOString().slice(0, 10)) {
  const add = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  const days = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
  return [3, 7, 14, 30].map((h) => ({ h, due: add(start, h), reveal: add(start, h + 3), inDays: Math.max(0, days(today, add(start, h))) }));
}

// ---- the offline proof bundle, checked here too (the same steps as scripts/radar-v2/verify-bundle.mjs) ----
export const BUNDLE_SPEC = "likelink-proof-bundle/1";
const OTS_MAGIC = "004f70656e54696d657374616d7073000050726f6f6600bf89e2e884e89294";
const leafText = (d, book, salt, line) => `v2leaf|${d}|${book}|${salt}|${line}`;
const nodeText = (l, r) => `v2node|${l}|${r}`;
const shasOf = (books = {}) => Object.fromEntries(Object.entries(books || {}).map(([b, x]) => [b, x?.sha]));
function otsDigest(b64) {
  try { const h = hex(fromB64(b64)); const at = OTS_MAGIC.length; return h.startsWith(OTS_MAGIC) && h.slice(at, at + 4) === "0108" ? h.slice(at + 4, at + 68) : null; } catch { return null; }
}
async function edOk(pubB64, msg, sigB64) {
  try { const k = await crypto.subtle.importKey("raw", fromB64(pubB64), { name: "Ed25519" }, false, ["verify"]); return (await crypto.subtle.verify({ name: "Ed25519" }, k, fromB64(sigB64), enc.encode(msg))) ? "OK" : "BAD"; } catch { return "UNSUPPORTED"; }
}

/** One proof bundle, every step recomputed in this browser: { ok, steps: [{ step, ok }] } (sig UNSUPPORTED is named). */
export async function checkBundle(b = {}) {
  const steps = [];
  const step = (name, ok) => { steps.push({ step: name, ok: Boolean(ok) }); return Boolean(ok); };
  if (!step("spec", b?.spec === BUNDLE_SPEC && DAY.test(String(b?.day || "")) && b.entry && b.entry.d === b.day)) return { ok: false, steps };
  const e = b.entry; const chain = Array.isArray(b.chain) ? b.chain : []; const k = b.key || {}; const g = chain[0];
  const kLine = keyFromText(k.k_text);
  step("key_book", g && k.d === g.d && kLine && kLine.pub === k.pub && (await sha256hex(String(k.k_text))) === k.genesis_books?.k?.sha);
  step("key_day_root", g && (await sha256hex(rootText(g.d, shasOf(k.genesis_books)))) === g.root);
  let prev = GENESIS; let links = chain.length > 0;
  for (const x of chain) { if (x.prev !== prev || (await sha256hex(chainText(x.d, x.root, x.prev))) !== x.chain) { links = false; break; } prev = x.chain; }
  step("chain", links && chain.at(-1)?.d === b.day);
  step("day_root", (await sha256hex(rootText(e.d, shasOf(e.books)))) === e.root && chain.at(-1)?.root === e.root);
  step("day_chain", (await sha256hex(chainText(e.d, e.root, e.prev))) === e.chain && chain.at(-1)?.chain === e.chain);
  const sig = e.sig?.alg === "Ed25519" && e.sig.kid === k.kid ? await edOk(k.pub, signMessage(e.d, e.chain), e.sig.b64) : "BAD";
  steps.push({ step: "signature", ok: sig === "OK", ...(sig === "UNSUPPORTED" ? { unsupported: true } : {}) });
  const mRoot = /(?:^|\n)m\|all\|(\d+)\|([0-9a-f]{64})(?:\n|$)/.exec(String(b.m_text || ""));
  step("merkle_book", mRoot && (await sha256hex(String(b.m_text))) === e.books?.m?.sha);
  if (b.kind === "claim") {
    const c = b.claim || {};
    const leaf = await sha256hex(leafText(e.d, c.book, c.salt, c.line));
    let h = leaf; let pathOk = Array.isArray(c.path);
    for (const s of c.path || []) { const m = /^([LR]):([0-9a-f]{64})$/.exec(String(s)); if (!m) { pathOk = false; break; } h = await sha256hex(m[1] === "L" ? nodeText(m[2], h) : nodeText(h, m[2])); }
    const range = new RegExp(`(?:^|\\n)m\\|${String(c.book).replace(/[^a-z0-9]/g, "")}\\|(\\d+)\\|(\\d+)(?:\\n|$)`).exec(String(b.m_text || ""));
    step("claim_leaf", /^[0-9a-f]{32}$/.test(String(c.salt || "")) && leaf === c.leaf);
    step("claim_in_book", range && Number(c.i) >= Number(range[1]) && Number(c.i) < Number(range[1]) + Number(range[2]) && String(c.line || "").startsWith(`${String(c.book)[0]}|`));
    step("claim_path", pathOk && mRoot && h === mRoot[2]);
  }
  const ots = Array.isArray(e.ots) ? e.ots : [];
  step("timestamps", ots.length > 0 && ots.every((o) => otsDigest(o.b64) === e.chain));
  return { ok: steps.every((s) => s.ok), steps };
}

// ---- the page (only in a browser) ----
// Dates and numbers inside Hebrew text are isolated left to right (U+2066…U+2069), so a phone never flips them.
const ltr = (x) => `\u2066${x}\u2069`;
const EN = () => typeof document !== "undefined" && document.documentElement.lang === "en";
const he = (d) => (DAY.test(String(d)) ? (EN() ? d : ltr(`${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.${d.slice(0, 4)}`)) : "");
const short = (h) => (HEX.test(String(h)) ? `${h.slice(0, 12)}…${h.slice(-6)}` : "");
const SIG_EN = { OK: "The digital signature is valid", BAD: "The signature differs from the key sealed on the first day", OTHER_KEY: "Signed with a key other than the one sealed on the first day", NO_SIG: "This day was sealed without a signature", NO_KEY: "The signing key is still loading", UNSUPPORTED: "The Ed25519 signature checks in a current Chrome, Safari or Firefox" };
const STEP = {
  he: { spec: "מבנה החבילה", key_book: "ספר המפתח של היום הראשון", key_day_root: "השורש של היום הראשון", chain: "השרשרת מהיום הראשון", day_root: "השורש של היום", day_chain: "החוליה של היום", signature: "החתימה הדיגיטלית", merkle_book: "ספר המרקל", claim_leaf: "העלה המומלח של התחזית", claim_in_book: "הספר של התחזית", claim_path: "מסלול המרקל", timestamps: "חותמות הזמן" },
  en: { spec: "the bundle's format", key_book: "the genesis key book", key_day_root: "the genesis day's root", chain: "the chain from the genesis", day_root: "the day's root", day_chain: "the day's chain link", signature: "the Ed25519 signature", merkle_book: "the Merkle book", claim_leaf: "the claim's salted leaf", claim_in_book: "the claim's book", claim_path: "the Merkle path", timestamps: "the OpenTimestamps digests" },
};
const SIG_HE = { OK: "החתימה הדיגיטלית תקינה", BAD: "החתימה הדיגיטלית שונה מהמפתח שנחתם ביום הראשון", OTHER_KEY: "חתום במפתח אחר מזה שנחתם ביום הראשון", NO_SIG: "היום הזה נחתם בלי חתימה דיגיטלית", NO_KEY: "מפתח החתימה עוד בטעינה", UNSUPPORTED: "את החתימה (Ed25519) בודקים בכרום, ספארי או פיירפוקס עדכניים" };

function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) n.setAttribute(k, v);
  for (const k of kids.flat()) n.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return n;
}

function renderMilestones(box) {
  const list = box.querySelector("[data-milestones]");
  if (!list) return;
  list.replaceChildren(...milestones().map((m) => (EN()
    ? el("li", {}, el("strong", {}, `${m.h}-day forecasts`), ` · first grade on ${m.due}${m.inDays ? ` (in ${m.inDays} days)` : ""}`)
    : el("li", {}, el("strong", {}, `תחזיות ל־${ltr(m.h)} ימים`), ` · הציון הראשון ב־${he(m.due)}${m.inDays ? ` (בעוד ${ltr(m.inDays)} ימים)` : ""}`))));
}

/**
 * The release and system panel: the running version (the registry's, from /api/v2/release), the version the newest
 * day sealed in its release book, the chain recomputed by the server, records that do not recompute, and the hourly
 * watch. Every value is read from an answer; nothing is typed in, and an unread value says so.
 */
export async function renderRelease(root = document, { fetchImpl = fetch } = {}) {
  const box = root.querySelector("[data-release]");
  if (!box) return;
  const en = EN();
  const get = async (p) => { try { const r = await fetchImpl(p, { headers: { accept: "application/json" } }); return r.status === 200 && /json/.test(r.headers?.get?.("content-type") || "") ? r.json() : null; } catch { return null; } };
  const [rel, pulse] = await Promise.all([get("/api/v2/release"), get("/api/v2/pulse")]);
  if (!rel?.release) { box.querySelector("[data-release-msg]").textContent = en ? "The release record loads from likelink2.vercel.app/v2. Refresh in a moment." : "פרטי הגרסה נטענים מהכתובת likelink2.vercel.app/v2. אפשר לרענן בעוד רגע."; return; }
  const r = rel.release;
  const sealed = pulse?.latest?.release;
  const watchFresh = pulse?.watch?.at && Date.now() - Date.parse(pulse.watch.at) < 2 * 3_600_000;
  const rows = en ? [
    ["Radar Engine", `v${r.engine}`], ["Creative", `v${r.creative}`], ["Security", `v${r.security}`], ["Ledger format", String(r.format)], ["Released", r.date],
    ["Sealed in the book", sealed ? `engine v${sealed.engine} · registry ${sealed.registry.slice(0, 12)}…` : "from the first sealed day"],
    ["Chain", pulse?.chainOk === true ? `intact · ${pulse.unbrokenDays} day(s) from the genesis` : pulse?.sealedDays ? "does not recompute" : "the first seal is on 2026-11-30"],
    ["Records that do not recompute", pulse ? String(Number(pulse.tampered) || 0) : "not read"],
    ["Hourly security watch", pulse?.watch ? (pulse.watch.ok && watchFresh ? "passed within the last 2 hours" : "see the security log") : "not read"],
  ] : [
    ["מנוע הרדאר", ltr(`v${r.engine}`)], ["קריאייטיב", ltr(`v${r.creative}`)], ["אבטחה", ltr(`v${r.security}`)], ["פורמט הספר", ltr(r.format)], ["שוחרר", he(r.date)],
    ["חתום בספר", sealed ? ltr(`engine v${sealed.engine} · registry ${sealed.registry.slice(0, 12)}…`) : "מהיום החתום הראשון"],
    ["השרשרת", pulse?.chainOk === true ? `שלמה · ${ltr(pulse.unbrokenDays)} ימים מהיום הראשון` : pulse?.sealedDays ? "שונה מהחישוב" : `הנעילה הראשונה ב־${he(START)}`],
    ["רשומות שלא מתחשבות מחדש", pulse ? ltr(Number(pulse.tampered) || 0) : "נקרא בהמשך"],
    ["בדיקת האבטחה השעתית", pulse?.watch ? (pulse.watch.ok && watchFresh ? "עברה בשעתיים האחרונות" : "ביומן האבטחה") : "נקרא בהמשך"],
  ];
  box.querySelector("[data-release-msg]").textContent = en ? `Radar Engine v${r.engine}` : `מנוע הרדאר ${ltr(`v${r.engine}`)}`;
  box.querySelector("[data-release-dl]").replaceChildren(...rows.flatMap(([k, v]) => [el("dt", {}, k), el("dd", {}, v)]));
  const notes = box.querySelector("[data-release-notes]");
  if (notes) notes.replaceChildren(...(rel.changelog?.[0]?.[en ? "en" : "he"] || []).map((t) => el("li", {}, t)));
}

/** The offline proof bundle box: the newest day's bundle to download, and a bundle file checked here, step by step. */
export function mountBundleBox(root = document, { latest = null } = {}) {
  const box = root.querySelector("[data-bundle]");
  if (!box) return;
  const en = EN();
  const link = box.querySelector("[data-bundle-link]");
  if (link && latest?.d) { link.href = `/api/v2/bundle/${latest.d}`; link.hidden = false; link.setAttribute("download", `likelink-v2-proof-${latest.d}.json`); }
  const input = box.querySelector("[data-bundle-file]");
  const out = box.querySelector("[data-bundle-out]");
  if (!input || !out) return;
  input.addEventListener("change", async () => {
    const f = input.files?.[0];
    if (!f) return;
    let b = null;
    try { b = JSON.parse(await f.text()); } catch { out.replaceChildren(el("li", {}, en ? "This file is not a proof bundle." : "הקובץ הזה אינו חבילת אימות.")); return; }
    const r = await checkBundle(b);
    const names = STEP[en ? "en" : "he"];
    out.replaceChildren(...r.steps.map((x) => el("li", { "data-ok": String(x.ok) }, `${x.ok ? "✓" : x.unsupported ? "–" : "✗"} ${names[x.step] || x.step}${x.unsupported ? (en ? " (Ed25519 checks in a current browser)" : " (את Ed25519 בודקים בדפדפן עדכני)") : ""}`)),
      el("li", { class: "sum" }, r.ok ? (en ? `Every check passed for ${b.day}.` : `כל הבדיקות עברו ליום ${he(b.day)}.`) : (en ? "This bundle does not verify." : "החבילה הזו נכשלה בבדיקה.")));
  });
}

function renderCert(dlg, r) {
  const body = dlg.querySelector("[data-cert-body]");
  const rows = [
    ["היום", he(r.latest.d)],
    ["שורש היום (SHA-256)", r.latest.root],
    ["החוליה הקודמת", r.latest.prev],
    ["החוליה של היום", r.latest.chain],
    ["השורש חושב מחדש בדפדפן", r.check.root ? "תואם" : "שונה מהחתום"],
    ["החוליה חושבה מחדש בדפדפן", r.check.chain ? "תואמת" : "שונה מהחתומה"],
    ["חתימה דיגיטלית (Ed25519)", `${SIG_HE[r.check.sig] || r.check.sig}${r.key ? ` · מפתח ${r.key.kid}, נחתם בספר ב־${he(r.key.since)}` : ""}`],
    ["חותמות זמן בביטקוין (OpenTimestamps)", r.latest.timestamps?.length ? `${r.latest.timestamps.length} הוכחות .ots` : "עוד בדרך"],
  ];
  body.replaceChildren(el("dl", { class: "cert-dl" }, rows.flatMap(([k, v]) => [el("dt", {}, k), el("dd", { dir: /^[0-9a-f]{64}$/.test(v) ? "ltr" : null, class: /^[0-9a-f]{64}$/.test(v) ? "mono" : null }, v)])));
}

/** The feed: the posts V2 published from its own record (newest first), shown as written. */
export async function renderFeed(root = document, { fetchImpl = fetch } = {}) {
  const list = root.querySelector("[data-feed]");
  const note = root.querySelector("[data-feed-note]");
  if (!list || !note) return;
  let posts = [];
  try {
    const r = await fetchImpl("/api/v2/feed", { headers: { accept: "application/json" } });
    posts = r.status === 200 && /json/.test(r.headers?.get?.("content-type") || "") ? ((await r.json())?.posts || []) : null;
  } catch { posts = null; }
  const en = EN();
  if (posts === null) { note.textContent = en ? "The updates load from likelink2.vercel.app. Refresh in a moment." : "העדכונים נטענים מהכתובת likelink2.vercel.app/v2. אפשר לרענן בעוד רגע."; return; }
  if (!posts.length) { note.textContent = en ? `Still quiet: the first update is published after the first lock, on ${START}.` : `עוד שקט: העדכון הראשון מתפרסם אחרי הנעילה הראשונה, ב־${he(START)}.`; return; }
  note.textContent = en ? "Every update is written from the ledger itself: a sealed day, or forecasts that were graded (shown in Hebrew, as published)." : "כל עדכון נכתב מתוך הספר עצמו: יום שננעל, או תחזיות שקיבלו ציון.";
  list.replaceChildren(...posts.slice(0, 12).map((p) => el("li", {}, el("time", { datetime: String(p.at || "") }, ltr(String(p.at || "").slice(0, 10))), String(p.text || ""))));
}

export async function mount(root = document) {
  const box = root.querySelector("[data-v2-status]");
  if (!box) return;
  renderMilestones(root);
  renderFeed(root);
  renderRelease(root);
  const r = await loadLedger().catch(() => ({ state: "UNAVAILABLE" }));
  mountBundleBox(root, { latest: r.state === "SEALED" ? r.latest : null });
  if (EN()) return mountEn(root, box, r);
  const msg = box.querySelector("[data-msg]");
  const stats = box.querySelector("[data-stats]");
  const badge = box.querySelector("[data-badge]");
  box.dataset.state = r.state;
  if (r.state === "BEFORE_START") {
    msg.textContent = `הנעילה הראשונה: בוקר ${he(START)}, אחרי הקריאה היומית של הרדאר. מאז כל בוקר ננעל כאן יום חדש של תחזיות.`;
    return;
  }
  if (r.state === "PAUSED") { msg.textContent = "ספר החתימות בבדיקה שגרתית של מערכת האבטחה. אפשר לרענן בעוד כמה דקות."; return; }
  if (r.state !== "SEALED") { msg.textContent = "ספר החתימות נטען מהכתובת likelink2.vercel.app/v2. אפשר לרענן בעוד רגע."; return; }
  const p = r.pulse;
  msg.textContent = `ננעלו ${p.sealedDays === 1 ? "יום אחד" : `${ltr(p.sealedDays)} ימים`} של תחזיות, מ־${he(p.first)} עד ${he(p.latest.d)}.`;
  stats.replaceChildren(
    el("li", {}, el("strong", {}, ltr(p.latest.claims)), " תחזיות ננעלו ביום האחרון, לצד דירוג פשוט ובחירה אקראית"),
    el("li", {}, el("strong", {}, p.chainOk ? "שלם" : "נשבר"), " הספר, מהיום הראשון ועד היום"),
    el("li", {}, el("strong", {}, ltr(p.latest.bitcoin)), " חותמות זמן בביטקוין ליום האחרון"),
  );
  if (r.check.ok && p.chainOk) {
    badge.hidden = false;
    const dlg = root.querySelector("[data-cert]");
    renderCert(dlg, r);
    badge.addEventListener("click", () => dlg.showModal());
    dlg.querySelector("[data-close]").addEventListener("click", () => dlg.close());
  } else {
    msg.textContent += " הבדיקה בדפדפן מצאה אי־התאמה, והיא מוצגת כאן כמו שהיא.";
  }
}

/** The English page's status card (the same record, the same checks). */
function mountEn(root, box, r) {
  const msg = box.querySelector("[data-msg]");
  const stats = box.querySelector("[data-stats]");
  const badge = box.querySelector("[data-badge]");
  box.dataset.state = r.state;
  if (r.state === "BEFORE_START") { msg.textContent = `The first lock: the morning of ${START}, after the radar's daily reading. From then on, every morning a new day of forecasts is sealed here.`; return; }
  if (r.state === "PAUSED") { msg.textContent = "The sealed ledger is in a routine security check. Refresh in a few minutes."; return; }
  if (r.state !== "SEALED") { msg.textContent = "The sealed ledger loads from likelink2.vercel.app/en. Refresh in a moment."; return; }
  const p = r.pulse;
  msg.textContent = `${p.sealedDays} day(s) of forecasts sealed, from ${p.first} to ${p.latest.d}.`;
  stats.replaceChildren(
    el("li", {}, el("strong", {}, String(p.latest.claims)), " forecasts locked on the latest day, beside a simple ranking and a random pick"),
    el("li", {}, el("strong", {}, p.chainOk ? "intact" : "broken"), " the chain, from the first day to today"),
    el("li", {}, el("strong", {}, String(p.latest.bitcoin)), " Bitcoin timestamp proof(s) for the latest day"),
  );
  if (r.check.ok && p.chainOk) {
    badge.hidden = false;
    const dlg = root.querySelector("[data-cert]");
    const body = dlg.querySelector("[data-cert-body]");
    const rows = [["Day", r.latest.d], ["Root (SHA-256)", r.latest.root], ["Previous link", r.latest.prev], ["Today's link", r.latest.chain], ["Root recomputed here", r.check.root ? "matches" : "differs"], ["Link recomputed here", r.check.chain ? "matches" : "differs"], ["Ed25519 signature", `${SIG_EN[r.check.sig] || r.check.sig}${r.key ? ` · key ${r.key.kid}, sealed ${r.key.since}` : ""}`], ["Bitcoin timestamps", r.latest.timestamps?.length ? `${r.latest.timestamps.length} .ots proof(s)` : "on their way"]];
    body.replaceChildren(el("dl", { class: "cert-dl" }, rows.flatMap(([k, v]) => [el("dt", {}, k), el("dd", { class: /^[0-9a-f]{64}$/.test(v) ? "mono" : null }, v)])));
    badge.addEventListener("click", () => dlg.showModal());
    dlg.querySelector("[data-close]").addEventListener("click", () => dlg.close());
  } else msg.textContent += " The in-browser check found a mismatch, shown here as it is.";
}

if (typeof document !== "undefined" && document.querySelector("[data-v2-status]")) mount();
