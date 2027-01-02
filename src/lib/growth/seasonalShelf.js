// Shopping evidence only. A matching search is never evidence of sales growth.
import { isNonProductListing } from "./openListEligibility.js";
const reject = /שמלת שינה|חגורת|תחפושת|נעל בובה|שרוכי נעל|סרטי נעל|רצועות נעל|גרביים|קרמפון|מדרס|כריות צמר|חיות מחמד|כלב|חתול|גור(?:ים)?\s|מדבק|לתיקון|תיקון נעל|כביסה|לניקוי|אביזר|מחזיק מפתחות|צעצוע|לבוב|חלקי חילוף|שרוך לנעל|מחבר תכשיט|סוגר שרשרת|להכנת|חיקוי|רפליק|כיסוי למצלמ|תושבת למצלמ|רצועה לשעון|סקסי|\b(?:dog|cat|pet|puppy|kitten|doll|repair|cover|replacement|accessories|sticker|replica|imitation|fake|keychain|patch|cleaner|laundry|charm only|DIY|insole|strap only)\b/iu;
export const shelfStyles = [
  ["ankle boots","מגפוני קרסול","מגפונים וג׳ינס ישר משאירים את קו הקרסול נקי. אם את לובשת גרב עבה, השווי את אורך כף הרגל לטבלת המידות.",/מגפ|boots?/i,/קרסול|מגפוני|ankle/i],
  ["crewneck sweater","סריג צווארון עגול","עם צווארון לבן שמציץ מתחת לסריג וג׳ינס כהה, את מסודרת לבוקר קריר.",/סריג|סוודר|סוודרים|sweater/i,/צווארון עגול|crew[ -]?neck|round neck/i],
  ["hooded coat","מעיל עם כובע","לשכבה מעל סריג, בדקי את רוחב המעיל בחזה ואת אורך השרוול.",/מעיל|ג׳קט|ג'קט|coat|jacket/i,/כובע|קפוצ|hood/i],
  ["sneakers","סניקרס נמוכות","עם מכנסיים רחבים כדאי לבדוק את גובה הסוליה מול אורך המכפלת.",/סניקרס|sneakers/i,/נמוכ|low[ -]?top/i],
  ["flared leggings","טייץ מתרחב","הגזרה מתרחבת למטה. נסי עם סווטשירט קצר וסניקרס, ובדקי את אורך הרגל הפנימית.",/טייץ|leggings/i,/מתרחב|פדלפון|flare/i],
  ["woven bag","תיק קלוע","הקליעה מוסיפה מרקם גם ללוק פשוט של חולצה לבנה וג׳ינס. בדקי את רוחב הפתח.",/תיק |bag\b/i,/קלוע|ארוג|woven|braided/i],
  ["ballet flats","נעלי בלרינה","עם ג׳ינס באורך הקרסול רואים את כל הנעל. בדקי גם את רוחב החלק הקדמי.",/נעל|flats/i,/בלרינה|בלט|ballet|ballerina/i],
  ["midi dress","שמלת מידי","למראה יומיומי נסי עם סניקרס. השווי את האורך לשמלה שיש לך בבית.",/שמל|dress/i,/מידי|midi/i],
  ["heart necklace","שרשרת עם תליון לב","פתח עגול או מחשוף וי ישאירו מקום לתליון. בדקי את אורך השרשרת.",/שרשרת|necklace/i,/(?:^|\s)לב(?:\s|$|,)|heart/i],
  ["shoulder bag","תיק כתף","לפני ההזמנה מדדי את הטלפון והארנק מול גודל התא הפנימי.",/תיק |bag\b/i,/כתף|shoulder/i],
  ["hair dryer","מייבש שיער","בדקי שהמתח והתקע מתאימים לישראל ואילו ראשים כלולים בדגם שבחרת.",/מייבש שיער|hair dryer/i],
  ["security camera","מצלמת אבטחה","בדקי כמה מצלמות כלולות במחיר, אם יש אחסון מקומי ואם נדרש מנוי.",/מצלמ|camera/i,/אבטחה|מעקב|security|surveillance/i],
  ["yoga set","סט יוגה","בדקי אם המחיר הוא לסט המלא ואילו מידות אפשר לבחור לכל חלק.",/יוגה|yoga/i,/סט |חליפת|set\b/i],
  ["wide sweatpants","מכנסי טרנינג רחבים","לגזרה רחבה נסי גופייה צמודה וג׳קט פתוח. בדקי את היקף המותניים.",/טרנינג|sweatpants|joggers/i,/רחב|wide/i],
  ["platform slippers","כפכפי פלטפורמה","בדקי את גובה הסוליה ואת טבלת המידות לפני שבוחרים צבע.",/כפכפ|נעלי בית|slipper/i,/פלטפורמה|platform/i],
  ["quilted shoulder bag","תיק כתף מרופד","עם חולצה חלקה התפרים בולטים. שווה לבדוק את אורך הרצועה.",/תיק |bag\b/i,/כתף|shoulder/i,/מרופד|quilted|קווילט/i],
  ["flap shoulder bag","תיק כתף עם דש","בדקי איך נסגר הדש ומה רוחב הפתח כשהתיק פתוח.",/תיק |bag\b/i,/כתף|shoulder/i,/(\s|^)דש(\s|$|,)|\bflap\b/i],
  ["white wristwatch with turquoise dial","שעון לבן וטורקיז","בדקי את צבע הלוח והרצועה בתמונה של הדגם שבחרת.",/שעון|watch/i,/לבן|white/i,/טורקיז|turquoise/i],
  ["lace-up boots","מגפוני שרוכים","עם חצאית מידי או ג׳ינס מקופל. בדקי אם יש רוכסן צד לנעילה קלה.",/מגפ|boots/i,/שרוכ|lace[- ]up/i],
  ["cropped hoodie","קפוצ׳ון קצר","עם ג׳ינס בגזרה ישרה או מעל טייץ. בדקי את אורך החולצה בטבלת המידות.",/קפוצ|hoodie/i,/קצרה|קרופ|cropped/i],
  ["bracelet","צמיד","למראה עדין נסי ליד שעון. בדקי את היקף היד מול אורך הצמיד כולל הסוגר.",/צמיד|bracelet/i],
  ["women snow boots","מגפי חורף מרופדים לנשים","אם את נועלת עם גרביים עבים כדאי לבדוק את האורך הפנימי של המגף, במיוחד בדגמים עם בטנה.",/מגפ|boots/i,/חורף|שלג|snow/i,/לנשים|נשים|women/i,/בטנ[הת]|פרוו|פליז|מרופד|lined|fleece/i],
  ["kids mary jane shoes","נעלי בובה לילדות","בדקי את אורך הרגל בסנטימטרים ואת סוג הסגירה לפני בחירת המידה.",/ילד|תינוק|kids|girl/i,/נעלי בובה|מרי ג|mary jane/i],
  ["black canvas sneakers women","סניקרס קנבס שחורות","נסי עם מכנסיים בהירים בגזרה רחבה. בדקי אם הצבע הנבחר כולל סוליה לבנה.",/סניקרס|sneakers/i,/קנבס|canvas/i,/שחור|black/i,/נמוכ|low[ -]?top/i],
  ["red dress","שמלה בגוני אדום","ליציאה בערב נסי עם תיק קטן ונעליים בגוון ניטרלי. בחרי את הגוון המדויק אצל המוכר.",/^שמלת? |^שמלה |dress/i,/אדומ|אדום|red /i],
  ["suede bag","תיק במראה זמש","טקסטורה רכה לצד ג׳ינס וחולצה חלקה. בדקי מה הרכב החומר לפני ההזמנה.",/^תיק |bag/i,/זמש|suede/i],
  ["oversized coat","מעיל בגזרה רחבה","אם את אוהבת שכבות, השווי את רוחב החזה למעיל שנוח לך מעל סריג.",/מעיל|coat/i,/אוברסייז|גזרה רחבה|oversized/i],
];

export function pressPlan(feed,now){
  const supported=new Set(shelfStyles.map(x=>x[0]));
  const result=new Map();
  for(const row of Array.isArray(feed?.looks)?feed.looks:[]){
    const days=(now-Date.parse(row?.d))/86400000;
    const q=String(row?.look||"").replace(/^sported /,"").toLowerCase();
    if(days>=0&&days<7&&Number.isSafeInteger(row?.outlets)&&row.outlets>=2&&supported.has(q)&&!result.has(q))
      result.set(q,{query:q,outlets:row.outlets,d:row.d});
  }
  return [...result.values()].sort((a,b)=>b.outlets-a.outlets||b.d.localeCompare(a.d)).slice(0,3);
}

export function seasonalPlan(now) {
  const month=Number(new Intl.DateTimeFormat("en",{month:"numeric",timeZone:"Asia/Jerusalem"}).format(now));
  const i=month%12;
  const season=Math.floor(i/3);
  const pools=[[0,1,2,14,19],[6,7,3,22,12],[7,5,8,12,20],[1,3,4,19,6]];
  const pool=pools[season];
  const daily=[3,4,8,9,11,12,13,20,22,5].filter(x=>!pool.includes(x));
  const day=Math.floor(now/86400000);
  const first=pool[day%pool.length];
  return {season,queries:[first,pool[(day+1)%pool.length],daily[day%daily.length]].map(k=>shelfStyles[k][0])};
}

export function shelfRows(items,now,query="") {
  const rows=[];
  const seen=new Set();
  for(const x of Array.isArray(items)?items:[]) {
    const age=now-Date.parse(x?.checkedAt);
    if(!(age>=0&&age<36*3600000) || !/^\d{6,20}$/.test(x.id) || seen.has(x.id) ||
      !/^https:\/\/s\.click\.aliexpress\.com\/[es]\/[\w-]{4,2000}$/.test(x.buy) ||
      !/^https:\/\/(?:[a-z0-9-]+\.)*(?:alicdn|aliexpress-media|aliexpress)\.com\//i.test(x.image) ||
      !Number.isSafeInteger(x.orders)||x.orders<50 || !Number.isFinite(x.rating)||x.rating<95||x.rating>100 ||
      x.currency!=="ILS" || !Number.isFinite(x.price)||x.price<2||x.price>180 ||
      typeof x.storeTitle!=="string"||reject.test(x.storeTitle))continue;
    const style=shelfStyles.find(([q,,, ...match])=>(!query||q===query.toLowerCase()) && match.every(re=>re.test(x.storeTitle)));
    if(!style) continue;
    seen.add(x.id);
    const detail=style[0]==="shoulder bag" && /bird|swallow|ציפור/i.test(x.storeTitle) ? ["Shoulder bag with bird detail","תיק כתף בעיטור ציפורים","העיטור בחזית בולט במיוחד עם מעיל חלק. בדקי שהטלפון והארנק נכנסים לתא הפנימי."] : null;
    rows.push({...x,style:detail||style,reviews:Number.isSafeInteger(x.reviews)&&x.reviews>0?x.reviews:null});
  }
  return rows.sort((a,b)=>(b.weekPct||0)-(a.weekPct||0)||a.price-b.price||b.rating-a.rating||b.orders-a.orders);
}
export function risingRows(feed,now){
  if(!Array.isArray(feed?.open)||feed.at?.slice?.(0,10)!==feed.d)return [];
  return shelfRows(feed.open.filter(x=>!isNonProductListing(x)&&Number.isFinite(x?.weekPct)&&x.weekPct>=10).map(x=>({
    id:x.id,buy:x.link,image:x.image,storeTitle:x.title,price:x.price,currency:"ILS",
    rating:x.rate,orders:x.orders,weekPct:x.weekPct,checkedAt:feed.at
  })),now);
}
