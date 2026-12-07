import test from 'node:test';
import assert from 'node:assert/strict';
import {CARDS,CARD_BY_ID,SYNERGIES} from '../dist/client/cards.mjs';
import {resolveBattle,synergyForLane,MAX_TICKS} from '../dist/server/battle.mjs';

const p=(id,uid=id,upgraded=false)=>({id,uid,upgraded});
const lane=(f=null,r=null)=>[f,r,null,null,null,null];
const get=(b,t)=>b.frames.find(v=>v.tick===t);
const ev=(result,t,type,actor)=>get(result,t)?.events.find(e=>e.type===type&&(actor==null||e.cardId===actor));
const attacks=(b,t,src)=>get(b,t)?.events.filter(e=>e.type==='attack'&&e.cardId===src)||[];

test('30 canonical cards, five roles and exact tiers',()=>{
  assert.equal(CARDS.length,30);
  assert.equal(new Set(CARDS.map(c=>c.id)).size,30);
  assert.deepEqual([1,2,3,4,5].map(t=>CARDS.filter(c=>c.tier===t).length),[8,7,6,5,4]);
  for(const role of Object.keys(SYNERGIES))assert.equal(CARDS.filter(c=>c.role===role).length,6);
  assert.equal(synergyForLane([p('axe'),p('axe','alt',true)]),null);
  assert.equal(synergyForLane([p('axe'),p('tide')]).role,'guard');
  assert.equal(synergyForLane([p('axe'),p('drow')]),null);
});
test('simultaneous lethal opponents both strike and draw',()=>{
  const r=resolveBattle([lane(p('sniper','a')),lane(p('sniper','b'))]);
  assert.deepEqual(r.wins,[0,0]); assert.deepEqual(r.lanes,[null,null,null]);
  assert.equal(get(r,1).events.filter(x=>x.type==='attack').length,2);
  assert.equal(get(r,1).events.filter(x=>x.type==='death').length,2);
});
test('Axe redirects Bounty prep once and spends shield, while AoE retains separate targets',()=>{
  const r=resolveBattle([lane(p('axe'),p('tide')),lane(p('bounty'),p('lina'))]);
  assert.equal(ev(r,0,'redirect','axe').targetSlot,1);
  assert.equal(ev(r,0,'passive','bounty').targetSlot,0);
  assert.equal(get(r,0).board[0][0].shield,0);
  assert.equal(get(r,0).board[0][0].hp,5);
  assert.equal(get(r,0).board[0][1].hp,8);
  const a=resolveBattle([lane(p('axe','a',true),p('tide')),lane(p('maiden','m',true),p('lina'))]);
  assert.deepEqual(get(a,1).events.filter(e=>e.type==='cast'&&e.cardId==='lina').map(e=>e.targetSlot),[0,1]);
  assert.ok(!ev(a,1,'redirect'));
});
test('ordinary Bounty kills Drow, Treant shield saves Drow without turn-order initiative',()=>{
  const r=resolveBattle([lane(p('bounty')),lane(null,p('drow'))]);
  assert.equal(get(r,0).board[1][1],null);
  const r2=resolveBattle([lane(p('bounty')),lane(p('treant'),p('drow'))]);
  assert.equal(get(r2,0).board[1][1].hp,2);
  assert.ok(ev(r2,1,'attack','drow'));
});
test('duplicate attack enhancement only once; split attack does not duplicate lone back',()=>{
  const r=resolveBattle([lane(p('wind','w',true),p('drow')),lane(p('bristle','b',true))]);
  assert.equal(attacks(r,1,'drow')[0].amount,5);
  assert.equal(attacks(r,2,'drow')[0].amount,4);
  const m=resolveBattle([lane(null,p('medusa')),lane(null,p('treant'))]);
  assert.equal(attacks(m,1,'medusa').length,1);
  assert.equal(attacks(m,1,'medusa')[0].targetSlot,1);
});
test('mage pair moves rather than creates mana and advances Lina',()=>{
  const r=resolveBattle([lane(p('zeus','z',true),p('lina')),lane(p('treant','t'),p('dazzle','d'))]);
  assert.deepEqual(get(r,1).board[0].slice(0,2).map(u=>u?.mana),[0,2]);
  assert.equal(ev(r,1,'synergy','zeus').effect,'mage');
  assert.ok(ev(r,2,'cast','lina'));
});
test('Nyx cancellation spends Lina cast and stuns skip without spending',()=>{
  const r=resolveBattle([lane(p('maiden','m',true),p('lina')),lane(p('nyx'),p('treant'))]);
  assert.ok(ev(r,1,'cancel','lina'));
  assert.ok(!r.frames.flatMap(f=>f.events).some(e=>e.type==='cast'&&e.cardId==='lina'));
  const r2=resolveBattle([lane(p('enigma'),p('maiden','m',true)),lane(p('tide','t',true),p('bristle','b',true))],{runes:[null,{id:'arcane',uid:'t'}]});
  assert.ok(ev(r2,2,'skip','tide'));
  assert.equal(get(r2,2).board[1][0].mana,2);
  assert.ok(ev(r2,3,'cast','tide'));
});
test('assassin partners can mark and finish a rear target; no self-trigger',()=>{
  const r=resolveBattle([lane(p('bounty'),p('riki')),lane(p('tide'),p('dazzle'))]);
  assert.equal(ev(r,0,'synergy','bounty').effect,'assassin-mark');
  assert.equal(attacks(r,1,'riki')[0].amount,3);
  assert.equal(get(r,1).board[1][1],null);
  const same=resolveBattle([lane(p('bounty','b1'),p('bounty','b2',true)),lane(p('mars'),p('tide'))]);
  assert.ok(!same.frames.flatMap(f=>f.events).some(e=>e.effect==='assassin'));
});
test('support heals one eligible survivor once and cannot resurrect',()=>{
  const r=resolveBattle([lane(p('omni'),p('dazzle')),lane(p('tide'))]);
  assert.equal(get(r,1).board[0][0].hp,3);
  assert.equal(ev(r,1,'heal','dazzle').amount,2);
  assert.equal(r.frames.flatMap(f=>f.events).filter(e=>e.type==='synergy'&&e.effect==='support').length,1);
  const q=resolveBattle([lane(p('omni'),p('dazzle')),lane(p('medusa'))]);
  assert.equal(get(q,1).board[0][0],null);
});
test('runes resolve at intended times, illusion cannot reduce second packet',()=>{
  const r=resolveBattle([lane(p('treant')),lane(p('sniper'),p('sniper','same'))],{runes:[{id:'illusion',uid:'treant'},null]});
  assert.equal(ev(r,1,'passive','treant').amount,2);
  assert.equal(get(r,1).board[0][0].hp,4);
  const q=resolveBattle([lane(p('treant')),lane(p('tide'))],{runes:[{id:'regen',uid:'treant'},null]});
  assert.equal(get(q,1).board[0][0].hp,6);
  assert.equal(ev(q,1,'heal','treant').amount,3);
});
test('each active card and each upgrade resolves when empowered without crashes',()=>{
  const targets=[p('mars'),p('tide'),p('bristle'),p('oracle'),p('treant'),p('axe')];
  for(const c of CARDS)for(const alternate of [false,true]){
    const attacker=p(c.id,'test',alternate);
    const ours=[null,null,p('maiden','support',true),attacker,null,null];
    const r=resolveBattle([ours,targets]);
    assert.equal(r.initial[0][3].atk,c.atk+(alternate?2:0));
    assert.equal(r.initial[0][3].hp,c.hp+(alternate?2:0));
    assert.ok(r.frames.length<=MAX_TICKS+1);
    if(c.active)assert.ok(ev(r,1,'cast',c.id),c.id+' did not cast');
    const invalid=r.frames.flatMap(f=>f.board.flat().filter(u=>u&& (u.hp<0||u.hp>u.maxHp||u.mana>2||u.mana<0)));
    assert.equal(invalid.length,0,c.id+' violated invariants');
  }
});
test('determinism and seat symmetry on 512 mixed boards with random empties/upgrades/runes',()=>{
  let seed=0x5EED;
  const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};
  for(let n=0;n<512;n++){
    const boards=[0,1].map(s=>Array.from({length:6},(_,i)=>rand()<.20?null:p(CARDS[Math.floor(rand()*30)].id,s+':'+i,rand()<.24)));
    const mana=[0,1].map(s=>{const target=boards[s].filter(Boolean)[0];return target?{id:['illusion','arcane','regen'][Math.floor(rand()*3)],uid:target.uid}:null});
    const result=resolveBattle(boards,{runes:mana});
    assert.deepEqual(resolveBattle(boards,{runes:mana}),result);
    const swapped=resolveBattle(boards.toReversed(),{runes:mana.toReversed()});
    assert.deepEqual(swapped.wins,result.wins.toReversed());
    assert.deepEqual(swapped.lanes,result.lanes.map(n=>n==null?null:1-n));
  }
});

test('both positions attack immediately and the rear stays in its slot after the front dies',()=>{
  const r=resolveBattle([lane(p('creep-ranged'),p('drow')),lane(p('axe'))]);
  assert.equal(attacks(r,1,'creep-ranged')[0].targetSlot,0);
  assert.equal(attacks(r,1,'drow')[0].targetSlot,0);
  assert.equal(get(r,1).board[0][0],null);
  assert.equal(attacks(r,2,'axe')[0].targetSlot,1);
  assert.equal(attacks(r,2,'drow')[0].slot,1);
});

test('handbook example: Bounty hits Treant only if Axe cannot cover him',()=>{
  const r=resolveBattle([lane(p('axe'),p('treant')),lane(p('bounty'))]);
  assert.equal(ev(r,0,'passive','bounty').originalTargetSlot,1);
  assert.equal(ev(r,0,'passive','bounty').targetSlot,0);
  assert.equal(ev(r,0,'redirect','axe').targetId,'treant');
  const naked=resolveBattle([lane(null,p('treant')),lane(p('bounty'))]);
  assert.equal(ev(naked,0,'passive','bounty').targetSlot,1);
  const ordinary=resolveBattle([lane(p('axe'),p('treant')),lane(p('drow'))]);
  assert.ok(!ordinary.frames.flatMap(f=>f.events).some(e=>e.type==='redirect'));
});
