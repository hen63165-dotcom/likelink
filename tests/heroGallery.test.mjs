import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {heroGallery} from "../src/lib/homeShowcase.js";
import {STORE_GALLERY_PICKS,EAR_CLOSEUPS,cleanImage} from "../src/lib/looks.js";

test("adaptive shop gallery has only checked, unique, available photos; nothing is filled with fake slots",()=>{
  const id="p-live-05";
  const photos=STORE_GALLERY_PICKS[id].map(x=>x.url);
  const item={id,media:{images:photos}};
  const rows=heroGallery([item,item],new Set());
  assert.ok(rows.length>0 && rows.length<6);
  assert.equal(new Set(rows.map(x=>x.url)).size,rows.length);
  assert.ok(rows.every(x=>x.p===item&&!EAR_CLOSEUPS.has(x.url)));
  assert.deepEqual(heroGallery([item],new Set(rows.map(x=>x.url))),[]);
  assert.deepEqual(heroGallery([{id:"unreviewed",media:{image:"https://example.com/photo.jpg"}}]),[]);
  assert.deepEqual(heroGallery([]),[]);
});

test("preserve editorial priorities across multiple products, failed photos and small mosaics",()=>{
  const make = id => ({id, media:{images:STORE_GALLERY_PICKS[id].map(p=>p.url)}});
  const remote = make("p-live-02"), local = make("p-live-05");
  const [remotePrimary, localPrimary] = [cleanImage(remote).src, cleanImage(local).src];
  const all = heroGallery([remote,local],new Set(),20);
  assert.deepEqual(all.slice(0,2).map(x=>x.url), [localPrimary,remotePrimary]);
  assert.equal(heroGallery([remote,local],new Set(),1)[0].url,localPrimary);
  const flat = new Set([remote,local].flatMap(p=>STORE_GALLERY_PICKS[p.id].filter(g=>g.kind==="flat").map(g=>g.url)));
  assert.ok(all.every(x=>!flat.has(x.url)&&!EAR_CLOSEUPS.has(x.url)));
  assert.ok(all.slice(2).every(x=>STORE_GALLERY_PICKS[x.p.id].some(g=>g.url===x.url&&(g.kind==="worn"||g.kind==="held"))));
  assert.equal(heroGallery([remote,local],new Set([localPrimary]),1)[0].url,remotePrimary);
  assert.deepEqual(heroGallery([remote,local],new Set(all.map(x=>x.url))),[]);
  // A checked photo no longer in the live product gallery cannot fill a slot.
  assert.equal(heroGallery([{id:local.id,media:{images:[]}}],new Set([localPrimary])).length,0);
});

test("adaptive layout is scoped to shop, retains real footage, and moves verified daily picks nearer the top",()=>{
  const jsx=readFileSync(new URL("../src/components/discover/luxe.jsx",import.meta.url),"utf8");
  const css=readFileSync(new URL("../src/signature.css",import.meta.url),"utf8");
  const page=readFileSync(new URL("../src/components/discover/pages.jsx",import.meta.url),"utf8");
  const hero=jsx.slice(jsx.indexOf("function Hero("),jsx.indexOf("/* --------------------------------------------------- how it works"));
  assert.match(hero,/heroGallery\(items, failed\)/);
  assert.match(hero,/onError=\{\(\) => markFailed\(url\)\}/);
  assert.doesNotMatch(hero,/lx-hv-sky/);
  assert.match(hero,/<PhoneVideo product=\{featured\} reel=\{reel\} app \/>/);
  assert.match(page,/feature=\{<StyleEdit graph=\{graph\} id="style-edit-shop" \/>\}/);
  assert.ok(jsx.indexOf("{feature}")<jsx.indexOf("<HowItWorks graph="));
  assert.match(css,/\.lx\[data-ll-page="shop"\] \.ll-adaptive-hero/);
  assert.match(css,/@media \(max-width: 390px\)/);
});
