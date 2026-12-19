import test from 'node:test';
import assert from 'node:assert/strict';
import {productDNA} from '../research/lib/genesisDNA.mjs';
const rows=[{id:'a',day:'2026-12-01',orders:10},{id:'a',day:'2026-12-05',orders:20},{id:'a',day:'2026-12-08',orders:30}];
test('DNA measures exact historical windows',()=>{const [d]=productDNA(rows,'2026-12-08');assert.equal(d.growth3,.5);assert.equal(d.growth7,2);assert.equal(d.consistentGrowth,true);assert.equal(d.coverage,3/8)});
test('future data cannot alter DNA',()=>assert.deepEqual(productDNA(rows,'2026-12-05'),productDNA(rows.slice(0,2),'2026-12-05')));
test('missing current observation is unknown',()=>{const [d]=productDNA(rows,'2026-12-09');assert.equal(d.orders,null);assert.equal(d.growth7,null)});
test('zero baseline does not invent growth',()=>assert.equal(productDNA([{...rows[0],orders:0},...rows.slice(1)],'2026-12-08')[0].growth7,null));
