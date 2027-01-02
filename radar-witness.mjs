// Run offline against independently obtained job excerpts. Caller-provided
// timestamps are evidence to inspect, never a trusted signing authority.
import {compactBook} from "./radar-history.mjs";
import {buildRecords} from "./radar-records.mjs";

const utc = s => typeof s === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/.test(s) &&
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,19) === s.slice(0,19);
const validId = s => typeof s === "string" && /^[1-9]\d{0,19}$/.test(s);
export async function witness(input, jobs, from, to) {
  const book = compactBook(input), data = await buildRecords(book);
  const index = new Map(book.sheets.map(s=>[s.d,s]));
  if(data.withheld_sheets || index.size !== book.sheets.length || book.sheets.some(s=>s.d>book.generatedAt))
    throw Error("invalid_archive");
  if(!utc(from+"T00:00:00Z") || !utc(to+"T00:00:00Z") || from>to || to>book.generatedAt ||
     Date.parse(to)-Date.parse(from)>=100*86400000) throw Error("invalid_window");
  const seen = new Set(), seals = new Map();
  for(const {run,job,start,end,seals:lines} of jobs){
    if(!validId(run)||!validId(job)||seen.has(job)||!utc(start)||!utc(end)||Date.parse(start)>Date.parse(end)||!Array.isArray(lines))
      throw Error("invalid_job");
    seen.add(job);
    for (const {day,at,sha256} of lines) {
      if(!utc(at)||day!==at.slice(0,10)||Date.parse(at)<Date.parse(start)||Date.parse(at)>=Date.parse(end)+1000||
         !/^[a-f0-9]{64}$/.test(sha256)) throw Error("invalid_seal_time_or_digest");
      if(!seals.has(day)) seals.set(day,[]);
      seals.get(day).push({at,sha256,source:"https://github.com/hen63165-dotcom/likelink/actions/runs/"+run+"/job/"+job});
    }
  }
  const days = [];
  for(let time=Date.parse(from);time<=Date.parse(to);time+=86400000){
    const day = new Date(time).toISOString().slice(0,10), sheet=index.get(day), logs=seals.get(day)||[];
    const state = !sheet?"missing_sheet":!logs.length?"missing_log":
      logs.some(x=>x.sha256!==sheet.sha256)?"conflict":sheet.opened?"revealed_match":"sealed_match";
    days.push({day,state,logs});
  }
  const totals = {};
  for(const {state} of days) totals[state]=(totals[state]||0)+1;
  return {version:"likelink-witness/1",as_of:book.generatedAt,from,to,expected:days.length,totals,
    scope:"Publisher log consistency only. No independent timestamp, forecast accuracy, sales or adoption claim.",days};
}
