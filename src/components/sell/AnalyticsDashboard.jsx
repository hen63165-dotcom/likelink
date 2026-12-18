import React from "react";
import { motion } from "framer-motion";
import { Eye, MousePointerClick, TrendingUp, DollarSign, Award, ShoppingBag } from "lucide-react";
import { useI18n } from "../../lib/LangContext";
import { commercialEvidence } from "../../lib/v2/commercialAnalytics.js";

export function AnalyticsDashboard({ marketerId, products = [], analyticsRead }) {
  const { lang } = useI18n();
  const L = (he,en) => lang === "he" ? he : en;
  const a = commercialEvidence({marketerId,products,clicksRead:analyticsRead?.clicks,salesRead:analyticsRead?.sales});
  const fmt = n => Number.isInteger(n) ? n.toLocaleString(lang === "he" ? "he-IL" : "en-US") : "—";
  const date = ms => new Date(ms).toLocaleDateString(lang === "he" ? "he-IL" : "en-GB",{timeZone:"Asia/Jerusalem"});
  const period = report => report.window ? L(
    `${report.source==="snapshot"?"עותק שמור":"קריאה ממאגר האתר"} · ${date(report.window.from)}–${date(report.window.through)}`,
    `${report.source==="snapshot"?"Saved copy":"Site data read"} · ${date(report.window.from)}–${date(report.window.through)}`
  ) : L("הנתונים אינם זמינים לאימות","Data unavailable for verification");
  const stats = [
    {label:L("צפיות מוצר שנרשמו","Recorded product views"),value:fmt(a.traffic.totals?.views),icon:Eye,color:"var(--accent)"},
    {label:L("יציאות לחנות שנרשמו","Recorded store exits"),value:fmt(a.traffic.totals?.exits),icon:MousePointerClick,color:"var(--accent-2)"},
    {label:L("רישומי מכירה בסטודיו","Studio sale reports"),value:fmt(a.sales.studioRecords),icon:ShoppingBag,color:"#10b981"},
    {label:L("עמלת שותפים שהתקבלה","Settled affiliate commission"),value:L("לא אומת","Unverified"),icon:DollarSign,color:"#f59e0b"}
  ];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        {stats.map((stat,index)=>(
          <motion.div key={stat.label} initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
            transition={{delay:index*0.05}} className="surface rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{background:`${stat.color}15`,color:stat.color}}>
                <stat.icon size={16} />
              </div>
            </div>
            <p className="mono text-xl font-bold" style={{color:stat.color}}>{stat.value}</p>
            <p className="text-xs text-muted mt-1">{stat.label}</p>
          </motion.div>
        ))}
      </div>
      <div className="surface rounded-xl p-4 space-y-3">
        <h3 className="text-sm font-semibold flex items-center gap-2"><TrendingUp size={16} style={{color:"var(--accent)"}} />{L("מקור הנתונים והתקופה","Data source and period")}</h3>
        <p className="text-xs text-muted">{L("תנועה","Traffic")} · {period(a.traffic)}</p>
        <p className="text-xs text-muted">{L("רישומי מכירה","Sale reports")} · {period(a.sales)}</p>
        <p className="text-xs text-muted">{L(
          "חלון של 30 יום עד לקריאה או תאריך העותק, עבור מוצרים ששיוכם לחשבון נמצא בקטלוג. האירועים שנרשמו עשויים להיות חלקיים ואינם מספר אנשים ייחודיים. רישום מכירה בסטודיו אינו אישור הזמנה מחנות השותפים. אין נתוני עמלה ששולמה או בסיס לשיעור המרה מוכח.",
          "30 days ending at the read or copy date, for products whose ownership matches the catalog. Recorded events may be partial and are not unique visitors. Studio sale reports are not affiliate-store order confirmations. Settled commission and proven conversion rates are unavailable."
        )}</p>
        {a.traffic.unmatchedOwnerEvents>0 && <p className="text-xs text-muted">{L(
          `${fmt(a.traffic.unmatchedOwnerEvents)} אירועים נוספים עם שיוך לחשבון ללא התאמת מוצר בקטלוג הוצאו מהספירה.`,
          `${fmt(a.traffic.unmatchedOwnerEvents)} additional account-tagged events without a catalog ownership match were excluded.`
        )}</p>}
      </div>
      <div className="surface rounded-xl p-4 space-y-3">
        <h3 className="text-sm font-semibold">The Daily Edit · {L("תנועה לפי מקור מתויג","Traffic by tagged source")}</h3>
        {!a.traffic.channels.length ? (
          <p className="text-xs text-muted">{a.traffic.totals ? L("לא נמצאו אירועים עם תגית קמפיין תואמת בנתונים שנקראו.","No matching campaign-tagged events in the records read.") : L("ממתינים לנתוני תנועה שנקראו בהצלחה.","Awaiting a successful traffic read.")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start">
              <caption className="text-start text-muted mb-2">{L("שיוך לפי תגיות הקישור בלבד. אין אישור שליחה או רכישה.","Attribution by link tags only. No delivery or purchase confirmation.")}</caption>
              <thead><tr><th scope="col" className="text-start py-2">{L("מקור","Source")}</th><th scope="col" className="text-start">{L("צפיות","Views")}</th><th scope="col" className="text-start">{L("יציאות","Exits")}</th><th scope="col" className="text-start">{L("יציאה למוצר שהופיע בקישור","Exits to linked item")}</th></tr></thead>
              <tbody>{a.traffic.channels.map(c=><tr key={c.network}><th scope="row" className="font-medium text-start py-2">{c.network.replace(/_/g," ")}</th><td>{fmt(c.views)}</td><td>{fmt(c.exits)}</td><td>{fmt(c.sameProduct.exits)}</td></tr>)}</tbody>
            </table>
          </div>
        )}
      </div>
      {a.traffic.topProducts.length>0 && <div className="surface rounded-xl p-4">
        <h3 className="text-sm font-semibold flex items-center gap-2 mb-3"><Award size={16} style={{color:"#f59e0b"}} />{L("מוצרים לפי יציאות לחנות שנרשמו","Products by recorded store exits")}</h3>
        <div className="space-y-2">{a.traffic.topProducts.map(row=>{
          const p=products.find(p=>p.id===row.productId && p.marketerId===marketerId);
          return <div key={row.productId} className="flex items-center justify-between p-2 rounded-lg gap-3" style={{background:"var(--bg)"}}>
            <div className="flex items-center gap-2 flex-1 min-w-0">
              {p?.image && <img src={p.image} alt="" className="w-8 h-8 rounded-lg object-cover" />}
              <p className="text-xs font-medium truncate">{p?.title || L("מוצר","Product")}</p>
            </div>
            <p className="mono text-xs font-bold" style={{color:"var(--accent)"}}>{fmt(row.views)} {L("צפיות","views")} · {fmt(row.exits)} {L("יציאות","exits")}</p>
          </div>;
        })}</div>
      </div>}
    </div>
  );
}
