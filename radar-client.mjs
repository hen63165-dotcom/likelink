// Public read-only client. Missing transport can fall back to the original
// public record. A malformed or contradictory export never becomes "missing".
import { buildRecords, freshness } from "./radar-records.mjs";
const MIRROR="https://hen63165-dotcom.github.io/likelink/radar/";
const SITE="https://likelink.ai/early.json";
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const unavailable=Symbol("transport");
async function get(fetcher,url) {
  let res;
  try {
    res=await fetcher(url,{credentials:"omit",referrerPolicy:"no-referrer",
      cache:"no-store",signal:AbortSignal.timeout(6500)});
  } catch { return unavailable; }
  if (!res.ok) {
    if ([404,408,429].includes(res.status) || res.status>=500) return unavailable;
    throw Error("HTTP "+res.status);
  }
  return res.json();
}

export async function loadRadar({includeBook=false,fetcher=globalThis.fetch, sleep=wait, now=new Date()}={}) {
  const exportUrl="https://hen63165-dotcom.github.io/likelink/radar/radar-records.json";
  let [book,file]=await Promise.all([get(fetcher,SITE),get(fetcher,exportUrl)]);
  if (book===unavailable || file===unavailable) {
    await sleep(800);
    [book,file]=await Promise.all([
      book===unavailable?get(fetcher,MIRROR+"early.json"):book,
      file===unavailable?get(fetcher,exportUrl):file
    ]);
  }
  if (book===unavailable) throw Error("source_unavailable");
  const data=await buildRecords(book);
  if (file!==unavailable && JSON.stringify(file)!==JSON.stringify(data)) throw Error("snapshot_mismatch");
  const age=freshness(data.as_of,now);
  const mode=file===unavailable?"source_only":"compared";
  // Consumers get a separate explicit ingestion decision even on partial data.
  return {data,mode,age,...(includeBook ? {book} : {}),ready:age==="recent" && data.checked_sheets>0 &&
    data.withheld_sheets===0 && data.records.length>0};
}
