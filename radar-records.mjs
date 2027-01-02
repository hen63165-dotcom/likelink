// Run in modern browsers or Node 20+. No network, tracking, or dependencies.
// The SHA-256 covers the selection text only. We recompute grades separately.
const DAY = 86400000;
const TARGET = Object.freeze({3:10,7:100,14:50});
const METHODS = ["radar","rank","chance"];
const dateOK = d => typeof d==="string" && /^\d{4}-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
const gap = (a,b) => (Date.parse(a)-Date.parse(b))/DAY;
function requireValid(value) {
  if (!value) throw new Error("Inconsistent radar record");
}
async function digest(text) {
  const bytes = await globalThis.crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), x=>x.toString(16).padStart(2,"0")).join("");
}

function grade(g, selected, horizon, base, asOf) {
  const measured = g?.grade==="HIT" || g?.grade==="MISS";
  if (!measured) {
    requireValid(g && g.orders===undefined && g.read===undefined);
    requireValid(g.grade===(gap(asOf,selected)>horizon+3 ? "UNREAD" : "OPEN"));
    return {status:g.grade,observed_on:null,orders:null};
  }
  requireValid(dateOK(g.read) && g.read<=asOf && gap(g.read,selected)>=horizon);
  requireValid(Number.isSafeInteger(g.orders) && g.orders>=0);
  const hit = BigInt(g.orders)*100n >= BigInt(base)*BigInt(100+TARGET[horizon]);
  requireValid(g.grade===(hit?"HIT":"MISS"));
  return {status:g.grade,observed_on:g.read,orders:g.orders};
}

async function readSheet(sheet,asOf,hash,methods) {
  const {d,opens,sha256,text,rows} = sheet;
  requireValid(dateOK(d) && dateOK(opens) && gap(opens,d)===7 && opens<=asOf);
  requireValid(typeof text==="string" && /^[a-f0-9]{64}$/.test(sha256) && await hash(text)===sha256);
  const [header,...all]=text.split("\n");
  requireValid(header==="race|"+d+"|v2" && Array.isArray(rows) && all.length===rows.length && rows.length===sheet.picks);
  const records=[], seen=new Set();
  const signed=all.filter(line=>methods.includes(line.split("|",1)[0]));
  let i=0;
  for (const p of rows) {
    if (!methods.includes(p.side)) continue;
    requireValid(typeof p.item==="string" && /^\d{6,20}$/.test(p.item) && Number.isSafeInteger(p.base) && p.base>0);
    requireValid([true,false,null].includes(p.early));
    const key=[d,p.side,p.item].join(":");
    requireValid(!seen.has(key));
    seen.add(key);
    const flag=p.early===null?"unread":p.early?"early":"not";
    requireValid(signed[i++] === [p.side,p.item,p.base,flag].join("|"));
    for (const h of [3,7,14]) {
      records.push({
        id:key+":"+h, selected_on:d, method:p.side, listing_id:p.item, early:p.early,
        base_orders:p.base, horizon_days:h, target_pct:TARGET[h],
        ...grade(p.store?.[h],d,h,p.base,asOf),
        selection_sha256:sha256, source:"https://likelink.ai/early#sheet-"+d,
      });
    }
  }
  requireValid(i===signed.length);
  return records;
}

export async function buildRecords(book,hash=digest) {
  return collect(book,hash,METHODS);
}

// Opt in separately. Never mix experimental selections into the v1 benchmark.
export async function buildCoverage(book) {
  const methods=[...METHODS,"gated","council","creators"];
  const data=await collect(book,digest,methods);
  if(data.withheld_sheets || !data.checked_sheets) throw Error("incomplete_checks");
  const unique=rows=>new Set(rows.map(r=>r.listing_id)).size;
  const core=unique(data.records.filter(r=>METHODS.includes(r.method)));
  const listings=unique(data.records);
  return {
    version:"likelink-coverage/1",as_of:data.as_of,metric:data.metric,source:data.source,
    terms:"https://likelink.ai/legal/acceptable-use",commercial_license_included:false,
    checked_sheets:data.checked_sheets,listings,additional_listings:listings-core,
    methods:methods.map(method=>{
      const rows=data.records.filter(r=>r.method===method);
      return {method,listings:unique(rows),picks:rows.length/3};
    }),
    records:data.records
  };
}

async function collect(book,hash,methods) {
  requireValid(book?.kind==="likelink-early-receipts/1" && dateOK(book.generatedAt) && Array.isArray(book.sheets));
  requireValid(book.rule?.revealDays===7 && [3,7,14].every(h=>book.rule.storeLines?.[h]===TARGET[h]));
  const dates=new Set(), records=[];
  let checked=0, withheld=0;
  for (const s of book.sheets) {
    requireValid(typeof s.opened==="boolean" && dateOK(s.d) && s.d<=book.generatedAt && !dates.has(s.d));
    dates.add(s.d);
    if (!s.opened) continue;
    try {
      const batch=await readSheet(s,book.generatedAt,hash,methods);
      records.push(...batch);
      checked++;
    } catch { withheld++; } // never publish even a partial sheet on mismatch
  }
  records.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  return {
    version:"likelink-radar/1", as_of:book.generatedAt, source:"https://likelink.ai/early.json",
    schema:"https://likelink.ai/radar-records.schema.json", metric:"aliexpress_orders_trailing_30_days",
    checked_sheets:checked, withheld_sheets:withheld, records
  };
}

export function freshness(asOf, now=new Date()) {
  if (!dateOK(asOf)) return "unknown";
  const age=gap(now.toISOString().slice(0,10),asOf);
  return age<0 ? "future" : age>1 ? "stale" : "recent";
}

export function recordsCsv(data) {
  const fields = ["id","selected_on","method","listing_id","early","base_orders","horizon_days","target_pct","status","observed_on","orders","selection_sha256","source"];
  const quote = x => '"'+String(x??"").replaceAll('"','""')+'"';
  return [fields.join(","),...data.records.map(r=>fields.map(k=>quote(r[k])).join(","))].join("\r\n")+"\r\n";
}
