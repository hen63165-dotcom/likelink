// Landing attribution — where a visit came from, recorded ONLY when the URL
// says so (utm_* / cid / ref) or the referrer host is known. Kept for the
// browser session so a click later in the visit carries the same creative.
// Never guessed; never contains personal data.
const KEY = "ll_attr";
// The pilot (docs/pilot/PILOT.md): a participant's own link carries cid=pl_<code>. That one code is kept on the
// device (localStorage) so a later visit without the link still counts for the pilot — repeat use is the measure.
// A code names a link, never a person; nothing else is kept.
export const PILOT_KEY = "ll_pilot";
export const PILOT_CODE = /^pl_[a-z0-9]{6,12}$/;
const clip = (v, n) => (v ? String(v).slice(0, n) : null);

export function landingAttribution({ fallback = null } = {}) {
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem(KEY) || "null"); } catch { saved = null; }
  let fromUrl = null;
  try {
    const q = new URLSearchParams(window.location.search);
    const a = {
      src: clip(q.get("utm_source") || q.get("ref"), 80),
      med: clip(q.get("utm_medium"), 60),
      camp: clip(q.get("utm_campaign"), 80),
      cnt: clip(q.get("utm_content"), 60),
      cid: clip(/^[A-Za-z0-9_-]{1,60}$/.test(q.get("cid") || "") ? q.get("cid") : null, 60),
    };
    if (a.src || a.cid) {
      fromUrl = a;
      try { sessionStorage.setItem(KEY, JSON.stringify(a)); } catch { /* private mode */ }
    }
    if (a.cid && PILOT_CODE.test(a.cid)) { try { localStorage.setItem(PILOT_KEY, a.cid); } catch { /* private mode */ } }
  } catch { /* no window */ }
  let pilot = null;
  try { const c = localStorage.getItem(PILOT_KEY); if (c && PILOT_CODE.test(c)) pilot = { src: "pilot", cid: c }; } catch { pilot = null; }
  let ref = null;
  try { ref = document.referrer ? new URL(document.referrer).hostname : null; } catch { ref = null; }
  const inApp = fallback?.src ? { src: clip(fallback.src, 80), camp: clip(fallback.camp, 80) } : null;
  const a = fromUrl || saved || pilot || inApp || (ref ? { src: clip(ref, 80) } : {});
  return Object.fromEntries(Object.entries(a).filter(([, v]) => v));
}
