import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyRoom,join,act,advance,snapshot,rollShop} from '../dist/server/room.mjs';
import {CREEP_IDS,CARDS,isCreep} from '../dist/client/cards.mjs';
import {synergyForLane} from '../dist/server/battle.mjs';
const rng=()=>0,key=()=>'creep-test';
function room(){const r=emptyRoom();join(r,'a','A',100,rng,key);join(r,'b','B',100,rng,key);return r;}
const pos=(zone,slot)=>({zone,slot});
const doAct=(r,token,type,props={})=>act(r,token,{type,matchId:r.matchId,round:r.round,...props},100+(r.round-1)*10000,rng,key);
test('two free creeps for each player, separate six-slot total and 30-card paid pool',()=>{
 const r=room();
 for(const p of r.seats){
  assert.equal(p.gold,6);
  assert.deepEqual(p.bench.slice(0,4),[null,null,null,null]);
  assert.deepEqual(p.bench.slice(4).map(x=>x.id),CREEP_IDS);
  assert.equal(p.board.filter(Boolean).length,0);
  assert.ok(p.shop.every(id=>!isCreep(id)));
 }
 assert.equal(CARDS.length,30);
 for(let t=1;t<=5;t++)assert.ok(rollShop(t,2,rng).shelf.every(id=>!isCreep(id)));
 assert.equal(synergyForLane([{id:CREEP_IDS[0]},{id:CREEP_IDS[1]}]),null);
 assert.equal(snapshot(r,'spectator',1,100).you,null);
});
test('deployed survivors and undeployed reserves expire; hero and gold rules persist',()=>{
 const r=room(),p=r.seats[0],old=r.seats.map(s=>s.bench.slice(4).map(u=>u.uid));
 doAct(r,'a','move',{from:pos('bench',4),to:pos('board',0)});
 doAct(r,'b','move',{from:pos('bench',5),to:pos('board',4)});
 doAct(r,'a','buy',{shopSlot:0,shopId:p.shopId,to:pos('board',1)});
 const hero=p.board[1];
 assert.equal(p.gold,3);
 doAct(r,'a','ready');doAct(r,'b','ready');
 assert.equal(r.phase,'battle');
 assert.ok(old[0].includes(r.battle.initial[0][0].uid));
 assert.ok(r.battle.frames.at(-1).board[0][0]?.hp>=1);
 assert.ok(r.battle.frames.at(-1).board[1][4]?.hp>=1);
 advance(r,r.deadline,rng);
 assert.equal(r.round,2);
 assert.deepEqual(p.board[1],hero);
 assert.equal(p.gold,7);
 for(let i=0;i<2;i++){
  const q=r.seats[i];assert.ok(q.board.every(x=>!isCreep(x)));
  assert.deepEqual(q.bench.slice(4).map(x=>x.id),CREEP_IDS);
  assert.ok(q.bench.slice(4).every(x=>!old[i].includes(x.uid)));
  assert.ok(r.battle.initial[i].some(x=>x?.uid&&old[i].includes(x.uid)));
 }
});
test('reserved spots cannot buy, sell, upgrade or hold heroes; empty combat spot valid',()=>{
 const r=room(),p=r.seats[0];
 const buy=(to)=>doAct(r,'a','buy',{shopSlot:0,shopId:p.shopId,to});
 assert.throws(()=>buy(pos('bench',4)),/только для/);
 assert.throws(()=>doAct(r,'a','sell',{from:pos('bench',4)}),/нельзя продать/);
 assert.throws(()=>doAct(r,'a','triple',{cardId:CREEP_IDS[0]}),/автоматически/);
 assert.throws(()=>doAct(r,'a','move',{from:pos('bench',4),to:pos('bench',0)}),/хранятся отдельно/);
 buy(pos('board',0));
 assert.throws(()=>doAct(r,'a','move',{from:pos('bench',4),to:pos('board',0)}),/хранятся отдельно/);
 doAct(r,'a','move',{from:pos('bench',4),to:pos('board',1)});
 assert.throws(()=>doAct(r,'a','sell',{from:pos('board',1)}),/нельзя продать/);
 doAct(r,'a','move',{from:pos('board',1),to:pos('bench',4)});
 assert.equal(p.bench[4].id,CREEP_IDS[0]);assert.equal(p.gold,3);
});
test('legacy saved room gets one wave without clearing placed cards',()=>{
 const r=room(),p=r.seats[0];p.bench=p.bench.slice(0,4);delete p.creepRound;
 p.board[0]={id:'axe',uid:'old-hero',upgraded:false};
 assert.equal(advance(r,101,rng),true);
 assert.equal(p.board[0].uid,'old-hero');
 const uid=p.bench[4].uid;
 assert.equal(advance(r,102,rng),false);
 assert.equal(p.bench[4].uid,uid);
});
