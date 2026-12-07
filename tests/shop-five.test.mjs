import test from 'node:test';
import assert from 'node:assert/strict';
import {act,advance,emptyRoom,join,rollShop,snapshot} from '../dist/server/room.mjs';
import {CARDS} from '../dist/client/cards.mjs';
import {SHOP_SLOTS,SHOP_TIER_COUNTS,shopChances} from '../dist/client/shop-odds.mjs';
import {renderOdds} from '../dist/client/odds-view.mjs';
const seed=()=>{let x=2357;return n=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return Math.floor(x*n/2**32);};};
const close=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`);
test('ordinary and pity rolls always contain five distinct eligible heroes',()=>{
  const rng=seed(),lookup=Object.fromEntries(CARDS.map(c=>[c.id,c.tier]));
  for(let tier=1;tier<=5;tier++)for(let i=0;i<2000;i++){
    const miss=i%3, result=rollShop(tier,miss,rng);
    assert.equal(result.shelf.length,5);
    assert.equal(new Set(result.shelf).size,5);
    assert.ok(result.shelf.every(id=>lookup[id]<=tier));
    if(miss===2)assert.ok(result.shelf.some(id=>lookup[id]===tier));
  }
});
test('exact shelf probabilities match uniform selection, expectations and sampled RNG',()=>{
  const rng=seed();
  assert.equal(SHOP_SLOTS,5);
  close(shopChances(1).specific[0],5/8);
  close(shopChances(2).specific[1],5*.35/7);
  close(shopChances(2).atLeastOne[1],1-.65**5);
  close(shopChances(2,{guaranteed:true}).specific[1],(1+4*.35)/7);
  for(let tier=1;tier<=5;tier++)for(const guaranteed of [false,true]){
    const odds=shopChances(tier,{guaranteed});
    const card=CARDS.find(c=>c.tier===tier).id;
    const runs=15000;
    let hits=0;
    for(let i=0;i<runs;i++)if(rollShop(tier,guaranteed?2:0,rng).shelf.includes(card))hits++;
    close(hits/runs,odds.specific[tier-1],.016);
    close(odds.specific.reduce((n,v,k)=>n+v*SHOP_TIER_COUNTS[k],0),5);
    if(guaranteed)close(odds.atLeastOne[tier-1],1);
  }
  assert.match(renderOdds({currentTier:3,nextShopGuaranteed:true}),/гарантирован хотя бы один герой тира III/);
});
test('legacy frozen shelf grows in place, leaves sold slots empty, and slot five is purchasable',()=>{
  const rng=seed(),r=emptyRoom();join(r,'A','a',0,rng);join(r,'B','b',0,rng);
  const p=r.seats[0],orig=p.shopId;
  p.shop=['axe',null,'riki'];p.frozen=true;
  assert.equal(advance(r,0,rng),true);
  assert.deepEqual(p.shop.slice(0,3),['axe',null,'riki']);
  assert.equal(p.shop.length,5);assert.equal(p.shopId,orig);
  assert.equal(p.frozen,true);
  const fifth=p.shop[4];
  act(r,'A',{matchId:r.matchId,round:r.round,type:'buy',shopId:orig,shopSlot:4},1,rng);
  assert.equal(p.bench[0].id,fifth);
  assert.equal(p.shop[4],null);
  assert.equal(snapshot(r,'A',1,1).you.shop.length,5);
  act(r,'B',{matchId:r.matchId,round:r.round,type:'ready'},1,rng);
  act(r,'A',{matchId:r.matchId,round:r.round,type:'ready'},1,rng);
  advance(r,r.deadline,rng);
  assert.equal(p.shop[4],null);assert.equal(p.shop.length,5);
  act(r,'A',{matchId:r.matchId,round:r.round,type:'reroll'},r.deadline-1,rng);
  assert.equal(p.shop.filter(Boolean).length,5);
});
