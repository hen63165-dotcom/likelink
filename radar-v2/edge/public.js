// 🛡️ What radar-v2 may say to the world (zero leakage). Every public answer is built here, from an
// allow-list of fields; an error is a fixed code with a plain sentence — never an exception's message,
// a stack, a table or column name, a source, a weight, a score or a threshold. Pure.
import { GENESIS, chainText, lockOf, rootText } from "../lib/ledger.js";
import { gateOfText } from "../lib/gate.js";
import { merkleOfText } from "../lib/merkle.js";
import { RELEASE, SHEET, releaseOfText } from "../lib/registry.js";

const ERRORS = Object.freeze({
  not_found: "Not found.",
  unknown_link: "This link is not active.",
  no_store_available: "The store is not available right now. Please try again later.",
  not_sealed: "Nothing was sealed on this day.",
  paused: "This part is paused for a check. Please try again later.",
  unauthorized: "Not allowed.",
  slow_down: "Too many requests. Please wait a minute.",
  blocked: "Access is blocked.",
  unavailable: "Something went wrong on our side. Please try again later.",
  bad_request: "The request is not valid.",
  challenge_expired: "This step expired. Please start again.",
  passkey_refused: "The passkey was not accepted. Please try again.",
  already_registered: "A key is already registered.",
  sign_in_required: "Please sign in first.",
  terms_required: "Please accept the current terms first.",
  billing_off: "Paid plans are not open yet.",
  billing_not_ready: "The paid plans are not set up yet.",
  already_subscribed: "This account already has an active plan.",
  first_cycle_full: "The first access cycle is full.",
  business_seats_full: "Every Business seat is taken. Seats open when one is released.",
  paypal_not_connected: "PayPal is not connected.",
  paypal_unavailable: "PayPal did not confirm. Nothing was changed. Please try again later.",
  backup_missing: "This backup is not on the backup release.",
  backup_unreadable: "This backup file cannot be read.",
  backup_damaged: "This backup file does not match its record.",
  backup_signature: "This backup's signature does not match.",
  backup_other_key: "This backup was made under another key.",
  channel_refused: "The service did not accept these details. Nothing was saved.",
  gold_business_only: "The gold envelope can be held by a Business account.",
  gold_none: "The current gold envelope is closed or already opened.",
  gold_taken: "Another account already holds this envelope.",
  gold_one_at_a_time: "This account already holds an open envelope.",
});

export function publicError(code) {
  const c = Object.prototype.hasOwnProperty.call(ERRORS, code) ? code : "unavailable";
  return { error: c, message: ERRORS[c] };
}

// Words no public answer may carry (the sentinel and the tests check every answer against them).
export const FORBIDDEN = /\b(weight|weights|score|scores|threshold|bias|feature|features|prior|calibrat\w*|items\.json|fresh\.json|world-gap|saturation|supabase|postgres|service_role|stack|exception|aliexpress\.affiliate|productdetail|AUTOPILOT|SECRET|apikey)\b/i;
export const leaks = (body) => FORBIDDEN.test(typeof body === "string" ? body : JSON.stringify(body));

/**
 * The public pulse: the sealed days, the newest one's books (their line counts only), whether the whole chain
 * recomputes from its own hashes (every root from its books, every link from the one before) and how many records
 * do not (tampered: a day whose root, link or chain differs from what its own hashes give), and whether the newest
 * day locked forecasts (LOCK) or was sealed as NO_LOCK by the input gate. `gates`: day → the input book's
 * revealed text. The browser recomputes the same; nothing about the engine is in it.
 */
export async function pulseView(days = [], sha256hex, { gates = {}, merkles = {}, releases = {} } = {}) {
  let prev = GENESIS;
  let tampered = 0;
  let noLock = 0;
  let unbroken = 0; // days from the genesis whose root, link and chain all recompute, before the first that does not
  const rows = Array.isArray(days) ? days : [];
  const lockAt = (e) => gateOfText(gates?.[e.d])?.lock || lockOf(e.books);
  for (const e of rows) {
    const root = await sha256hex(rootText(e.d, Object.fromEntries(Object.entries(e.books || {}).map(([b, x]) => [b, x?.sha]))));
    const chain = await sha256hex(chainText(e.d, e.root, e.prev));
    if (e.prev !== prev || root !== e.root || chain !== e.chain) tampered += 1;
    else if (tampered === 0) unbroken += 1;
    if (lockAt(e) === "NO_LOCK") noLock += 1;
    prev = e.chain;
  }
  const last = rows.at(-1) || null;
  const gate = last ? gateOfText(gates?.[last.d]) : null;
  const merkle = last ? merkleOfText(merkles?.[last.d]) : null;
  const sealedRelease = last ? releaseOfText(releases?.[last.d]) : null;
  return {
    sealedDays: rows.length,
    first: rows[0]?.d || null,
    latest: last ? {
      d: last.d,
      root: last.root,
      chain: last.chain,
      claims: Object.entries(last.books || {}).filter(([b]) => SHEET.test(b)).reduce((s, [, x]) => s + (Number(x?.lines) || 0), 0),
      // The trap warnings sealed that day (one book's line count: the same products are sealed per horizon).
      traps: Number(last.books?.t3?.lines) || 0,
      ...(merkle ? { merkle: { root: merkle.root, leaves: merkle.n } } : {}),
      ...(sealedRelease ? { release: { engine: sealedRelease.engine, creative: sealedRelease.creative, security: sealedRelease.security, format: sealedRelease.format, registry: sealedRelease.registry } } : {}),
      signed: Boolean(last.sig?.b64),
      bitcoin: Array.isArray(last.ots) ? last.ots.length : 0,
      lock: lockAt(last),
      ...(gate?.code ? { lockCode: gate.code } : {}),
    } : null,
    noLockDays: noLock,
    tampered,
    unbrokenDays: unbroken,
    chainOk: rows.length ? tampered === 0 : null,
    // The release the running function was built from (the registry's), beside the one the newest day sealed.
    release: { engine: RELEASE.engine, creative: RELEASE.creative, security: RELEASE.security, format: RELEASE.format, date: RELEASE.date },
  };
}
