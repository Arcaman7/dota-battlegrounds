import test from 'node:test';
import assert from 'node:assert/strict';
import {CARDS} from '../dist/client/cards.mjs';
import {ABILITY_FX,abilityCues} from '../dist/client/ability-fx.mjs';
import {profileFor} from '../dist/client/motion.mjs';
import {resolveBattle} from '../dist/server/battle.mjs';
const u=(id,upgraded=false)=>({id,uid:id,upgraded});
const event=(cardId,type,effect,extra)=>({cardId,type,effect,side:0,slot:0,targetSide:1,targetSlot:1,...extra});
test('all 30 heroes have distinct ability signatures, active silhouettes differ from basic attacks',()=>{
  assert.equal(Object.keys(ABILITY_FX).length,CARDS.length);
  assert.equal(new Set(Object.values(ABILITY_FX).map(x=>JSON.stringify(x))).size,CARDS.length);
  const active=CARDS.filter(c=>c.active);
  assert.equal(active.length,15);
  assert.equal(new Set(active.map(c=>profileFor(c.id,'cast').shape)).size,active.length);
  for(const c of active){
    assert.notEqual(profileFor(c.id,'cast').shape,profileFor(c.id).shape,c.id);
    assert.deepEqual(abilityCues([event(c.id,'attack')]),[]);
  }
});
test('each active ability gets a separate cue from real battle frames',()=>{
  for(const c of CARDS.filter(c=>c.active)){
    const fight=resolveBattle([[u(c.id),u('maiden',true),null,null,null,null],[u('treant'),u('bristle'),u('mars'),u('tide'),null,null]]);
    const cast=abilityCues(fight.frames[1].events,fight.initial).find(x=>x.kind==='cast'&&x.id===c.id);
    assert.ok(cast,c.id);
  }
});
test('every passive with an observed trigger has a cue; aimless and canceled spells do not invent impacts',()=>{
  const triggers={axe:['shield'],treant:['shield'],drow:['attack','frost'],sniper:['attack','exposed'],bounty:['passive','ambush'],riki:['attack','blink'],maiden:['mana','maiden'],slardar:['status','slardar'],clinkz:['attack','ashes'],nyx:['status','nyx'],mars:['shield'],viper:['status','antiheal'],bristle:['passive','bristle'],medusa:['attack','split-shot'],io:['passive','attack-buff']};
  assert.equal(Object.keys(triggers).length,CARDS.filter(c=>!c.active).length);
  for(const [id,[type,effect]] of Object.entries(triggers))assert.equal(abilityCues([event(id,type,effect)])[0]?.kind,'passive',id);
  const hits=[event('lina','cast'),event('lina','cast',null,{targetSlot:2}),event('lina','cast')];
  assert.deepEqual(abilityCues(hits)[0].targets,[{side:1,slot:1},{side:1,slot:2}]);
  assert.equal(abilityCues(hits).length,1);
  assert.deepEqual(abilityCues([event('lina','cast',null,{miss:true}),event('lina','cancel')]).map(c=>[c.kind,c.targets.length]),[['miss',0],['blocked',0]]);
  assert.deepEqual(abilityCues([event('zeus','mana'),event('creep-melee','attack'),event('creep-ranged','attack')]),[]);
});
