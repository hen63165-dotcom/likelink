import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseStrategy} from '../research/lib/genesisLearning.mjs';
const grade=(day,unknown=0)=>({status:'EXPERIMENTAL',outcomeDay:day,results:Object.fromEntries(['genesis','popularity','momentum'].map((n,i)=>[n,{hits:8-i*2,misses:12+i*2-unknown,unknown,total:20}]))});
const grades=Array.from({length:20},(_,i)=>grade('2026-11-'+String(i+1).padStart(2,'0')));
test('learning abstains on insufficient history',()=>assert.equal(chooseStrategy(grades.slice(0,19),'2026-12-01').selected,null));
test('learning selects experimental leader with mature evidence',()=>assert.equal(chooseStrategy(grades,'2026-12-01').selected,'genesis'));
test('future and same-day outcomes excluded',()=>assert.deepEqual(chooseStrategy([...grades,grade('2026-12-01'),grade('2026-12-02')],'2026-12-01'),chooseStrategy(grades,'2026-12-01')));
test('duplicate days rejected',()=>assert.throws(()=>chooseStrategy([...grades,grades[0]],'2026-12-01')));
test('high missingness prevents selection',()=>assert.equal(chooseStrategy(grades.map(g=>grade(g.outcomeDay,5)),'2026-12-01').selected,null));

test('missing-outcome robustness distinguishes observed and conservative leaders',()=>{
 const clean=chooseStrategy(grades,'2026-12-01');
 assert.equal(clean.missingRobustSelection,'genesis');
 assert.ok(Math.abs(clean.conservativeMargin-0.1)<1e-12);
 const uncertain=chooseStrategy(grades.map(g=>grade(g.outcomeDay,3)),'2026-12-01');
 assert.equal(uncertain.selected,'genesis');
 assert.equal(uncertain.missingRobustSelection,null);
 assert.ok(uncertain.conservativeMargin<0);
 assert.deepEqual(uncertain.bounds.popularity,{lower:0.3,upper:0.45});
 const empty=chooseStrategy([],'2026-12-01');
 assert.equal(empty.conservativeMargin,null);
 assert.equal(empty.missingRobustSelection,null);
 assert.equal(empty.bounds.genesis,null);
});
