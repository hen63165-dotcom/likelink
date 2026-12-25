import test from "node:test";
import assert from "node:assert/strict";
import { guardFive, guardReport } from "../radar-v3/lib/paceGuard.js";
import { receiptsHtml } from "../radar-v3/lib/receipts.js";

const row = (item,base,side="rank",grade="MISS") => ({item,base,side,store:{3:{grade}}});
const day = n => ({opened:true,picks:6,early:0,d:"2026-12-"+n,rows:[
  row("a",40),row("b",20),row("c",30),row("d",45),row("e",500),row("x",70,"gated","HIT")
]});

test("selector reads only the sealed id, base and side, preserves 4 and prefers observed growth",()=>{
  const today = day(26).rows.concat(row("y",60,"council"));
  for (const p of today) Object.defineProperty(p,"store",{get(){throw Error("leak");}});
  const prev = [row("c",35),row("x",70),row("y",50)];
  const {rank,picks} = guardFive(prev,today);
  assert.deepEqual(rank.map(p=>p.item),["a","b","c","d","e"]);
  assert.deepEqual(picks.map(p=>p.item),["a","b","y","d","e"]);
});

test("keep accelerating large movers, reject duplicates and declining alternatives",()=>{
  const today = day(26).rows;
  today[4].base=310;
  const stable=guardFive([row("e",300)],today);
  assert.deepEqual(stable.picks,stable.rank);
  const noSwap=guardFive([row("x",90)],today.concat(row("a",40,"gated")));
  assert.deepEqual(noSwap.picks,noSwap.rank);
  assert.equal(guardFive([],today.slice(0,4)),null);
  assert.equal(guardFive([],[today[0],...today.slice(0,4)]),null);
});

test("fixed forward window, no use of sealed future rows, pending outcomes and gaps",()=>{
  const a=day(24), b=day(25), c=day(26), gap=day(28);
  const hidden={opened:false,get rows(){throw Error("closed");}};
  const all=[hidden,c,b,a,gap];
  const r=guardReport(all,3,true);
  assert.deepEqual([r.days,r.hits,r.baseline,r.gains,r.skipped],[1,1,0,1,1]);
  assert.equal(guardReport(all,3,false).days,1);
  assert.equal(guardReport(all,7,true).pending,1);
  c.rows[5].store[3].grade="UNREAD";
  c.rows[4].store[3].grade="HIT";
  const lost=guardReport(all,3,true);
  assert.deepEqual([lost.unread,lost.losses,lost.hits],[1,1,0]);
  assert.equal(guardReport([day(24),day(25)].map(s=>({...s,d:s.d.replace("2026-12","2027-01")})),3,true).days,0);
});

test("report renders on the static page with separate results and no changes to the book",()=>{
  const book={sheets:[day(25),day(26)]};
  const before=structuredClone(book);
  const html=receiptsHtml(book);
  assert.match(html,/PG1/);
  assert.match(html,/1\/5/);
  assert.doesNotMatch(html,/<script|NaN|undefined/);
  assert.deepEqual(book,before);
});
