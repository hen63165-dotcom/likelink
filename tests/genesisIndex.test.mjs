import test from 'node:test';
import assert from 'node:assert/strict';
import {indexedRank} from '../research/lib/genesisIndex.mjs';
import {shadowRank} from '../research/lib/genesisShadow.mjs';
test('indexed rankings match reference across sparse dates and conflicts',()=>{
 const rows=[];
 for(let d=1;d<=15;d++) for(let i=0;i<20;i++) if((d+i)%3) rows.push({id:String(i),day:'2026-12-'+String(d).padStart(2,'0'),orders:d*i});
 rows.push({...rows[5],orders:999});
 const dates=['2026-12-04','2026-12-08','2026-12-15'];
 for(const r of indexedRank(rows,dates,10)){
 const expected=shadowRank(rows,r.cutoff,10);
 for(const key of ['genesis','popularity','momentum','candidateCount']) assert.deepEqual(r[key],expected[key]);
 }
});
