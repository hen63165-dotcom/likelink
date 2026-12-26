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

import {quickIntent,direction} from '../public/world-check.mjs';
test('quick price inputs preserve unknowns and never reinterpret invalid costs as a topic',()=>{
  assert.deepEqual(quickIntent('80 + 12 מול 120'),{kind:'compare',amount:'80',fees:'12',other:'120',expenses:''});
  assert.equal(quickIntent('80 vs 120').fees,'');
  assert.equal(quickIntent('80 + 0 מול 120').fees,'0');
  assert.equal(quickIntent('₪80,50 + 12 למכירה ב 150 - 18').expenses,'18');
  assert.equal(quickIntent('80 + 12 sell at 150 - 18').kind,'sell');
  for(const raw of ['10.005 vs 22','80 - 10 מול 100','0 vs 90','80 + 5 vs 100 - 3','USD 90 vs 100','me@example.org','https://user@aliexpress.com/item/1.html','https://aliexpress.com.example.org/','3017620422004'])
    assert.ok(['invalid','digits','link'].includes(quickIntent(raw).kind));
  const url='https://s.click.aliexpress.com/e/example?aff_id=1';
  assert.equal(quickIntent(url).url,url);
  assert.equal(quickIntent('3017620422003').kind,'barcode');
  assert.equal(quickIntent('סניקרס').kind,'topic');
});
test('small and incomplete series never count toward cross-language growth',()=>{
  assert.deepEqual(direction({en:[100,120],he:[1,400],fr:[200,198],ar:[null,30],es:[150,151]}),{eligible:3,rising:1,falling:1});
});
test('a fee range must preserve both extremes, including equality',()=>{
  const q=quickIntent('80 + 10–45 מול 120');
  assert.deepEqual([q.kind,q.best,q.worst,q.minSaving,q.maxSaving,q.limit],['range',9000,12500,-500,3000,4000]);
  assert.equal(quickIntent('80 + 0-40 vs 120').minSaving,0);
  assert.equal(quickIntent('80 + 0-2 vs 120').minSaving,3800);
  assert.equal(quickIntent('80 + 10-20 vs 70').maxSaving,-2000);
  for(const text of ['80 + 12-11 vs 120','0 + 0-3 vs 120','80 + 0-3 vs 0'])
    assert.equal(quickIntent(text).kind,'invalid');
});

test('currency conversion rounds an exact half agora up and agrees with integer cents',()=>{
  assert.equal(landed('0.07',0.56,'0','1').converted,13);
  for(let cents=1;cents<=100;cents++){
    for(let hundredths=1;hundredths<=100;hundredths++){
      const expected=Math.floor((200*cents+hundredths)/(2*hundredths));
      const r=landed((cents/100).toFixed(2),hundredths/100,'1.30','4');
      assert.equal(r.converted,expected);
      assert.equal(r.total,expected+130);
      assert.equal(r.difference,270-expected);
    }
  }
});
test('the same observation cannot support conflicting quotes',()=>{
  const code='3017620422003';
  const row={id:1,product_code:code,product:{code},date:'2026-01-08',price:5,currency:'EUR',location:{osm_address_country_code:'fr'}};
  assert.equal(reports({items:[row,row]},code,now).length,1);
  for(const change of [{price:0.5},{currency:'USD'},{product_code:'0000'},{date:'2026-01-05'}]){
    assert.equal(reports({items:[row,{...row,...change},row]},code,now).length,0);
  }
});
test('interest requires the requested article and consistent access and granularity',()=>{
  const items=Array.from({length:14},(_,i)=>({project:'en.wikipedia',timestamp:dateAt(now,15-i).replaceAll('-','')+'00',agent:'user',views:10,article:'Electric_car',access:'all-access',granularity:'daily'}));
  assert.deepEqual(weeks({items},'en',now,'Electric car'),[70,70]);
  for(const change of [{article:'Car'},{access:'desktop'},{granularity:'monthly'},{views:Number.MAX_SAFE_INTEGER}]){
    assert.equal(weeks({items:[{...items[0],...change},...items.slice(1)]},'en',now,'Electric car'),null);
  }
});
