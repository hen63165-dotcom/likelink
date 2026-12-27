import test from 'node:test';
import assert from 'node:assert/strict';
import {listingCards,searchWords} from '../src/components/discover/listingCards.js';
const item=(storeTitle,id=1)=>({storeTitle,id,title:'Wrong guessed title',buy:'https://example.org/?aff=1',check:'/magic',image:'image-'+id,price:89,currency:'ILS'});
test('recognize heel variants without losing budget',()=>{
 for(const q of ['עקב גבוהה','עקב גבוה','עקבים גבוהים','עקב־גבוה'])assert.equal(searchWords(q+' עד 150 ₪'),'high heels עד 150 ₪');
 assert.equal(searchWords('תיק כתף'),'תיק כתף');
});
test('mix of store results rejects heel accessories, flats and unrelated categories',()=>{
 const mixed=['High heels gel pads','מדרסים לנעלי עקב גבוה','High heel repair caps','שעון נשים','נעלי עקב נמוך','מגפי עקב גבוה','High heeled sandals','תיק עם הדפס עקב גבוה','High heels for dolls'].map(item);
 const cards=listingCards('עקב גבוהה',mixed);
 assert.deepEqual(cards.map(x=>x.id),[5,6]);
 assert.equal(cards[0].title,'מגפי עקב · עקב גבוה');
 assert.equal(cards[1].image,'image-6');
 assert.equal(cards[1].buy,mixed[6].buy);
 assert.equal(listingCards('high heels',[item('High heel pumps')],false)[0].title,'High heels');
});
test('prefer store title, never infer from wrong generated category; no fallback on missing evidence',()=>{
 assert.equal(listingCards('תיק',[item('תיק שחור')])[0].title,'תיק שחור');
 for(const q of ['תיק','שעון','עגילים','עקב גבוהה'])assert.deepEqual(listingCards(q,[item('חגורה'),item('')]),[]);
 assert.equal(listingCards('סנדלי עקב',[item('מגפי עקב גבוה')]).length,0);
 assert.equal(listingCards('שעון',[{...item('שעון'),currency:'USD'}]).length,0);
});
