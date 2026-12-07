import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyRoom,join,act,advance,snapshot,touch,rollShop} from '../dist/server/room.mjs';
import {CARDS} from '../dist/client/cards.mjs';
test('complete twelve-round duel, economy, rune picks, reconnect identity, rematch, occupied room',()=>{
 let roundTime=50000;
 const room=emptyRoom(), rng=(n)=>0;
 const named=['a','b']; let keys=0; const key=()=>('match-'+(++keys));
 join(room,named[0],'Первая',roundTime,rng,key);
 assert.equal(room.phase,'waiting');
 join(room,named[1],'Второй',roundTime,rng,key);
 assert.equal(room.phase,'shop');
 assert.throws(()=>join(room,'third','',roundTime,rng,key),/занята/);
 const action=(n,type,props={})=>act(room,named[n],{type,matchId:room.matchId,round:room.round,...props},roundTime,rng,key);
 const buy=(n,shopSlot,slot)=>action(n,'buy',{shopSlot,shopId:room.seats[n].shopId,to:{zone:'board',slot}});
 let runeRounds=0;
 for(let round=1;round<=12;round++){
  assert.equal(room.round,round);
  if(room.phase==='runes'){
   assert.deepEqual(room.runeOffer.length,2);
   const id=room.runeOffer[0]; action(room.runeChooser,'rune',{runeId:id});runeRounds++;
  }
  assert.equal(room.phase,'shop');
  for(let n=0;n<2;n++){
   const snap=snapshot(room,named[n],round,roundTime);
   assert.equal(snap.you.gold,Math.min(10,5+round)); assert.ok(!snap.opponent.shop);
   assert.ok(!snapshot(room,'third',round,roundTime).you);
   assert.equal(snapshot(room,named[n],round,roundTime).you.name,n===0?'Первая':'Второй');
   if(round===1){buy(n,0,0);buy(n,1,1);assert.equal(room.seats[n].gold,0);}
   else if([2,4,6,8].includes(round)){
      action(n,'upgrade');action(n,'reroll');
   }else if(round===3){
      action(n,'freeze');assert.equal(room.seats[n].frozen,true);
      if(room.seats[n].rune.id!=='arcane')action(n,'equipRune',{uid:room.seats[n].board[0].uid});
   }
   touch(room,named[n],roundTime);
   action(n,'ready');
  }
  assert.equal(room.phase,'battle');assert.ok(room.battle.frames.length);
  assert.deepEqual(room.battle.wins,[0,0]);
  assert.equal(snapshot(room,named[0],round,roundTime).battle.id,snapshot(room,named[1],round,roundTime).battle.id);
  assert.equal(snapshot(room,'third',round,roundTime).battle,null);
  roundTime=room.deadline;advance(room,roundTime,rng);roundTime+=100;
 }
 assert.equal(runeRounds,3); assert.equal(room.phase,'ended');assert.equal(room.reason,'roundLimit');
 assert.deepEqual(room.hp,[24,24]);assert.equal(room.history.length,12);
 const prior=room.matchId;
 action(0,'rematch'); action(1,'rematch');
 assert.notEqual(room.matchId,prior);assert.equal(room.round,1);assert.deepEqual(room.history,[]);
 action(0,'leave');assert.equal(room.winner,1);action(1,'leave');assert.equal(room.phase,'empty');
});
test('inactive waiting player expires and deepest shop guarantees eligible unique pool',()=>{
 const room=emptyRoom();join(room,'a','A',10,()=>0,()=>1);advance(room,60011,()=>0);
 assert.equal(room.phase,'empty');
 assert.equal(CARDS.length,30);
 for(let t=1;t<=5;t++)for(let i=0;i<1000;i++){
   const {shelf}=rollShop(t,2);
   assert.equal(new Set(shelf).size,shelf.length);
   const tiers=shelf.map(id=>CARDS.find(c=>c.id===id).tier);
   assert.ok(tiers.includes(t));assert.ok(tiers.every(x=>x<=t));
 }
});
