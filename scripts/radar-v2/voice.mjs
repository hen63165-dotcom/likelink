// 🎙️ The creative reel's voice (the owner, 30.11: "the voice sounds unnatural, she says Bitcoin wrong; clone my own
// voice"). Two parts:
//
// 1. What is said aloud (`sayAs`, pure): a date written 5.12 is read "בחמישה בדצמבר", a small number before a plural noun
//    is read as a word in the noun's gender ("3 תחזיות" → "שלוש תחזיות"), and words the voices read wrong get their
//    vowels ("ביטקוין"). The package's text, captions and posts never change; only the voice's input does, and the
//    read-back compares the voice with exactly that input.
// 2. The owner's own voice, cloned by an open model (Chatterbox Multilingual, MIT; scripts/media/voice/speak.py with
//    --ref: Hebrew vowels from Dicta, every line read back by Hebrew speech recognition and kept only when it matches,
//    three takes a line). Her sample is never in the repository or in a public file in the clear: it is encrypted to an
//    X25519 public key (ECIES: X25519 → HKDF-SHA256 → AES-256-GCM) and kept, still sealed, in Supabase Vault (her
//    private database, radar-v2/supabase/v2_voice.sql; the owner, 30.11: "if it is encrypted and protected, I approve"),
//    read only through the function's machine door. The private half is sealed with V2's machine key (HKDF over the workflows' secret, then scrypt and
//    AES-256-GCM, radar-state.mjs sealStrong) as `voice-key.enc`, made once on a runner (`keygen`) and never replaced,
//    so only a workflow run can open the sample, into the runner's temporary folder, and it is deleted after the run.
//    The reel keeps "קריינות: קול ממוחשב": a cloned voice is still made by a computer (and Chatterbox marks its audio
//    with its own inaudible watermark).
//
// Usage:
//   node scripts/radar-v2/voice.mjs keygen                      (runner: make the key once, else print the public key)
//   node scripts/radar-v2/voice.mjs seal <sample.wav> <pub.txt> <owner-voice.enc>   (anywhere: encrypt her sample)
//   node scripts/radar-v2/voice.mjs open <out.wav>              (runner: fetch the sealed sample and decrypt it)
//   node scripts/radar-v2/voice.mjs has                         (runner: "yes" when her sealed sample can be fetched)
import { createCipheriv, createDecipheriv, createPrivateKey, createPublicKey, diffieHellman, generateKeyPairSync, hkdfSync, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { open, sealStrong } from "../catalog/radar-state.mjs";

export const VOICE_RELEASE = "v2-voice";
export const VOICE_FILES = Object.freeze({ key: "voice-key.enc", pub: "voice-pub.txt", sample: "owner-voice.enc" });
const MAGIC = Buffer.from("LLVC1");
const INFO = "likelink-owner-voice|v1";
const SALT = "likelink-radar-v2|voice|2026-11-30";

/* ------------------------------------------------------------------------------ what is said aloud */

const MONTHS = ["בינואר", "בפברואר", "במרץ", "באפריל", "במאי", "ביוני", "ביולי", "באוגוסט", "בספטמבר", "באוקטובר", "בנובמבר", "בדצמבר"];
// A day of the month is read with the masculine numbers ("חמישה בדצמבר").
const DAYS = ["", "אחד", "שניים", "שלושה", "ארבעה", "חמישה", "שישה", "שבעה", "שמונה", "תשעה", "עשרה", "אחד עשר", "שנים עשר",
  "שלושה עשר", "ארבעה עשר", "חמישה עשר", "שישה עשר", "שבעה עשר", "שמונה עשר", "תשעה עשר", "עשרים"];
const day = (n) => (n <= 20 ? DAYS[n] : n === 30 ? "שלושים" : n === 31 ? "שלושים ואחד" : `עשרים ו${DAYS[n - 20] === "שניים" ? "שניים" : DAYS[n - 20]}`);
const FEM = ["", "", "שתי", "שלוש", "ארבע", "חמש", "שש", "שבע", "שמונה", "תשע", "עשר"];
const MASC = ["", "", "שני", "שלושה", "ארבעה", "חמישה", "שישה", "שבעה", "שמונה", "תשעה", "עשרה"];
// Words the voices read wrong, with their vowels (the owner, 30.11: "ביטקוין").
export const SAY_AS = Object.freeze({ "ביטקוין": "בִּיטְקוֹיְן", "בביטקוין": "בְּבִּיטְקוֹיְן" });

/**
 * The text a voice reads for one caption line (pure). Dates d.m become words, 2–10 before a plural noun become words
 * in its gender (…ות feminine, …ים masculine), quotes go, and SAY_AS words get their vowels when `vowels` is on (the
 * cloned voice adds its own vowels with Dicta, so it gets the plain word).
 */
export function sayAs(text, { vowels = true } = {}) {
  let s = String(text || "").replace(/["“”״]/g, "");
  s = s.replace(/(^|[\s(])([בלמ]?)[־-]?(\d{1,2})\.(\d{1,2})(?!\.?\d)/g, (all, pre, prep, d, m) => {
    const dn = Number(d), mn = Number(m);
    if (!(dn >= 1 && dn <= 31 && mn >= 1 && mn <= 12)) return all;
    return `${pre}${prep}${day(dn)} ${MONTHS[mn - 1]}`;
  });
  s = s.replace(/(^|\s)(\d{1,2})\s+([א-ת]+)/g, (all, pre, n, noun) => {
    const k = Number(n);
    if (!(k >= 2 && k <= 10)) return all; // "1" stays a digit: its noun would have to turn singular
    if (/ות$/.test(noun)) return `${pre}${FEM[k]} ${noun}`;
    if (/ים$/.test(noun)) return `${pre}${MASC[k]} ${noun}`;
    return all;
  });
  if (vowels) for (const [w, v] of Object.entries(SAY_AS)) s = s.replace(new RegExp(`(^|[^א-ת])${w}(?=$|[^א-ת])`, "g"), `$1${v}`);
  return s.replace(/\s{2,}/g, " ").trim();
}

/* ------------------------------------------------------------------------------ the voice she chose */

// The owner, 30.11: "clone it so nobody knows it's me". Her sample's pitch and formants move together (ffmpeg's
// rubberband, formants shifted), so the voice the model learns is a different woman's, with her natural phrasing.
// A ratio within 4%–15% either way; an unchanged clone of her voice is never made.
export const DISGUISE = Object.freeze({ min: 1.04, max: 1.15, default: 1.07 });
export function voiceConfig(cfg = {}) {
  const style = ["model", "disguised", "edge"].includes(cfg.style) ? cfg.style : "edge";
  let pitch = Number(cfg.pitch) || DISGUISE.default;
  const up = pitch >= 1 ? pitch : 1 / pitch;
  if (!(up >= DISGUISE.min && up <= DISGUISE.max)) pitch = DISGUISE.default;
  return { style, pitch: Math.round(pitch * 1000) / 1000 };
}
/** The ffmpeg filter that moves a voice's pitch and formants by `pitch` (never 1: an unchanged voice is refused). */
export function disguiseFilter(pitch) {
  const { pitch: p } = voiceConfig({ style: "disguised", pitch });
  return `rubberband=pitch=${p}:formant=shifted:pitchq=quality,loudnorm=I=-18:TP=-2`;
}

/* ------------------------------------------------------------------------------ the sealed sample */

/** The keys that wrap the private half: the owner's own state key first when set, then the machine secret (HKDF). */
export function voiceWrapKeys(env = process.env) {
  const hk = (ikm, info) => Buffer.from(hkdfSync("sha256", Buffer.from(String(ikm), "utf8"), Buffer.from(SALT, "utf8"), Buffer.from(info, "utf8"), 32));
  const keys = [];
  const own = String(env.RADAR_V2_STATE_KEY || "").trim();
  const machine = String(env.VOICE_MACHINE_SECRET || env.AUTOPILOT_SECRET || "");
  if (own.length >= 32) keys.push({ id: "voice-own", key: hk(own, "voice|owner") });
  if (machine.length >= 8) keys.push({ id: "voice-machine", key: hk(machine, "voice|machine") });
  return keys;
}

/** A new X25519 pair: the public half as base64 SPKI, the private half sealed (LLRS2) with the first wrap key. */
export function makeVoiceKey(env = process.env) {
  const keys = voiceWrapKeys(env);
  if (!keys.length) throw new Error("voice key needs AUTOPILOT_SECRET (or RADAR_V2_STATE_KEY)");
  const { publicKey, privateKey } = generateKeyPairSync("x25519");
  const pub = publicKey.export({ format: "der", type: "spki" }).toString("base64");
  const priv = privateKey.export({ format: "der", type: "pkcs8" }).toString("base64");
  const enc = sealStrong({ "voice-key.der": priv, "voice-pub.txt": pub }, keys[0].key);
  return { pub, enc, wrappedWith: keys[0].id };
}

/** The private half, opened with whichever wrap key sealed it. */
export function openVoiceKey(enc, env = process.env) {
  let last = null;
  for (const k of voiceWrapKeys(env)) {
    try {
      const files = open(enc, k.key);
      return { privateKey: createPrivateKey({ key: Buffer.from(files["voice-key.der"], "base64"), format: "der", type: "pkcs8" }), pub: files["voice-pub.txt"] };
    } catch (e) { last = e; }
  }
  throw new Error(`voice key did not open${last ? ` (${String(last.message || last).slice(0, 60)})` : ""}`);
}

const kdf = (shared, eph, pub) => Buffer.from(hkdfSync("sha256", shared, Buffer.concat([eph, pub]), Buffer.from(INFO, "utf8"), 32));

/** Encrypt a sample to the public key (ECIES): LLVC1 | ephemeral SPKI (44) | iv (12) | tag (16) | ciphertext. */
export function sealSample(buf, pubB64) {
  const pubDer = Buffer.from(String(pubB64).trim(), "base64");
  const recipient = createPublicKey({ key: pubDer, format: "der", type: "spki" });
  const { publicKey, privateKey } = generateKeyPairSync("x25519");
  const eph = publicKey.export({ format: "der", type: "spki" });
  const key = kdf(diffieHellman({ privateKey, publicKey: recipient }), eph, pubDer);
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  c.setAAD(Buffer.concat([MAGIC, eph]));
  const ct = Buffer.concat([c.update(buf), c.final()]);
  return Buffer.concat([MAGIC, eph, iv, c.getAuthTag(), ct]);
}

/** Decrypt a sample with the private half; refuses anything altered (GCM). */
export function openSample(enc, privateKey, pubB64) {
  if (!Buffer.isBuffer(enc) || enc.length < 5 + 44 + 28 || !enc.subarray(0, 5).equals(MAGIC)) throw new Error("not a sealed voice sample");
  const eph = enc.subarray(5, 49), iv = enc.subarray(49, 61), tag = enc.subarray(61, 77), ct = enc.subarray(77);
  const pubDer = Buffer.from(String(pubB64).trim(), "base64");
  const key = kdf(diffieHellman({ privateKey, publicKey: createPublicKey({ key: eph, format: "der", type: "spki" }) }), eph, pubDer);
  const d = createDecipheriv("aes-256-gcm", key, iv);
  d.setAAD(Buffer.concat([MAGIC, eph]));
  d.setAuthTag(tag);
  return Buffer.concat([d.update(ct), d.final()]);
}

/* ------------------------------------------------------------------------------ the runner's side */

const gh = (args, opts = {}) => execFileSync("gh", args, { stdio: ["ignore", "pipe", "pipe"], ...opts });
function releaseAssets() {
  try { return JSON.parse(gh(["release", "view", VOICE_RELEASE, "--json", "assets"]).toString()).assets.map((a) => a.name); } catch { return null; }
}

export const VOICE_DOOR = "https://vjitiuirqfysexsxdxqx.supabase.co/functions/v1/radar-v2/api/v2/creative/voice";

/** Her sealed sample from the private database (the function's machine door), or null. Still sealed. */
export async function fetchSealed(env = process.env, fetchImpl = globalThis.fetch) {
  const secret = String(env.VOICE_MACHINE_SECRET || env.AUTOPILOT_SECRET || "");
  if (secret.length < 8) return null;
  try {
    const r = await fetchImpl(VOICE_DOOR, { method: "POST", headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" }, body: "{}", signal: AbortSignal.timeout(20_000) });
    if (!r.ok) return null;
    const hex = String((await r.json())?.sealed || "");
    const buf = /^[0-9a-f]+$/.test(hex) ? Buffer.from(hex, "hex") : null;
    return buf && buf.subarray(0, 5).equals(MAGIC) ? buf : null;
  } catch { return null; }
}

/** True when the key is on the release and her sealed sample is on it or in the private database. */
export async function sampleReady(env = process.env) {
  const a = releaseAssets();
  if (!a || !a.includes(VOICE_FILES.key)) return false;
  return a.includes(VOICE_FILES.sample) || Boolean(await fetchSealed(env));
}

/** Decrypt her sample into `out` (a runner's temporary folder). Returns true, or false when it is absent or closed. */
export async function openToFile(out, env = process.env) {
  if (!voiceWrapKeys(env).length) return false;
  const a = releaseAssets();
  if (!a || !a.includes(VOICE_FILES.key)) return false;
  const dir = join(process.env.RUNNER_TEMP || "/tmp", `voice-${process.pid}`);
  try {
    mkdirSync(dir, { recursive: true });
    gh(["release", "download", VOICE_RELEASE, "-D", dir, "--clobber", "-p", VOICE_FILES.key, "-p", VOICE_FILES.pub]);
    let sealed = null;
    if (a.includes(VOICE_FILES.sample)) { gh(["release", "download", VOICE_RELEASE, "-D", dir, "--clobber", "-p", VOICE_FILES.sample]); sealed = readFileSync(join(dir, VOICE_FILES.sample)); }
    else sealed = await fetchSealed(env);
    if (!sealed) return false;
    const { privateKey, pub } = openVoiceKey(readFileSync(join(dir, VOICE_FILES.key)), env);
    writeFileSync(out, openSample(sealed, privateKey, pub));
    return true;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

async function cli() {
  const [cmd, ...args] = process.argv.slice(2);
  if (cmd === "keygen") {
    let assets = releaseAssets();
    if (!assets) {
      gh(["release", "create", VOICE_RELEASE, "--prerelease", "--title", "Radar V2 voice (sealed)", "--notes",
        "The owner's voice sample for the creative reel, encrypted to an X25519 key whose private half is sealed with V2's machine key. Nothing here can be read without the workflows' secret; nothing here is ever published."]);
      assets = [];
    }
    if (assets.includes(VOICE_FILES.key)) {
      const dir = join(process.env.RUNNER_TEMP || "/tmp", "voice-pub");
      mkdirSync(dir, { recursive: true });
      gh(["release", "download", VOICE_RELEASE, "-D", dir, "--clobber", "-p", VOICE_FILES.pub, "-p", VOICE_FILES.key]);
      const pub = readFileSync(join(dir, VOICE_FILES.pub), "utf8").trim();
      const opens = voiceWrapKeys().length > 0 && Boolean(openVoiceKey(readFileSync(join(dir, VOICE_FILES.key))));
      rmSync(dir, { recursive: true, force: true });
      console.log(`voice key: kept (never replaced); ${opens ? "it opens with this run's secret" : "this run has no secret to open it"}\nvoice public key: ${pub}`);
      return;
    }
    const { pub, enc, wrappedWith } = makeVoiceKey();
    const dir = join(process.env.RUNNER_TEMP || "/tmp", "voice-new");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, VOICE_FILES.key), enc);
    writeFileSync(join(dir, VOICE_FILES.pub), `${pub}\n`);
    openVoiceKey(enc); // round trip before upload
    gh(["release", "upload", VOICE_RELEASE, join(dir, VOICE_FILES.key), join(dir, VOICE_FILES.pub)]);
    rmSync(dir, { recursive: true, force: true });
    console.log(`voice key: made (wrapped with ${wrappedWith})\nvoice public key: ${pub}`);
    return;
  }
  if (cmd === "seal") {
    const [inFile, pubFile, outFile] = args;
    writeFileSync(outFile, sealSample(readFileSync(inFile), readFileSync(pubFile, "utf8")));
    console.log(`sealed ${inFile} → ${outFile}`);
    return;
  }
  if (cmd === "has") {
    console.log((await sampleReady()) ? "yes" : "no");
    return;
  }
  if (cmd === "open") {
    const ok = await openToFile(args[0]);
    console.log(ok ? "voice sample: opened for this run" : "voice sample: absent or closed (the computer voice is used)");
    return;
  }
  console.error("usage: voice.mjs keygen | seal <in> <pub.txt> <out> | open <out.wav>");
  process.exitCode = 2;
}

if (import.meta.url === `file://${process.argv[1]}`) cli().catch((e) => { console.error(String(e.message || e)); process.exitCode = 1; });
