import test from 'node:test'
import assert from 'node:assert/strict'
import { sheetOf } from '../research/lib/edgeSeal.js'
import { verifyEdgeBook, requireCheckpoints } from '../scripts/research/verify-edge-book.mjs'
const o=Object.fromEntries(Array.from({length:80},(_,i)=>[String(i),20+i]))
const days = ['2026-11-30','2026-12-01','2026-12-07','2026-12-08']
const history=Object.fromEntries(days.map(d=>[d,{o}]))
const book=Object.fromEntries(days.slice(2).map(d=>[d,sheetOf(history,d)]))
test('accept original sheets from sheetOf',()=>assert(verifyEdgeBook(book,structuredClone(book))))
for(const [label,change] of [
 ['old item',x=>x[days[2]].lists.short[0].id='swapped'],
 ['order',x=>x[days[3]].lists.random.reverse()],
 ['base',x=>x[days[2]].lists.rank[0].base++],
 ['missing day',x=>delete x[days[2]]],
 ['replacement day',x=>{x[days[0]]=sheetOf(history,days[0]);delete x[days[2]]}],
 ['bad digest',x=>x[days[3]].sha='invalid'],
 ['missing book',()=>{}]
])test('reject '+label,()=>{const x=structuredClone(book);change(x);assert.throws(()=>verifyEdgeBook(label==='missing book'?undefined:x,book))})

test('never silently reset a missing live archive',()=>assert.throws(()=>requireCheckpoints({})))
test('independent checkpoints require both published SHAs',()=>{
  const pins={'2026-12-17':{sha:'b2affa3d1a14960f74439d2d0642e7acb1976cf8d3f84057aad43fee417aacb0'},'2026-12-18':{sha:'2fce4fa9b25555e0a2db395c18a450b45dfa8312a5c323dc36fa93060e0415c8'}}
  requireCheckpoints(pins)
  pins['2026-12-17'].sha='changed'
  assert.throws(()=>requireCheckpoints(pins))
})
