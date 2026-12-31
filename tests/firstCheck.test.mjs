import test from 'node:test';
import assert from 'node:assert/strict';
import { readingSummary } from '../public/v2-check.js';

test('English reading keeps zero separate from unavailable, uses only reported time', () => {
  const zero = readingSummary({phrase:'טבעת',listings:0,measuredAt:'2026-01-01T14:09:00Z'},true);
  assert.match(zero,/0 similar AliExpress listings/);
  assert.match(zero,/2026-01-01 14:09 UTC/);
  assert.doesNotMatch(zero,/[א-ת]/);
  for (const measuredAt of [null,'invalid','2999-02-01T08:00:00Z']) {
    assert.equal(readingSummary({listings:null,measuredAt},true),'Measurement time unavailable');
  }
});
test('name searches describe listings for the phrase separately from orders', () => {
  assert.match(readingSummary({phrase:'running shoes',listings:12},true,true),/running shoes · 12 AliExpress listings for this name/);
  assert.match(readingSummary({phrase:'נעלי ריצה',listings:12},false,true),/נעלי ריצה · 12 מודעות באליאקספרס לשם הזה/);
});
