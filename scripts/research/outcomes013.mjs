// Supplemental evidence only. Never edit the original ledger, ranking or primary endpoint.
import {readFileSync, readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {open} from '../../memory/lib/vault.js';
import {openAny,stateKeys} from '../catalog/radar-state.mjs';
import {raceSheetText} from '../../radar-v3/lib/race.js';
import {verifyEntry} from '../../research/lib/genesisForwardGrade.mjs';
const shift=(d,n)=>new Date(Date.parse(d)+86400000*n).toISOString().slice(0,10);
const valid=n=>Number.isSafeInteger(n)&&n>=0;
const blank=()=>({selected:0,exact:0,hits:0,recovered:0,missing:0,lateOnly:0});
export function compare(days,leader,sheets,book){
  const extra=new Map(), conflicts=new Set();
  const insert=(d,id,n)=>{
    if(!valid(n)||!id||!/^\d{4}-\d{2}-\d{2}$/.test(d))return;
    const k=d+'/'+id,old=days[d]?.o?.[id]??extra.get(k);
    if(old!=null&&old!==n)conflicts.add(k);
    else if(old==null)extra.set(k,n);
  };
  for(const s of sheets){
    if(!s.sha||s.trial||createHash('sha256').update(raceSheetText(s)).digest('hex')!==s.sha)continue;
    for(const p of s.picks){
      insert(s.d,p.id,p.base);
      for(const a of Object.values(p.at||{}))insert(a.d,p.id,a.orders);
    }
  }
  for(const k of conflicts)extra.delete(k);
  const score=(out,d,id,n)=>{
    const t=shift(d,7),v=days[t]?.o?.[id],key=t+'/'+id;
    const y=conflicts.has(key)?undefined:(v??extra.get(key));
    out.selected++;
    if(!valid(y)){
      out.missing++;
      if([1,2,3].some(k=>valid(days[shift(t,k)]?.o?.[id])))out.lateOnly++;
      return;
    }
    if(!valid(v))out.recovered++;
    out.exact++;
    if(y>=2*n)out.hits++;
  };
  const dates=Object.keys(days).sort(),historical=blank(),seen=new Set();
  for(const d of dates){
    if(!days[shift(d,7)])continue;
    const prev=days[shift(d,-7)]?.o;
    for(const [id,n] of Object.entries(days[d].o||{})){
      if(!valid(n)||n<10||prev?.[id]>0||seen.has(id))continue;
      seen.add(id);score(historical,d,id,n);
    }
  }
  // Direct secondary comparison with archived V1 leader, not the GENESIS pace replica.
  // Pair first appearances in fixed list order before checking either outcome.
  const candidate=blank(),liveLeader=blank(),used=new Set(),selected=new Set();
  let sealed=0,paired=0,pending=0,missingSheet=0,missingDay=0,shortSheets=0,belowReadFloor=0;
  const latest=dates.at(-1);
  for(const d of Object.keys(book).sort()){
    const entry=book[d];verifyEntry(entry);
    const b=entry.sheet.body;
    if(b.date!==d||b.outcomeDate!==shift(d,7))throw Error('date mismatch');
    if(b.exp013?.version!==1||sealed>=20)continue;
    sealed++;
    // Diagnostic only: the primary protocol requires at least 10 reads on BOTH
    // sides of EVERY one of 20 mornings, including mornings with no picks.
    const arms=[b.exp013.candidate,b.exp013.control];
    if(arms.some(a=>!Array.isArray(a))||arms[0].length!==arms[1].length)
      throw Error('invalid pair count');
    if(arms[0].length<10)shortSheets++;
    else if(days[b.outcomeDate]?.o && arms.some(a=>
      a.filter(p=>Number.isFinite(days[b.outcomeDate].o[p.id])).length<10))belowReadFloor++;
    if(!days[b.outcomeDate]?.o && latest>b.outcomeDate)missingDay++;
    const s=leader[d];
    if(!s?.picks?.[7]?.leader||s.d!==d){missingSheet++;continue;}
    const ids=[...new Set(s.picks[7].leader)].filter(id=>!used.has(id)&&valid(s.base?.[id])&&s.base[id]>=10);
    const list=b.exp013.candidate.filter(p=>!selected.has(p.id));
    for(const id of ids)used.add(id);
    for(const p of list)selected.add(p.id);
    const n=Math.min(ids.length,list.length);
    if(!latest||latest<b.outcomeDate){pending++;continue;}
    if(n)paired++;
    for(let i=0;i<n;i++){
      score(candidate,d,list[i].id,list[i].orders);
      score(liveLeader,d,ids[i],s.base[ids[i]]);
    }
  }
  // Bounds use all paired selections; unobserved results can go either way.
  const bounds=t=>t.selected ? [t.hits/t.selected,(t.hits+t.missing)/t.selected] : null;
  const coverage={shortSheets,belowReadFloor,missingDay,
    primaryPossibleByCount:shortSheets===0,
    observedCoverageBlockers:shortSheets+belowReadFloor+missingDay,
    primaryCoverageCurrentlyBlocked:shortSheets>0||belowReadFloor>0||missingDay>0,
    candidateRange:bounds(candidate),leaderRange:bounds(liveLeader)};
  return {coverage,status:'SECONDARY_ONLY',archiveExtra:extra.size,conflicts:conflicts.size,historical,sealed,paired,pending,missingSheet,candidate,liveLeader};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const dir='research-out/',secret=process.env.MEMORY_KEY||process.env.AUTOPILOT_SECRET;
  const days={};
  for(const name of readdirSync(dir).filter(x=>/^\d{4}-\d{2}\.enc$/.test(x)))
    Object.assign(days,open(readFileSync(dir+name),secret).days);
  if(!Object.keys(days).length)throw Error('No memory');
  const leader=JSON.parse(readFileSync('memory-state/versus.json','utf8')).days;
  const name=readdirSync(dir).includes('decisions.enc')?'decisions':'hunter';
  const state=JSON.parse(openAny(readFileSync(dir+name+'.enc'),stateKeys()).files[name+'.json']);
  const sheets=Object.values(name==='decisions'?state.sheets:state.race.sheets);
  const raw=execFileSync('gh',['release','download','product-memory','--repo',process.env.GITHUB_REPOSITORY,'--pattern','genesis-sheets.enc','--output','-'],{maxBuffer:32*1024*1024});
  const book=open(raw,secret).sheets;
  console.log('RESULT outcomes',JSON.stringify(compare(days,leader,sheets,book)));
}
