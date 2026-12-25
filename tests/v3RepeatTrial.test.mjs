import test from "node:test";
import assert from "node:assert/strict";
import { chooseSwap, repeatTrial, trialHtml } from "../radar-v3/lib/repeatTrial.js";
import { receiptsHtml } from "../radar-v3/lib/receipts.js";

const pick = (side, item, grade = "HIT") => ({ side, item, early: side !== "rank", store: { 3: { grade } } });
const day = (n, extra = []) => ({
  opened: true, d: "2026-12-" + n,
  rows: [...["a","b","c","d","e"].map(id => pick("rank",id)), pick("radar","r"), ...extra]
});

test("one replacement at most, last repeat, no grade access or mutation", () => {
  const rank = day(10).rows.slice(0,5);
  const prev = [...rank, { item:"y" }];
  const next = { item:"x", early:true, get store() { throw Error("future"); } };
  const result = chooseSwap(prev,rank,[{item:"z",early:null},rank[0],{item:"y",early:true},next]);
  assert.deepEqual(result.map(p => p.item),["a","b","c","d","x"]);
  assert.equal(rank[4].item,"e");
  assert.deepEqual(chooseSwap([],rank,[next]),rank);
});

test("first observation is retained, repeated winners counted once, swaps can lose", () => {
  const a = day(10), b = day(11,[pick("council","x","MISS")]);
  a.rows[0].store[3].grade = "MISS";
  const s = repeatTrial([b,a],3);
  assert.deepEqual([s.rank.hits,s.rank.distinct,s.rank.firstHits,s.rank.winners],[9,5,4,5]);
  assert.deepEqual([s.swaps,s.losses,s.gains,s.trial.hits],[1,1,0,8]);
  assert.equal(repeatTrial([day(10),day(12,[pick("council","x")])],3).swaps,0);
});

test("pending days cannot supply results, but yesterday's ranking is known", () => {
  const a = day(10), b = day(11,[pick("council","x")]);
  a.rows[0].store[3].grade = "OPEN";
  b.rows[4].store[3].grade = "MISS";
  b.rows[1].store[3].grade = "UNREAD";
  const s = repeatTrial([a,b],3);
  assert.deepEqual([s.days,s.pending,s.gains,s.rank.unread,s.rank.picks],[1,1,1,1,5]);
  b.rows.at(-1).store[3].grade = "OPEN";
  assert.equal(repeatTrial([a,b],3).days,0);
});

test("earlier, same day, later and absent are separate, closed sheets stay private", () => {
  const a = day(10,[pick("radar","a")]), b = day(11,[pick("radar","b"),pick("radar","unknown")]);
  b.rows[4].item = "r";
  const closed = { opened:false, get rows() { throw Error("private"); } };
  assert.deepEqual(repeatTrial([a,b,closed],3).timing,{earlier:1,same:1,later:1,absent:1});
  assert.equal(trialHtml([closed]),"");
  assert.match(trialHtml([a,b]),/החלפה ניסיונית/);
  assert.equal(typeof receiptsHtml,"function");
});
