import test from 'node:test';
import assert from 'node:assert/strict';
import {frames} from '../src/components/discover/editCollage.mjs';
for(let n=1;n<=5;n++) test('edit gallery nonoverlapping photo slots '+n,()=>{
  const boxes=frames(n);
  assert.equal(boxes.length,n);
  boxes.forEach(([x,y,w,h],i)=>{
    assert.ok(x>=20&&y>=20&&x+w<=1060.001&&y+h<=1280);
    for(const [a,b,c,d] of boxes.slice(0,i))assert.ok(x>=a+c||y>=b+d);
  });
});
test('reject missing or excess photos',()=>{for(const n of [0,6,1.5])assert.throws(()=>frames(n))});
