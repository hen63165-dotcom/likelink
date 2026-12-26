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

