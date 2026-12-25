import test from 'node:test';
import assert from 'node:assert/strict';
import {gtin,reports,reference,landed,margin,weeks,dateAt} from '../public/world-check.mjs';
const now=Date.parse('2026-01-09T13:00:00Z');
test('check matching, recent, distinct unit reports only',()=>{
  const code='3017620422003';
  assert.ok(gtin(code));
  assert.ok(!gtin('3017620422004'));
  const row={id:1,product_code:code,product:{code},date:'2026-01-08',price:5,currency:'EUR',location:{osm_address_country_code:'fr'}};
  const items=[row,row,...[{price_per:'KILOGRAM'},{date:'2026-01-10'},{date:'2025-05-01'},{product:{code:'123'}},{duplicate_of:1}].map((r,i)=>({...row,id:i+2,...r}))];
  assert.deepEqual(reports({items},code,now).map(x=>x.id),[1]);
});
test('reject stale or inverted FX and require explicit shipping and expenses',()=>{
  const data={date:'2026-01-08',amount:1,base:'ILS',rates:{USD:0.25}};
  assert.equal(reference({...data,date:'2025-12-20'},now),null);
  assert.equal(reference({...data,base:'USD'},now),null);
  const r=reference(data,now).rates.USD;
  assert.equal(landed('5',r,'','30').difference,null);
  assert.equal(landed('5',r,'0','30').difference,1000);
  assert.equal(landed('5',r,'11,20','30').difference,-120);
  assert.equal(margin(null,'40','0'),null);
  assert.equal(margin(2000,'40',''),null);
  assert.deepEqual(margin(2000,'19','2'),{minimum:2200,profit:-300});
});
test('two complete weeks across year boundary without duplicates or other agents',()=>{
  const items=Array.from({length:14},(_,i)=>({project:'ja.wikipedia',timestamp:dateAt(now,15-i).replaceAll('-','')+'00',agent:'user',views:i+1}));
  assert.deepEqual(weeks({items},'ja',now),[28,77]);
  assert.equal(weeks({items},'en',now),null);
  assert.equal(weeks({items:[items[1],...items.slice(1)]},'ja',now),null);
  items[0].agent='spider';
  assert.equal(weeks({items},'ja',now),null);
});
