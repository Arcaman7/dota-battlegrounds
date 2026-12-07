import test from 'node:test';
import assert from 'node:assert/strict';
import {serverBattleTiming,siegeStage,TURN_MS,REVEAL_MS,factionFor} from '../dist/client/battle-clock.mjs';
import {resolveBattle} from '../dist/server/battle.mjs';
test('twice as long unit steps; throne shot is part of the shared server clock',()=>{
 const b={frames:[{tick:0},{tick:1},{tick:2}],damage:3,winner:1};
 const l=serverBattleTiming(b,100,[24,24]);
 assert.equal(TURN_MS,1600);assert.equal(REVEAL_MS,1400);
 const units=1400+3200;
 assert.equal(l.siegeStartsAt,l.startsAt+units);
 assert.equal(l.hpChangesAt,l.siegeStartsAt+1050);
 assert.ok(l.endsAt>l.hpChangesAt);
 assert.equal(siegeStage(b,units+1049,units,l.siegeMs),'flight');
 assert.equal(siegeStage(b,units+1050,units,l.siegeMs),'impact');
 assert.equal(siegeStage(b,units+1500,units,l.siegeMs),'done');
 assert.equal(serverBattleTiming({...b,damage:0,winner:null},100,[24,24]).siegeMs,0);
 assert.equal(factionFor(0),'light');assert.equal(factionFor(1),'dark');
});
test('Maiden mana and a normal attack light two pips, Lina then spends mana once',()=>{
 const b=resolveBattle([[{id:'lina'},{id:'maiden'}],[{id:'treant'}]]);
 assert.equal(b.frames[0].board[0][0].mana,1);
 assert.equal(b.frames[1].board[0][0].mana,2);
 const spend=b.frames.flatMap(f=>f.events).filter(e=>e.side===0&&e.slot===0&&e.type==='mana-spent');
 assert.equal(spend.length,1);assert.equal(spend[0].amount,2);
});
