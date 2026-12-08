// ⏱️ The dupe clock on /trends (radar-dupe/, its own radar): the looks the fashion press started naming, sealed the
// morning they were born with their AliExpress listings, shown here first, then graded at 7 and 14 days. Reads only
// its public file through GitHub Pages; a missing file shows nothing. Words say what IS.
import React, { useEffect, useState } from "react";
import { Go, useL } from "./kit";

export const DUPE_HOME = "https://hen63165-dotcom.github.io/likelink/radar/dupe.json";
const dm = (d) => (typeof d === "string" && d.length >= 10 ? `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}` : "");
const GRADE_HE = { FILLED: "השוק התמלא", STAYED: "השוק נשאר פתוח", UNREAD: "חסרה קריאה ביום הבדיקה", OPEN: "" };
const GRADE_EN = { FILLED: "the market filled", STAYED: "the market stayed open", UNREAD: "unread on time", OPEN: "" };

export function DupeClock() {
  const { L, lang } = useL();
  const [v, setV] = useState(null);
  useEffect(() => {
    let live = true;
    fetch(DUPE_HOME, { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).then((j) => { if (live && j && Array.isArray(j.looks)) setV(j); }).catch(() => {});
    return () => { live = false; };
  }, []);
  if (!v) return null;
  const G = lang === "he" ? GRADE_HE : GRADE_EN;
  const r = v.record?.[14];
  return (
    <section className="txh-sec txh-watch txh-dupeclock" aria-labelledby="txh-dupeclock-title">
      <h2 id="txh-dupeclock-title">{L("⏱️ שעון הדיופ", "⏱️ The dupe clock")}</h2>
      <p>{L(`הלוקים שעיתונות האופנה התחילה לכתוב עליהם, בלי שם מותג. לוק נכנס כשלפחות ${v.rules?.minOutlets ?? 2} אתרי אופנה כותבים עליו באותו שבוע. באותו בוקר נרשם כמה מודעות יש לו באליאקספרס, והרישום ננעל בביטקוין. אחרי 7 ו־14 ימים נבדק אם השוק התמלא.`, `The looks the fashion press started writing about, with no brand name. A look enters when at least ${v.rules?.minOutlets ?? 2} fashion sites write about it in the same week. That morning its AliExpress listings are recorded and sealed in Bitcoin; at 7 and 14 days we check whether the market filled.`)}</p>
      {!v.looks.length ? (
        <p className="txh-fine">{v.warmUntil && v.warmUntil > v.updated
          ? L(`עוד שקט: הזיכרון של השעון נבנה עד ${dm(v.warmUntil)}, ומאז ייכנס כל לוק חדש. ${v.looksKnown} לוקים נקראו עד עכשיו.`, `Quiet for now: the clock's memory builds until ${dm(v.warmUntil)}; from then every new look enters. ${v.looksKnown} looks read so far.`)
          : L(`הבוקר ${dm(v.updated)} עוד שקט: לוק חדש נכנס ביום שאתר אופנה שני כותב עליו. ${v.looksKnown} לוקים בזיכרון.`, `Quiet: this morning (${dm(v.updated)}) no new look was written about by two sites yet. ${v.looksKnown} looks in memory.`)}</p>
      ) : (
        <ul className="txh-dupeclock-list">
          {v.looks.slice(0, 12).map((x) => (
            <li key={`${x.d}-${x.look}`}>
              <span className="txh-dupeclock-look" dir="ltr">{x.look}</span>
              <span>{L(`ננעל ${dm(x.d)} · ${x.outlets} אתרי אופנה · ${x.base ?? "?"} מודעות באותו בוקר`, `Sealed ${dm(x.d)} · ${x.outlets} fashion sites · ${x.base ?? "?"} listings that morning`)}</span>
              <span className={x.open ? "txh-dupeclock-open" : ""}>{x.open === true ? L("השוק פתוח", "Market open") : x.open === false ? L("השוק כבר מלא", "Market already full") : ""}</span>
              <span>{G[x.g14] || G[x.g7] || L(`נבדק ב־${dm(x.due7)} וב־${dm(x.due14)}`, `Checked on ${dm(x.due7)} and ${dm(x.due14)}`)}</span>
              <Go to={`/magic?q=${encodeURIComponent(x.look)}`}>{L("לבדוק בכפתור הקסם", "Check it")}</Go>
            </li>
          ))}
        </ul>
      )}
      {r && r.mornings ? <p className="txh-fine">{L(`הרקורד אחרי 14 יום: ${r.call.filled} מתוך ${r.call.n} לוקים שהשעון תפס התמלאו, מול ${r.control.filled} מתוך ${r.control.n} בקבוצת הביקורת.`, `The 14-day record: ${r.call.filled} of ${r.call.n} looks the clock caught filled, against ${r.control.filled} of ${r.control.n} in the control.`)}</p> : null}
    </section>
  );
}
