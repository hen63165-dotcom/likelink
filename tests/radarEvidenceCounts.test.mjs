import test from 'node:test';
import assert from 'node:assert/strict';
import {evidenceOf} from '../src/lib/growth/radarEvidence.js';
const today='2027-03-01', id='123456', call={at:today,id};
function verify(rows,expected){
 const doc=evidenceOf({today,open:true,freshCalls:[call],baseline:{naive:[call],random:[call]},items:{[id]:rows}});
 for(const x of [doc.calls,doc.baseline.naive,doc.baseline.random]) assert.deepEqual(x[0].readings,expected);
}
test('missing and invalid counts are not observations',()=>{
 for(const x of [null,undefined,false,true,'',' ',[],{},-1,1.5,Infinity,NaN,2**53,'1e2']) verify([[today,x]],[]);
});
test('zero is evidence and identical readings collapse',()=>verify([[today,'0'],[today,0]],[[today,0]]));
test('disputed readings stay unknown',()=>verify([[today,3],[today,4],[today,3]],[]));
test('calendar, upper bound, inclusive 14 days and sorting',()=>verify([[today,'12'],['2027-02-29',9],['2027-02-15',3],['2027-02-14',8],['2027-03-02',20]],[['2027-02-15',3],[today,12]]));
test('open calls are still private by default',()=>assert.equal(evidenceOf({today,freshCalls:[call]}).calls.length,0));
