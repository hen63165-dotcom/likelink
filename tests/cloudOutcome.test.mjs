import test from 'node:test';
import assert from 'node:assert/strict';
import verify from '../scripts/verify-cloud.cjs';

function check(mode, data) {
  const errors = [], warnings = [];
  verify(mode, data, {
    info() {}, warning: m => warnings.push(m),
    error: m => errors.push(m), setFailed: m => errors.push(m)
  });
  return { errors, warnings };
}
const light = jobs => check('light', { ok:true, cron:'light', due:{ok:true, ran:[]}, autonomousJobs:jobs });

test('a successful HTTP envelope cannot hide a failed job or a missing result', () => {
  for (const jobs of [null, {}, [null], [{id:'discovery-sweep',ok:false,failures:202}],
    [{id:'sweep',ok:true,summaryWriteError:'private'}], [{id:'sweep',ok:true,failures:1}]]) {
    const result = light(jobs);
    assert.ok(result.errors.length);
    assert.ok(!JSON.stringify(result).includes('private'));
  }
  assert.deepEqual(light([]).errors, []);
  assert.equal(light([{id:'test',ok:false,skipped:'time_budget',deferred:true}]).warnings.length,1);
  assert.deepEqual(light([{id:'test',ok:false,skipped:'cooldown'}]).errors,[]);
});
test('daily suppression does not mask a queue failure', () => {
  const daily = {ok:true, cron:'daily', daily:{skipped:'already_ran'}, ran:[]};
  assert.deepEqual(check('daily', daily).errors,[]);
  assert.ok(check('daily', {...daily,ran:[{ok:false}]}).errors.length);
  assert.ok(check('daily', {...daily,daily:null}).errors.length);
});
test('price coverage counts measurements separately from attempts', () => {
  const results = [{ok:true,live:1},{ok:false,reason:'no_item_number'}];
  const run = (rows,selected=rows.length) => check('price-watch',{ok:true,checked:rows.length,results:rows,selected});
  assert.equal(run(results).warnings.length,1);
  assert.deepEqual(run(results).errors,[]);
  for (const rows of [[],results.slice(1),[{ok:true,live:0}]]) assert.ok(run(rows).errors.length);
  assert.ok(run(results,3).errors.length);
});

const item = i => ({id:'row'+i, affiliateUrl:'https://www.aliexpress.com/item/'+(1005000000000000+i)+'.html', status:'approved', price:1});
const short = i => ({...item(i), affiliateUrl:'https://s.click.aliexpress.com/e/example'});
const env = {ALIEXPRESS_APP_KEY:'test',ALIEXPRESS_APP_SECRET:'test',ALIEXPRESS_TRACKING_ID:'test'};
function provider(calls) {
  return async (url, opts) => {
    if (opts.redirect === 'manual') {
      calls.push('link');
      return new Response('');
    }
    const ids = new URLSearchParams(opts.body).get('product_ids').split(',');
    calls.push(ids);
    const product = ids.map(product_id => ({product_id,target_sale_price:'2',target_sale_price_currency:'ILS'}));
    return Response.json({aliexpress_affiliate_productdetail_get_response:{resp_result:{resp_code:200,result:{products:{product}}}}});
  };
}
test('one lookup per repeated link, daily rotation in unused batch slots only',async () => {
  const {officialStorePrices} = await import('../api/price-watch.mjs');
  for (let day=0;day<2;day++) {
    const calls=[];
    const pool=[...Array.from({length:19},(_,i)=>item(i)),short(20),short(21)];
    const reserve=[item(0),{...item(33),aliexpressId:'1005000000000999'},item(99),item(100)];
    const map=await officialStorePrices(pool,{reserve,env,fetchImpl:provider(calls),now:day*86400000});
    assert.equal(calls.length,2);
    assert.equal(calls[1].length,20);
    assert.equal(map.get('row20').reason,'no_item_number');
    assert.equal(map.get('row'+(99+day)).price,2);
    assert.equal(map.size,22);
  }
});
test('backfilled price drops update history without notification or flash',async t => {
  const products = [...Array.from({length:28},(_,i)=>item(i)),...Array.from({length:22},(_,i)=>short(i+28)),
    ...Array.from({length:22},(_,i)=>({...item(i+50),price:100}))];
  const writes={},calls=[];
  const vars = {...env, VITE_SUPABASE_URL:'https://db.invalid',SUPABASE_SERVICE_ROLE_KEY:'fake',PRICE_WATCH_SECRET:'test'};
  for (const [k,v] of Object.entries(vars)) {
    const old=process.env[k];
    t.after(()=>{ if(old===undefined) delete process.env[k]; else process.env[k]=old; });
    process.env[k]=v;
  }
  t.mock.method(globalThis,'fetch',async (url,opts)=>{
    if (!url.startsWith('https://db.invalid/')) return provider(calls)(url,opts);
    if (opts.method==='POST') {
      const {key,value}=JSON.parse(opts.body);
      writes[key]=JSON.parse(value);
      return new Response('');
    }
    return Response.json(url.includes('products')?[{value:JSON.stringify(products)}]:[]);
  });
  const {default:handler}=await import('../api/price-watch.mjs?isolated');
  let result;
  await handler({method:'GET',headers:{authorization:'Bearer test'}},{status(){},setHeader(){},json(x){result=x;}});
  assert.equal(result.measured,40);
  assert.equal(result.historyOnly,12);
  assert.equal(result.checked,62);
  assert.equal(result.newNotifications,0);
  assert.equal(result.flashPosted,0);
  assert.equal(Object.keys(writes['marketplace:pricehistory']).length,40);
  assert.deepEqual(writes['marketplace:pricedrop_announced'],{});
  assert.equal(calls.length,3);
});
