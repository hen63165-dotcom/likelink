// 🧭 The Deal Compass & Scenario Time Machine (src/lib/compass/compass.js): one radar item, one role, four layers —
// the wave's stage, the burn shield, the scenarios before and after entering, and the first move for the next 24 hours.
// The verified lock (what the radar sealed and timestamped) is shown first and apart from the guidance.
import { useEffect, useState } from "react";
import { PERSONAS, PERSONA_KEY, compassFor, readPersona, writePersona } from "../../lib/compass/compass.js";
import "./dealCompass.css";

const EVENT = "ll-compass-persona";
const store = () => { try { return typeof window !== "undefined" ? window.localStorage : null; } catch { return null; } };
const dm = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(String(d || "")) ? `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}` : "");

/** The saved role, shared by every compass on the page and kept for the next visit. */
export function usePersona() {
  const [persona, setPersona] = useState(() => readPersona(store()));
  useEffect(() => {
    const sync = () => setPersona(readPersona(store()));
    const onStorage = (e) => { if (!e || e.key === PERSONA_KEY) sync(); };
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", onStorage);
    return () => { window.removeEventListener(EVENT, sync); window.removeEventListener("storage", onStorage); };
  }, []);
  const choose = (id) => {
    const v = writePersona(store(), id);
    setPersona(v);
    try { window.dispatchEvent(new Event(EVENT)); } catch { /* one compass on the page */ }
  };
  return [persona, choose];
}

function Switcher({ persona, onPick }) {
  return (
    <div className="ll-cmp-switch" role="radiogroup" aria-label="תפקיד">
      {PERSONAS.map((p) => (
        <button key={p.id} type="button" role="radio" aria-checked={persona === p.id} aria-label={p.he} className={`ll-cmp-pill${persona === p.id ? " is-on" : ""}`} onClick={() => onPick(p.id)}>
          <span className="ll-cmp-full">{p.he}</span>
          <span className="ll-cmp-short" aria-hidden="true">{p.short}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * The panel. `item` is a radar item; `kind` says which ("envelope", "concept", "find"). The first line says only
 * what is true of this item: a sealed envelope, or a kind whose seal the page passes in `seal` ({ day, due }), reads
 * "locked in advance"; a kind on the radar reads the day it joined and that it is measured every morning; a check
 * made on the site now (`measuredNow`) reads that it was measured at the moment of the check.
 */
export function DealCompass({ item, kind = "envelope", sealedInBitcoin = false, seal = null, measuredNow = false }) {
  const [persona, choose] = usePersona();
  if (!item) return null;
  const c = compassFor(item, persona, { kind });
  const steps = ["early", "active", "peak"];
  const locked = kind === "envelope" || Boolean(seal?.day) || (kind === "find" && Boolean(c.lock.sealed) && !measuredNow);
  const lock = seal?.day ? { sealed: seal.day, due: seal.due || null, dayN: null } : c.lock;
  return (
    <section className="ll-cmp" dir="rtl" aria-label="מצפן העסקה ומכונת התרחישים">
      <header className="ll-cmp-head">
        <p className="ll-cmp-kicker">מצפן העסקה · מכונת התרחישים</p>
        <Switcher persona={persona} onPick={choose} />
      </header>

      {locked ? (
        <div className="ll-cmp-lock">
          <p className="ll-cmp-label">הנעילה המאומתת</p>
          <p className="ll-cmp-lockline">
            {lock.sealed ? `ננעל מראש ב־${dm(lock.sealed)}` : "ננעל מראש ברשימת החתימות"}
            {sealedInBitcoin ? " · חתום בביטקוין" : ""}
            {lock.dayN ? ` · יום ${lock.dayN} מתוך 14` : ""}
            {lock.due ? ` · הציון בפומבי ב־${dm(lock.due)}` : ""}
          </p>
        </div>
      ) : (
        <div className="ll-cmp-lock">
          <p className="ll-cmp-label">המדידה</p>
          <p className="ll-cmp-lockline">
            {measuredNow ? "נמדד עכשיו, ברגע הבדיקה" : lock.sealed ? `על הרדאר מ־${dm(lock.sealed)} · נמדד כל בוקר` : "נמדד כל בוקר ברדאר"}
          </p>
        </div>
      )}

      <p className="ll-cmp-note">מכאן והלאה: הכוונה אסטרטגית מבוססת על המדידות של הפריט. תרחישים אפשריים ונקודות הכרעה; ההחלטה שלך.</p>

      <div className="ll-cmp-layer">
        <p className="ll-cmp-label">שעון הגל</p>
        <ol className="ll-cmp-clock" aria-label={`השלב: ${c.stage.he}`}>
          {steps.map((id, i) => (
            <li key={id} className={c.stage.step === i + 1 ? "is-now" : c.stage.step > i + 1 ? "is-past" : ""}>
              <span className="ll-cmp-dot" aria-hidden="true" />
              <span>{["הצתה מוקדמת", "תאוצה פעילה", "שיא ותחרות גבוהה"][i]}</span>
            </li>
          ))}
        </ol>
        {c.stage.id === "measuring" ? <p className="ll-cmp-stage">{c.stage.he}</p> : null}
        <p className="ll-cmp-insight">{c.stage.insight}</p>
        {c.stage.basis.length ? <p className="ll-cmp-basis">לפי המדידות: {c.stage.basis.map((b) => b.he).join(" · ")}</p> : null}
      </div>

      <div className="ll-cmp-layer">
        <p className="ll-cmp-label">מגן שריפה · לפני שנכנסים</p>
        <ul className="ll-cmp-shield">
          {c.shield.map((x) => (
            <li key={x.risk}>
              <p className="ll-cmp-risk">{x.risk}</p>
              <p className="ll-cmp-why">{x.why}</p>
              <p className="ll-cmp-fix">{x.fix}</p>
            </li>
          ))}
        </ul>
      </div>

      <div className="ll-cmp-layer">
        <p className="ll-cmp-label">מכונת התרחישים · לפני ואחרי</p>
        <ul className="ll-cmp-scen">
          {c.scenarios.map((x) => (
            <li key={x.id}>
              <p className="ll-cmp-scen-name">{x.he}<span className="ll-cmp-tag">תרחיש אפשרי</span></p>
              <p>{x.rule}</p>
            </li>
          ))}
        </ul>
        <div className="ll-cmp-after">
          <p className="ll-cmp-scen-name">אחרי הכניסה, {"\u206648–72\u2069"} שעות<span className="ll-cmp-tag">נקודת הכרעה</span></p>
          <p><b>להמשיך ולהגדיל:</b> {c.after.push}</p>
          <p><b>לשנות כיוון:</b> {c.after.pivot}</p>
        </div>
      </div>

      <div className="ll-cmp-layer ll-cmp-play">
        <p className="ll-cmp-label">הצעד הראשון ל־24 השעות הקרובות</p>
        <p className="ll-cmp-play-title">{c.playbook.title}</p>
        <p>{c.playbook.step}</p>
      </div>
    </section>
  );
}

export default DealCompass;
