import test from 'node:test';
import assert from 'node:assert/strict';
import { headroom } from '../src/components/discover/headroom.js';

test('zero costs must be explicit, no implicit free shipping', () => {
  for (const v of [null, undefined, '', ' ', '-1', '1e3', '1,000', '0.001', '10₪', '9999999999', 0]) {
    assert.equal(headroom('100', '70', v), null);
  }
  assert.equal(headroom('0','20','0'), null);
  assert.equal(headroom('10','0','0'), null);
  assert.deepEqual(headroom('100','70','0'), {total:7000,left:3000});
});
test('fees can reverse a decision, exact at boundary', () => {
  assert.deepEqual(headroom('0.30','0,10','0.20'), {total:30,left:0});
  assert.deepEqual(headroom('100','90','10.01'), {total:10001,left:-1});
});
