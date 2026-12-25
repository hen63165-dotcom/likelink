import React, { useState } from "react";
import { checkout } from "../../lib/growth/dealTiming.js";

const ils = n => "₪" + (n / 100).toFixed(2);

export function DealCost({ L, price, median }) {
  const [asking,setAsking]=useState("");
  const [fees,setFees]=useState("");
  const [local,setLocal]=useState("");
  const result=checkout(price ?? asking,local.trim() || median,fees);
  const benchmark=local.trim() ? L("המחיר המקומי","the local total") : L("חציון המודעות","the listing median");
  const field=(label,value,set)=>(
    <label>{label}
      <input value={value} inputMode="decimal" autoComplete="off" maxLength={10} dir="ltr"
        onChange={event=>set(event.target.value)} />
    </label>
  );
  return <details className="ll-final-price">
    <summary>{L("כמה יעלה עד הבית?","What’s the delivered price?")}</summary>
    <div className="ll-cost-fields">
      {price==null ? field(L("מחיר המוצר בש״ח","Item price in ₪"),asking,setAsking) : null}
      {field(L("משלוח, מסים ועמלות בש״ח","Delivery, taxes and fees in ₪"),fees,setFees)}
      {field(median ? L("מחיר סופי בארץ בש״ח (רשות)","Local total in ₪ (optional)") : L("מחיר סופי בארץ בש״ח","Local total in ₪"),local,setLocal)}
    </div>
    <p>{L("בדקו בקופה את הדגם, המשלוח ומועד ההגעה. אם אין תוספות הזינו 0.", "Check the variant, shipping and arrival date at checkout. Enter 0 if there are no extras.")}</p>
    <output aria-live="polite">{!result ?
      L("הזינו שני מחירים חיוביים, עד שתי ספרות אחרי הנקודה.", "Enter two positive prices with up to two decimals.") :
      result.total===null ? fees.trim() ?
        L("בדקו את סכום התוספות.", "Check your extra costs.") :
        result.breakEvenExtra>0 ?
          L(`בתוספת ${ils(result.breakEvenExtra)} המחיר ישתווה למחיר ההשוואה.`,`An extra ${ils(result.breakEvenExtra)} brings the cost to the comparison price.`) :
          L("כבר לפני משלוח אין יתרון במחיר.", "No price advantage even before shipping.") :
        L(`סה״כ ${ils(result.total)} · ${result.difference===0?"זהה למחיר ההשוואה":ils(Math.abs(result.difference))+(result.difference>0?" פחות":" יותר")}`,
          `Total ${ils(result.total)} · ${result.difference===0?"same price":ils(Math.abs(result.difference))+(result.difference>0?" less":" more")}`)}</output>
    {result && <p>{L(`בהשוואה ל${benchmark}.`,`Compared with ${benchmark}.`)}
      {!local.trim() && L(" החציון אינו כולל בהכרח משלוח ומסים. אפשר להזין מחיר מקומי במקום החציון.", " The median may exclude shipping and tax. Enter a local total to replace it.")}</p>}
  </details>;
}
