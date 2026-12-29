#!/usr/bin/env node
// Posts the day's WhatsApp group kit to the brand Telegram channel (src/lib/growth/kitTelegram.js).
//   node scripts/marketing/wa-telegram.mjs <state dir>
// Reads today's kit from GitHub Pages (/likelink/whatsapp/today.json, built by deploy-frontend.yml),
// sends up to KIT_TG.max posts as photo + caption, and keeps sent.json in the state dir. Sends only when
// KIT_TG_SEND=1 (main) and BRAND_TELEGRAM_BOT + BRAND_TELEGRAM_CHAT exist; otherwise prints what it would
// send. A post is SENT only with Telegram's message_id. Nothing on Saturday.
import { execFileSync } from "node:child_process";
import { renameSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { isSaturdayInIsrael, telegramPicks } from "../../src/lib/growth/kitTelegram.js";

const KIT_HOME = "https://hen63165-dotcom.github.io/likelink/whatsapp/";
// Persist reservations before contacting Telegram. A lost response must not trigger a second post.
function checkpoint(file) {
  execFileSync("gh", ["release", "upload", "telegram-kit", file, "--clobber"]);
  const saved = execFileSync("gh", ["release", "download", "telegram-kit", "-p", "sent.json", "-O", "-"]);
  if (!saved.equals(readFileSync(file))) throw new Error("history verification failed");
}

export async function sendKit(dir, { env = process.env, fetchImpl = globalThis.fetch, now = Date.now(), home = KIT_HOME, persist } = {}) {
  if (isSaturdayInIsrael(now)) return { state: "SATURDAY", sent: [] };
  const live = env.KIT_TG_SEND === "1";
  const missing = ["BRAND_TELEGRAM_BOT", "BRAND_TELEGRAM_CHAT"].filter(k => !env[k]?.trim());
  if (live && missing.length) return { state: "REQUIRES_CONNECTION", missing, sent: [] };
  const sentFile = join(dir, "sent.json");
  let sent;
  try {
    sent = existsSync(sentFile) || env.KIT_TG_REQUIRE_LOG === "1" ? JSON.parse(readFileSync(sentFile, "utf8")) : [];
    if (!Array.isArray(sent) || sent.some(x => !x?.id || !Number.isFinite(Date.parse(x.sentAt || x.attemptedAt))))
      throw new Error("invalid history");
  } catch { return { state: "BAD_HISTORY", sent: [] }; }
  const res = await fetchImpl(`${home}today.json?t=${now}`, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) return { state: "NO_KIT", status: res.status, sent: [] };
  const kit = await res.json();
  if (!Array.isArray(kit?.posts) || kit.day !== new Date(now).toISOString().slice(0, 10).replace(/-/g, "") ||
      kit.posts.some(p => !p?.id || (p.day && p.day !== kit.day))) return { state: "INVALID_OR_STALE_KIT", sent: [] };
  const eligible = env.KIT_TG_DUPES_ONLY === "1" ? kit.posts.filter(p => p.why === "engine" && p.dupe === true) : kit.posts.filter(p => !["style","review"].includes(p.why));
  const picks = telegramPicks(eligible, sent, { now });
  if (!picks.length) return { state: "NOTHING_NEW", sent: [] };
  if (!live) return { state: "DRY_RUN", picks, sent: [] };
  mkdirSync(dir, { recursive: true });
  const save = async () => {
    writeFileSync(sentFile + ".tmp", JSON.stringify(sent.slice(-400), null, 1));
    renameSync(sentFile + ".tmp", sentFile);
    if (persist) await persist(sentFile);
  };
  const out = [];
  for (const p of picks) {
    const entry = { id: p.id, day: kit.day, attemptedAt: new Date(now).toISOString(), state: "UNCONFIRMED" };
    sent.push(entry);
    await save();
    let r, body;
    try {
      r = await fetchImpl(`https://api.telegram.org/bot${env.BRAND_TELEGRAM_BOT}/sendPhoto`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: env.BRAND_TELEGRAM_CHAT, photo: `${home}${encodeURIComponent(p.file)}`, caption: p.text }),
        signal: AbortSignal.timeout(30_000),
      });
      body = await r.json();
    } catch { /* Unknown delivery. Keep the reservation and stop. */ }
    const messageId = body?.result?.message_id;
    if (r?.ok && body?.ok === true && Number.isSafeInteger(messageId) && messageId > 0) {
      Object.assign(entry, { messageId, sentAt: entry.attemptedAt, state: "SENT" });
    } else if (body?.ok === false && r.status < 500) {
      sent.pop();
      entry.state = "FAILED";
    } else {
      out.push(entry);
      break;
    }
    await save();
    out.push(entry);
    if (r.status === 429 || r.status === 401 || r.status === 403) break;
  }
  const accepted = out.filter(x => x.state === "SENT").length;
  return { state: accepted === picks.length ? "SENT" : accepted ? "PARTIAL" : "FAILED", sent: out };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = await sendKit(process.argv[2] || "kit-telegram", {
    persist: process.env.KIT_TG_REQUIRE_LOG === "1" ? checkpoint : undefined,
  });
  if (!["SENT", "NOTHING_NEW", "SATURDAY", "DRY_RUN"].includes(r.state)) process.exitCode = 1;
  console.log(`wa-telegram: ${r.state}${r.missing ? ` missing ${r.missing.join(", ")}` : ""}${r.status ? ` (${r.status})` : ""}`);
  for (const x of r.sent || []) console.log(`  ${x.state} ${x.id}${x.messageId ? ` message ${x.messageId}` : ""}${x.error ? ` ${x.error}` : ""}`);
  for (const p of r.picks || []) console.log(`  would send ${p.id}: ${p.text.split("\n")[0]}`);
}
