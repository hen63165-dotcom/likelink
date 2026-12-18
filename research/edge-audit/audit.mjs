import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
export const hash = x => createHash('sha256').update(x).digest('hex')
export function add(d,n){
  assert(/^\d{4}-\d\d-\d\d$/.test(d) && new Date(d).toISOString().startsWith(d),'invalid day')
  return new Date(Date.parse(d)+86400000*n).toISOString().slice(0,10)
}
export const read = f=> JSON.parse(readFileSync(f,'utf8'))
const round=x=>Math.round(x*100)/100
const fields=(lines,re)=>{
  const all=lines.map(l=>l.match(re)).filter(Boolean)
  assert.equal(all.length,1,'missing or ambiguous log record '+re)
  return all[0].slice(1).map(Number)
}
export function snapshot(logs){
  const pins={}, decisions={}
  let prev=''
  for(const {run,job,lines} of logs){
    assert(Number.isSafeInteger(run)&&Number.isSafeInteger(job))
    const plain=lines.map(line=>{
      const [time,...parts]=line.split(' ')
      assert(time.endsWith('Z')&&Number.isFinite(Date.parse(time))&&time>prev,'log order')
      prev=time
      const body=parts.join(' ')
      const m=body.match(/^(edge|decisions) sealed (\d{4}-\d\d-\d\d): sha256 ([a-f0-9]{64})(?: \((\d+) advice lines\))?$/)
      if(m){
        const [,kind,d,sha,count]=m, dest=kind==='edge'?pins:decisions
        assert(!dest[d]&&time.slice(0,10)===d,'duplicate or late seal')
        dest[d]={sha,run,job,time,due:add(d,7),...(count?{count:+count}:{})}
      }
      if(/^(edge|decision) read back /.test(body)){
        const [,kind,d,sha]=body.match(/^(edge|decision) read back (\S+): OK, the kept sheet matches sha256 ([a-f0-9]{64})$/)||[]
        const pin=(kind==='edge'?pins:decisions)[d]
        assert(pin&&pin.sha===sha&&pin.job===job,'readback error')
        pin.logReadback=true
      }
      return body
    })
    assert.equal(fields(plain,/^edge book: (\d+) sealed mornings · .+ · kept$/)[0],Object.keys(pins).length,'missing run or dry run')
  }
  const lines=logs.at(-1).lines.map(l=>l.slice(l.indexOf(' ')+1))
  const [count,goal]=fields(lines,/^edge forward test \(edge-seal-1, decide-2\): counted mornings (\d+) of (\d+) needed .* · IN_TEST$/)
  const [days,needed,excluded]=fields(lines,/^look back \(not sealed\) edge forward test .*counted mornings (\d+) of (\d+) needed · unread mornings (\d+) /)
  const [h,n,b,m,r,k,w,l,t]=fields(lines,/^look back \(not sealed\) short (\d+)\/(\d+) .*?rank (\d+)\/(\d+) .*?random (\d+)\/(\d+) .*?mornings won (\d+) lost (\d+) tied (\d+)/)
  const [sealed,graded,advice,pending]=fields(lines,/^sealed decision proof decision-1 \(decide-3: (\d+) of 20 mornings\): (\d+) mornings graded · (\d+) decisions · (\d+) pending/)
  const [early,open]=fields(lines,/^external benchmark · radar: early (\d+) .* open (\d+) · unread 0$/)
  assert(lines.some(x=>x.startsWith('external benchmark: ')&&x.endsWith('NOT_PROVEN')))
  const cap=20*days
  assert(days===needed&&days===20&&w+l+t===days&&n<=cap&&m<=cap&&k<=cap&&h<=n&&b<=m&&r<=k&&Math.min(n,m)>=days*10)
  assert(count===0&&goal===20&&graded===0&&sealed===0&&advice===pending&&early===open)
  assert.equal(advice,Object.values(decisions).reduce((a,p)=>a+p.count,0))
  assert(Object.values(pins).every(p=>p.due>prev.slice(0,10)))
  return {asOfUTC:prev,forward:{pins,count,goal},advice:{decisions,advice,pending},externalSearch:{early,open},
    retrospective:{days,excluded,w,l,t,short:[h,n],rank:[b,m],random:[r,k],observedGapPP:round(100*(h/n-b/m)),
      ifFullLists:{capacityPerArm:cap,unobservedSlots:[cap-n,cap-m],extremeGapPP:[round(100*(h-b-(cap-m))/cap),round(100*(h+cap-n-b)/cap)],extraRankHitsToTieIfNoExtraShort:h-b}},
    claim:'HOLD',scope:'Selected main job excerpts only. Slot stress test assumes full lists, unknown overlap. Not a confidence interval.'}
}
// EXP-007 research/lib/edgeSeal.js, edge-seal-1. Accept only independently supplied trusted receipt maps.
export function sheetHash({d,lists}){
  add(d,0)
  const rows=['edge|edge-seal-1|'+d],base=new Map()
  for(const side of ['short','rank','random']){
    const picks=lists[side], ids=new Set()
    assert(Array.isArray(picks)&&picks.length<=20,'invalid list')
    for(const {id,base:b} of picks){
      assert(typeof id==='string'&&/^[A-Za-z0-9_-]+$/.test(id)&&!ids.has(id),'invalid/duplicate ID')
      assert(Number.isSafeInteger(b)&&b>=10&&(!base.has(id)||base.get(id)===b),'bad base')
      ids.add(id);base.set(id,b)
      rows.push([side,ids.size,id,b].join('|'))
    }
  }
  return hash(rows.join('\n'))
}
export function compare(a,b,y){
  assert(a.length===b.length&&a.length>0)
  const sets=[a,b].map(side=>new Set(side.map(p=>p.id)))
  let commonMissing=0
  const arms=[a,b].map((side,i)=>{
    assert.equal(sets[i].size,side.length)
    let hits=0,read=0,missingOnly=0
    for(const p of side){
      const v=Object.hasOwn(y,p.id)?y[p.id]:null
      if(v==null){
        if(!sets[1-i].has(p.id)) missingOnly++
        else if(i===0) commonMissing++
      }else{
        assert(Number.isSafeInteger(v)&&v>=0,'invalid order count')
        read++
        if(v>=2*p.base) hits++
      }
    }
    return {hits,read,missingOnly}
  })
  const diff=arms[0].hits-arms[1].hits
  return {arms,commonMissing,lowerHits:diff-arms[1].missingOnly,upperHits:diff+arms[0].missingOnly}
}
export function inspect(book,pins,byDay,asOf){
  add(asOf,0)
  const days=Object.keys(pins).sort()
  assert(days.length>0)
  assert.deepEqual(Object.keys(book).sort(),days,'sheet/receipt mismatch')
  return days.map(d=>{
    const s=book[d], pin=pins[d], due=add(d,7)
    assert(s.d===d&&pin.time?.startsWith(d+'T')&&Number.isFinite(Date.parse(pin.time))&&pin.time.endsWith('Z')&&d<=asOf,'date mismatch')
    assert(s.sha===pin.sha&&sheetHash(s)===pin.sha,'fingerprint mismatch')
    const {short,rank}=s.lists
    if(short.length!==20||rank.length!==20) return {d,due,state:'INCOMPLETE_LIST'}
    if(due>asOf) return {d,due,state:'PENDING'}
    const pair=compare(short,rank,byDay[due]?.o??{})
    return {d,due,state:pair.arms.every(x=>x.read>=10)?'COUNTABLE':'UNREAD',...pair}
  })
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [book,pins,byDay,asOf]=process.argv.slice(2)
  console.log(JSON.stringify(book?inspect(read(book).sheets,read(pins),read(byDay),asOf):snapshot(read(new URL('./evidence/logs.json',import.meta.url))),null,2))
}
