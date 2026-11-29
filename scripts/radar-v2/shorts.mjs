// 🎬 Radar V2 → YouTube Shorts (the owner, 29.11: "מיד כשנרשמת פגיעה מאומתת חדשה", ₪0, on GitHub's runners so
// Vercel's 12 functions stay as they are). Actions → "Radar V2 Shorts" (hourly at :37, main only):
//   1. asks the radar-v2 function for the next graded horizon without a Short (machine auth; nothing on
//      Saturday or Friday from 15:00, nothing while YouTube is not connected in the command room);
//   2. renders a 12-second 1080×1920 video: three dark slides drawn by the runner's own Chrome (the day it was
//      locked and its SHA-256 commitment, the graded result beside the simple ranking and the random pick, how to
//      check it), joined by ffmpeg with a silent AAC track;
//   3. gets a one-hour YouTube access token from the function (the refresh token never leaves the server) and
//      uploads it with videos.insert (resumable), title and description carrying the full text and the proof link;
//   4. reports the video id back, so the same grade is never uploaded twice (three failed tries and it stops).
// Commitments and results only: never a source, a weight, a threshold or how a pick is made. Never prints a token.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const FN = "https://vjitiuirqfysexsxdxqx.supabase.co/functions/v1/radar-v2";
const esc = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const heDay = (d) => `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.${d.slice(0, 4)}`;

const BASE = `*{box-sizing:border-box;margin:0}html,body{width:1080px;height:1920px;background:#0b1420;color:#eef3f8;font-family:"Noto Sans Hebrew","Heebo","DejaVu Sans",sans-serif}
body{display:flex;flex-direction:column;justify-content:space-between;padding:140px 90px 120px;direction:rtl}
.brand{font-size:44px;color:#a8d4ff;font-weight:600}.h{font-size:92px;line-height:1.12;font-weight:800;margin-top:60px}
.p{font-size:50px;line-height:1.45;color:#c9d5e2;margin-top:44px}.slab{background:#13263a;border-radius:36px;padding:56px 60px;margin-top:60px}
.mono{direction:ltr;text-align:left;font-family:"DejaVu Sans Mono",monospace;font-size:44px;line-height:1.5;color:#7ddfa8;word-break:break-all}
.row{font-size:58px;line-height:1.6}.foot{font-size:40px;color:#a9b6c5}.url{direction:ltr;text-align:left;font-family:"DejaVu Sans Mono",monospace;font-size:38px;color:#ffffff;background:#1d64b8;border-radius:24px;padding:28px 34px;margin-top:24px}`;

/** The three slides of one Short (HTML). Pure. */
export function slides(n) {
  const page = (body) => `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><style>${BASE}</style></head><body>${body}</body></html>`;
  return [
    page(`<div><p class="brand">LikeLink · רדאר V2</p><p class="h">נעול מראש<br>ב־${esc(heDay(n.d))}</p><p class="p">לפני שהשוק זז. ללא אפשרות עריכה או שינוי בדיעבד.</p></div>
      <div class="slab"><p class="foot">טביעת האצבע של אותו יום (SHA-256)</p><p class="mono">${esc(n.root)}</p></div><p class="foot">חתום ומעוגן בביטקוין</p>`),
    page(`<div><p class="brand">LikeLink · רדאר V2</p><p class="h">הציון אחרי ${esc(n.h)} ימים</p></div>
      <div class="slab">${n.lines.map((l) => `<p class="row">${esc(l)}</p>`).join("")}</div><p class="foot">ההחטאות נשארות בספר.</p>`),
    page(`<div><p class="brand">LikeLink · רדאר V2</p><p class="h">בודקים בעצמכם</p><p class="p">כל יום נקשר לקודם לו. שינוי של אות אחת שובר את השרשרת.</p></div>
      <div><p class="foot">ההוכחה המלאה:</p><p class="url">${esc(n.proof.replace(/^https:\/\//, ""))}</p></div><p class="foot">אין באמור ייעוץ השקעות.</p>`),
  ];
}

function chrome() {
  const env = process.env.CHROME_BIN;
  const found = [env, "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find((p) => p && existsSync(p));
  if (found) return found;
  const pw = "/opt/pw-browsers";
  if (existsSync(pw)) {
    const dir = execFileSync("bash", ["-c", `ls -d ${pw}/chromium-*/chrome-linux*/chrome 2>/dev/null | head -1`], { encoding: "utf8" }).trim();
    if (dir) return dir;
  }
  throw new Error("no_chrome");
}

/** Renders the Short to an MP4 (H.264, 1080×1920, 12 s, silent AAC). Returns the file path. */
export function render(n, dir = mkdtempSync(join(tmpdir(), "v2short-"))) {
  const bin = chrome();
  const pngs = slides(n).map((html, i) => {
    const f = join(dir, `s${i}.html`);
    writeFileSync(f, html);
    const png = join(dir, `s${i}.png`);
    execFileSync(bin, ["--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1", "--window-size=1080,1920", `--screenshot=${png}`, `file://${f}`], { stdio: "ignore", timeout: 60_000 });
    if (!existsSync(png) || statSync(png).size < 10_000) throw new Error("slide_not_rendered");
    return png;
  });
  const out = join(dir, `${n.id}.mp4`);
  const inputs = pngs.flatMap((p) => ["-loop", "1", "-t", "4", "-i", p]);
  const filter = "[0:v]fade=t=out:st=3.6:d=0.4[a];[1:v]fade=t=in:st=0:d=0.4,fade=t=out:st=3.6:d=0.4[b];[2:v]fade=t=in:st=0:d=0.4[c];[a][b][c]concat=n=3:v=1:a=0,format=yuv420p,scale=1080:1920[v]";
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...inputs, "-f", "lavfi", "-t", "12", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000", "-filter_complex", filter, "-map", "[v]", "-map", "3:a", "-c:v", "libx264", "-r", "30", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "96k", "-shortest", "-movflags", "+faststart", out], { stdio: "inherit", timeout: 180_000 });
  return out;
}

async function call(path, secret, body = {}) {
  const r = await fetch(`${FN}${path}`, { method: "POST", headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => null);
  return { status: r.status, data: j };
}

/** Uploads with YouTube's resumable videos.insert. Returns the video id. */
export async function upload(file, n, token, fetchImpl = fetch) {
  const bytes = readFileSync(file);
  const meta = { snippet: { title: n.title, description: n.description, categoryId: "28", defaultLanguage: "he", defaultAudioLanguage: "he", tags: ["LikeLink", "Radar V2", "תחזיות", "SHA-256", "Shorts"] }, status: { privacyStatus: "public", selfDeclaredMadeForKids: false, embeddable: true } };
  const start = await fetchImpl("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json; charset=UTF-8", "x-upload-content-type": "video/mp4", "x-upload-content-length": String(bytes.length) }, body: JSON.stringify(meta) });
  const where = start.headers.get("location");
  if (!start.ok || !where) throw new Error(`youtube_start_${start.status}`);
  const put = await fetchImpl(where, { method: "PUT", headers: { "content-type": "video/mp4", "content-length": String(bytes.length) }, body: bytes });
  const j = await put.json().catch(() => null);
  if (!put.ok || !j?.id) throw new Error(`youtube_upload_${put.status}`);
  return j.id;
}

export async function main(secret = process.env.AUTOPILOT_SECRET || "", { check = false } = {}) {
  if (secret.length < 8) { console.log("no machine secret: nothing asked"); return 1; }
  const nx = await call("/api/v2/shorts/next", secret);
  if (nx.status !== 200) { console.log(`next: HTTP ${nx.status}`); return 1; }
  if (nx.data?.quiet) { console.log("quiet hours (Saturday / Friday from 15:00): nothing made"); return 0; }
  if (nx.data?.connected === false) { console.log("YouTube is not connected in the command room: nothing made"); return 0; }
  const n = nx.data?.next;
  if (!n) { console.log("no new graded horizon without a Short"); return 0; }
  if (check) { if (process.env.GITHUB_OUTPUT) writeFileSync(process.env.GITHUB_OUTPUT, "has_next=1\n", { flag: "a" }); console.log(`next: ${n.id}`); return 0; }
  let videoId = null;
  try {
    const file = render(n);
    console.log(`rendered ${n.id}: ${statSync(file).size} bytes`);
    const tk = await call("/api/v2/shorts/token", secret);
    if (tk.status !== 200 || !tk.data?.access_token) throw new Error(`token_${tk.status}`);
    videoId = await upload(file, n, tk.data.access_token);
    console.log(`uploaded ${n.id}: https://youtube.com/shorts/${videoId}`);
  } catch (e) {
    console.log(`not uploaded (${String(e?.message || "error").slice(0, 60)}): the grade is tried again on the next run, at most 3 times`);
  }
  await call("/api/v2/shorts/done", secret, videoId ? { id: n.id, videoId } : { id: n.id });
  return videoId ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(undefined, { check: process.argv.includes("--check") }).then((c) => process.exit(c), () => process.exit(1));
}
