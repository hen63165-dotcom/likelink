// 🧭 Radar V2's versioned core registry (the owner, 29.11: "Single Source of Truth … Versioned Core Registry").
// One file says what V2 is today: the release versions (engine, creative, security), the sealed book's format and
// its books in root order, the horizons of every kind of claim, and every file each part of V2 lives in. Everything
// else reads it: the ledger's root order (ledger.js BOOKS), the run's horizons (config.js), the release book r sealed
// every morning, the function's public release answer and the verification manifest. A test keeps the browser
// verifiers' copies of the book order equal to it and every listed file existing, and fails on a V2 file it does
// not list (tests/v2Registry.test.mjs).
//
// Zero leakage: versions, dates, the format and the public changelog only. Never a weight, a threshold, a source
// or how a pick is made (the changelog says what can be checked, never how a forecast is chosen). Pure.

// The release. A new version is a new entry at the top of CHANGELOG and the numbers here; an entry is never edited.
export const RELEASE = Object.freeze({ engine: "2.4.1", creative: "1.4.0", security: "1.1.0", format: 2, date: "2026-12-01" });

// The sealed book, format 2 (sealed from the first day, 30.11.2026), in the root's fixed order:
//   g3 g7 g14 g30  growth claims per horizon (V2, the simple ranking, chance, the twin, the canary, side by side)
//   a7 a14 a30     arrival claims (the world searching the phrase in 3+ countries by the due day)
//   t3 t7 t14      trap warnings (products the simple ranking would pick that V2 refused: "will not reach its line")
//   w              the weights' commitment (versions and SHA-256 only)
//   v1             Radar V1's own root of the same morning
//   k              V2's public key, on the genesis day
//   i              the input gate's decision (LOCK / NO_LOCK)
//   m              the day's Merkle root over every claim above, each a salted leaf (one claim provable alone)
//   r              this release: the versions and the SHA-256 of this registry
export const BOOKS = Object.freeze(["g3", "g7", "g14", "g30", "a7", "a14", "a30", "t3", "t7", "t14", "w", "v1", "k", "i", "m", "r"]);
// The claim books (each one's lines are leaves of the day's Merkle tree) and the books revealed at once.
export const SHEET = /^[gat]\d+$/;
export const AT_ONCE = Object.freeze(["w", "v1", "k", "i", "m", "r"]);

export const HORIZONS = Object.freeze({
  growth: Object.freeze([3, 7, 14, 30]),
  arrival: Object.freeze([7, 14, 30]),
  trap: Object.freeze([3, 7, 14]),
});

// Where every part of V2 lives (the organism, one list). Paths from the repository root.
export const MODULES = Object.freeze({
  engine: Object.freeze([
    "radar-v2/lib/registry.js", "radar-v2/lib/config.js", "radar-v2/lib/entities.js", "radar-v2/lib/score.js", "radar-v2/lib/audit.js",
    "radar-v2/lib/predict.js", "radar-v2/lib/calibrate.js", "radar-v2/lib/backtest.js", "radar-v2/lib/leadlag.js", "radar-v2/lib/context.js",
    "radar-v2/lib/gate.js", "radar-v2/lib/ledger.js", "radar-v2/lib/merkle.js", "radar-v2/lib/bundle.js", "radar-v2/lib/signals.js",
    "scripts/radar-v2/run.mjs", "scripts/radar-v2/state.mjs", "scripts/radar-v2/context.mjs", "scripts/radar-v2/ingest.mjs", "scripts/radar-v2/v1-closure.mjs",
    "scripts/radar-v2/verify-bundle.mjs",
  ]),
  creative: Object.freeze(["radar-v2/lib/creative.js", "radar-v2/edge/creative.js", "scripts/radar-v2/creative.mjs", "scripts/radar-v2/shorts.mjs", "scripts/radar-v2/voice.mjs", "scripts/radar-v2/voice.json", "scripts/radar-v2/voice-listen.json"]),
  security: Object.freeze(["radar-v2/edge/public.js", "radar-v2/edge/session.js", "radar-v2/edge/webauthn.js", "radar-v2/edge/owner.js", "radar-v2/edge/fingerprint.js", "scripts/radar-v2/sentinel.mjs", "scripts/radar-v2/backup.mjs", "radar-v2/edge/backup.js"]),
  edge: Object.freeze([
    "radar-v2/edge/index.js", "radar-v2/edge/io.js", "radar-v2/edge/core.js", "radar-v2/edge/account.js", "radar-v2/edge/paypal.js", "radar-v2/edge/feed.js",
    "radar-v2/edge/geo.js", "radar-v2/edge/channels.js", "radar-v2/edge/evolve.js", "radar-v2/edge/watch.js", "radar-v2/edge/webpush.js", "radar-v2/edge/manifest.js",
    "radar-v2/edge/seats.js", "radar-v2/edge/gold.js", "radar-v2/edge/anchors.js",
  ]),
  pages: Object.freeze(["public/v2.html", "public/v2-verify.js", "public/v2-check.js", "src/lib/v2/trapCheck.js", "public/en.html", "public/v2-account.html", "public/v2-account.js", "public/v1-benchmark.html", "scripts/radar-v2/pages.mjs"]),
  sql: Object.freeze([
    "radar-v2/supabase/v2_tables.sql", "radar-v2/supabase/v2_accounts.sql", "radar-v2/supabase/v2_billing.sql", "radar-v2/supabase/v2_backups.sql", "radar-v2/supabase/v2_creative.sql",
    "radar-v2/supabase/v2_cron.sql", "radar-v2/supabase/v2_feed.sql", "radar-v2/supabase/v2_growth.sql", "radar-v2/supabase/v2_ledger_guard.sql", "radar-v2/supabase/v2_selfcheck_cron.sql",
    "radar-v2/supabase/v2_watchers.sql", "radar-v2/supabase/v2_books.sql", "radar-v2/supabase/v2_seats.sql", "radar-v2/supabase/v2_telegram.sql", "radar-v2/supabase/v2_gold.sql", "radar-v2/supabase/v2_voice.sql", "radar-v2/supabase/v2_anchors.sql",
  ]),
  workflows: Object.freeze([".github/workflows/radar-v2.yml", ".github/workflows/radar-v2-sentinel.yml", ".github/workflows/radar-v2-creative.yml", ".github/workflows/radar-v2-pages.yml", ".github/workflows/radar-v2-shorts.yml", ".github/workflows/radar-v2-distill.yml", ".github/workflows/radar-v2-voice.yml", ".github/workflows/radar-v2-narration.yml"]),
  skills: Object.freeze([".claude/skills/skill-crypto-verifier/SKILL.md", ".claude/skills/skill-fortress-guard/SKILL.md", ".claude/skills/skill-model-evolver/SKILL.md", ".claude/skills/skill-zero-hype-authority/SKILL.md", ".claude/skills/viral-creative-engine/SKILL.md", ".claude/skills/growth-distributor/SKILL.md"]),
});

// The public changelog (Hebrew for the site, English for /en). What a reader can check, never how a pick is made.
export const CHANGELOG = Object.freeze([
  Object.freeze({
    version: "2.4.1", date: "2026-12-01",
    he: Object.freeze([
      "כל הטקסטים של רדאר V2 כותבים „ננעל מראש”: הדף, דפי ההוכחה, העדכונים, הסרטונים, הקרוסלות וכרטיס ההוכחה. התזמון מול השוק נמדד במרוץ מול החיפוש של גוגל, ויופיע בטקסט רק כשהרקורד יראה אותו.",
      "שער האיכות של הקריאייטיב פוסל מעכשיו כל טענת „לפני השוק” או „לפני כולם”. התבניות הקודמות הוצאו משימוש ונשמרו כפי שנכתבו.",
    ]),
    en: Object.freeze([
      "Every Radar V2 text says \"locked in advance\": the page, the proof pages, the feed, the reels, the carousels and the proof card. The timing against the market is measured by the race against Google's search and will appear in a text once the record shows it.",
      "The creative gate now refuses any \"before the market\" or \"before everyone\" claim. The earlier templates are retired and kept as written.",
    ]),
  }),
  Object.freeze({
    version: "2.4.0", date: "2026-12-01",
    he: Object.freeze([
      "עיגון בביטקוין, נבדק: פעם בשעה הרדאר מבקש משרתי OpenTimestamps את המשך הנתיב של כל הוכחה, ושומר אותה רק כשה־Merkle root של הבלוק בבלוקצ׳יין זהה למה שההוכחה מגיעה אליו. ההוכחה המלאה נשמרת פעם אחת ונשארת כפי שנכתבה.",
      "לכל יום חתום: מספר הבלוק, הזמן שבו נכרה, וקובץ ‎.ots‎ מלא לבדיקה עצמאית (/api/v2/anchors).",
    ]),
    en: Object.freeze([
      "Bitcoin anchoring, checked: once an hour the radar asks the OpenTimestamps calendars for the rest of each proof's path and keeps it only when the block's own Merkle root equals the one the proof arrives at. The complete proof is written once and stays as written.",
      "For every sealed day: the block number, when it was mined, and a complete .ots file to check independently (/api/v2/anchors).",
    ]),
  }),
  Object.freeze({
    version: "2.3.1", date: "2026-12-01",
    he: Object.freeze([
      "רשימת הקבצים של רדאר V2 כוללת את תהליך הקריינות (הקול המשובט נפתח רק על השרת של GitHub). הספר, הכללים והחיתום נשארים כפי שהיו.",
      "עדכוני הספר כותבים „נחתמו מראש” במקום „לפני שהשוק זז”: הנעילה מוכחת, והתזמון מול השוק נמדד בציון.",
    ]),
    en: Object.freeze([
      "Radar V2's file list includes the narration workflow (the cloned voice is opened only on GitHub's runner). The book, the rules and the sealing stay as they were.",
      "The book's feed posts say \"sealed in advance\" instead of \"before the market moved\": the lock is proven; the timing against the market is measured by the grade.",
    ]),
  }),
  Object.freeze({
    version: "2.3.0", date: "2026-11-30",
    he: Object.freeze([
      "מעטפת זהב: לכל היותר תחזית אחת ביום, נחתמת מראש על השורה שלה. ביום שקט כל השורות נחתמות כרגיל, והיום נשאר בספר כיום שקט.",
      "לכל מעטפת זהב מחזיק אחד בלבד, ומרגע הנעילה המוצר מוסתר מכל שאר החשבונות עד יום הפתיחה.",
      "מעטפת הזהב מקבלת ציון בפומבי ביום הפתיחה, ולזהב רקורד משלו ליד הרקורד של רדאר V2.",
      "בדיקת מלכודת חיה בדף הבית ובדף האנגלי: מדידה של הרגע, כמה השוק כבר רווי סביב מוצר.",
      "אזהרת מלכודת חתומה פעמיים בשבוע, וכרטיס קבלה מוכן לאישור ברגע שתחזית מקבלת ציון.",
      "קריינות בקול משובט נכנסת לריל רק כשזיהוי דיבור עברי שומע בה בדיוק את הטקסט, ותאריכים ומספרים נקראים כמילים.",
    ]),
    en: Object.freeze([
      "The gold envelope: at most one forecast a day, sealed in advance on its own line. On a quiet day every line is sealed as usual and the day stays in the book as a quiet day.",
      "Every gold envelope has one holder only; from the moment it is held, the product is hidden from every other account until its opening day.",
      "The gold envelope is graded in public on its opening day, and gold keeps a record of its own beside Radar V2's.",
      "A live trap check on the home page and on /en: a measurement of this moment, how saturated a product's market already is.",
      "A sealed trap warning twice a week, and a receipt card ready for approval the moment a forecast is graded.",
      "A cloned narration enters a reel only when Hebrew speech recognition hears exactly its text, and dates and numbers are read as words.",
    ]),
  }),
  Object.freeze({
    version: "2.2.0", date: "2026-11-29",
    he: Object.freeze([
      "כל תחזית ננעלת כעלה עם מלח ייחודי בעץ מרקל יומי, וכל יום נקשר ליום שלפניו.",
      "אפשר להוכיח תחזית אחת בלי לפתוח אף תחזית אחרת מאותו יום.",
      "חבילת אימות אופליין: קובץ אחד ופקודה אחת, בלי שרתי LikeLink.",
      "ציון ראשון כבר אחרי 3 ימים, ואחריו 7, 14 ו־30.",
      "אזהרות מלכודת ננעלות מראש ונבדקות באותו כלל, גם כשהן טועות.",
      "גרסת המנוע, הקריאייטיב והאבטחה ננעלת בכל בוקר בספר עצמו.",
    ]),
    en: Object.freeze([
      "Every forecast is locked as a salted leaf in a daily Merkle tree, and every day is chained to the day before.",
      "One forecast can be proven without opening any other forecast of the same day.",
      "Offline proof bundle: one file and one command, no LikeLink server needed.",
      "A first grade after 3 days, then 7, 14 and 30.",
      "Trap warnings are locked in advance and graded by the same rule, misses included.",
      "The engine, creative and security versions are sealed into the book every morning.",
    ]),
  }),
  Object.freeze({
    version: "2.1.0", date: "2026-11-29",
    he: Object.freeze(["חדר הפיקוד, חשבונות עם מפתח גישה ומסלולים בשקלים.", "גיבוי שעתי מוצפן וחתום.", "מפסק קלט: יום עם קלט חלקי ננעל כ־NO-LOCK, בלי תחזית ובלי ציון."]),
    en: Object.freeze(["The command room, passkey accounts and plans in shekels.", "An hourly encrypted, signed backup.", "An input circuit-breaker: a day with partial input is sealed as NO-LOCK, with no forecast and no grade."]),
  }),
  Object.freeze({
    version: "2.0.0", date: "2026-11-28",
    he: Object.freeze(["רדאר V2 רץ בצל, בלי לגעת ברדאר הקיים.", "ספר חתום: SHA-256, חתימת Ed25519 ועיגון בביטקוין."]),
    en: Object.freeze(["Radar V2 runs in shadow mode, beside the existing radar, without touching it.", "A sealed book: SHA-256, an Ed25519 signature and a Bitcoin anchor."]),
  }),
]);

/** The registry's canonical text: what the release book's SHA-256 commits to (the changelog included). */
export function registryText() {
  const canon = (v) => (Array.isArray(v) ? `[${v.map(canon).join(",")}]` : v && typeof v === "object" ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(",")}}` : JSON.stringify(v));
  return `likelink2-radar-v2|registry|${canon({ RELEASE, BOOKS, HORIZONS, MODULES, CHANGELOG })}`;
}

/** The release book's one line, as sealed every morning. */
export const releaseLine = (sha256) => `r|engine=${RELEASE.engine}|creative=${RELEASE.creative}|security=${RELEASE.security}|format=${RELEASE.format}|registry=${sha256(registryText())}`;

/** The release a sealed r book's text holds, or null. */
export function releaseOfText(t) {
  const m = /(?:^|\n)r\|engine=(\d+\.\d+\.\d+)\|creative=(\d+\.\d+\.\d+)\|security=(\d+\.\d+\.\d+)\|format=(\d+)\|registry=([0-9a-f]{64})(?:\n|$)/.exec(String(t || ""));
  return m ? { engine: m[1], creative: m[2], security: m[3], format: Number(m[4]), registry: m[5] } : null;
}
