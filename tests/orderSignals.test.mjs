import test from 'node:test';
import assert from 'node:assert/strict';
import {orderSignals} from '../src/lib/v2/orderSignals.mjs';
const day='2026-12-27';
const p={id:'clip',marketerId:'owner',status:'approved',title:'clip',aliexpressId:'1005013053780807',orderObservation:{itemId:'1005013053780807',day,title:'clip',source:'shelf_orders',orders30d:318,weeklyRisePct:27.2}};
const read=(x,date=day)=>orderSignals({available:true,ownerId:'owner',products:[x,x]},[p],date);
test('order growth cannot supply a discount or affiliate post',()=>{
 assert.deepEqual(read(p),[{id:'clip',title:'clip',orders:318,rise:27.2}]);
});
test('stale, mismatched, removed or already selected observations stay out',()=>{
 assert.deepEqual(read(p,'2026-12-28'),[]);
 for(const patch of [{status:'removed'},{aliexpressId:'1005012766069331'},{title:'other'},{marketerId:'other'},{dailyTrendEvidence:{day}}])assert.deepEqual(read({...p,...patch}),[]);
});
