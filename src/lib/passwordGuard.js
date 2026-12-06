// A new password is checked against the passwords known from data breaches before it is saved (6.12, the owner: "did my
// passwords leak? encrypt them so no one can get in"). The database's own check (Supabase "leaked password protection")
// exists only on a paid plan; this is the same check, free, in the visitor's own browser:
//   • the password never leaves the device: its SHA-1 is computed locally and only the first 5 hex characters are
//     sent to the open Pwned Passwords range API (k-anonymity: the answer lists every breached suffix under that
//     prefix, and the match is made here); the "Add-Padding" header hides even the answer's size;
//   • a password seen in a breach is refused with the count; a check that cannot be read never blocks (it says so);
//   • the stored form is the database's own: Supabase Auth keeps only a bcrypt hash with its own salt, so the site
//     never has a password to leak.
// Only new passwords are checked (sign-up and a reset); signing in with an existing password is never refused here.

export const MIN_NEW_PASSWORD = 10;
export const PWNED_RANGE = "https://api.pwnedpasswords.com/range/";

async function sha1Hex(text) {
  const bytes = new TextEncoder().encode(String(text));
  const digest = await globalThis.crypto.subtle.digest("SHA-1", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
}

/** How many times the password appears in known breaches (0 = never seen), or null when the list could not be read. */
export async function breachCount(password, { fetchImpl = globalThis.fetch } = {}) {
  try {
    const hex = await sha1Hex(password);
    const prefix = hex.slice(0, 5);
    const suffix = hex.slice(5);
    const res = await fetchImpl(`${PWNED_RANGE}${prefix}`, { headers: { "Add-Padding": "true" }, signal: AbortSignal.timeout(6000) });
    if (!res?.ok) return null;
    const body = await res.text();
    for (const line of body.split(/\r?\n/)) {
      const [s, n] = line.trim().split(":");
      if (s === suffix) return Number(n) || 0;
    }
    return 0;
  } catch {
    return null;
  }
}

/** The Hebrew reason a new password is refused, or "" when it may be used. */
export function weakPasswordHe(password) {
  const p = String(password || "");
  if (p.trim().length < MIN_NEW_PASSWORD) return `סיסמה חדשה צריכה לפחות ${MIN_NEW_PASSWORD} תווים. משפט קצר שקל לזכור עובד מצוין.`;
  if (/^(.)\1+$/.test(p) || /^(?:0123456789|1234567890|9876543210)/.test(p)) return "הסיסמה צפויה מדי. כדאי לבחור משפט קצר משלך.";
  return "";
}

/** The whole check for a new password: length, then the breach list. Resolves to { ok, message }. */
export async function checkNewPassword(password, opts = {}) {
  const weak = weakPasswordHe(password);
  if (weak) return { ok: false, message: weak };
  const seen = await breachCount(password, opts);
  if (seen && seen > 0) return { ok: false, message: `הסיסמה הזו הופיעה ${seen.toLocaleString("he-IL")} פעמים ברשימות של סיסמאות שדלפו בעולם. כדאי לבחור אחרת.` };
  // A list that could not be read never blocks a sign-up (the length rule still holds).
  return { ok: true, message: "", checked: seen !== null };
}
