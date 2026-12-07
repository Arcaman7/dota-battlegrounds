import test from 'node:test';
import assert from 'node:assert/strict';
import {act,advance,emptyRoom,join} from '../dist/server/room.mjs';
import {CARDS} from '../dist/client/cards.mjs';
import {HERO_COST} from '../dist/client/game-values.mjs';
const spot=(zone,slot)=>({zone,slot});
const u=(id,uid=id,upgraded=false)=>({id,uid,upgraded});
const zeros=n=>Array(n).fill(null),rng=()=>0;
function set(){
 const r=emptyRoom();join(r,'a','Light',0,rng,()=> 'test');join(r,'b','Dark',0,rng,()=> 'test');
 const p=r.seats[0];
 const a=(type,args={})=>act(r,'a',{matchId:r.matchId,round:r.round,type,...args},1,rng);
 const buy=(id,to)=>{p.shop[0]=id;return a('buy',{shopId:p.shopId,shopSlot:0,...(to?{to}:{})});};
 return {r,p,a,buy};
}
test('every one of the 30 heroes becomes golden on second buy; no additional charge',()=>{
 for(const card of CARDS){
  const {p,buy}=set();buy(card.id);
  const old=p.bench[0];
  assert.equal(old.upgraded,false);assert.equal(p.gold,6-HERO_COST);
  buy(card.id);
  assert.deepEqual(p.bench[0],{...old,upgraded:true});
  assert.equal(p.bench.slice(0,4).filter(Boolean).length,1);
  assert.equal(p.gold,6-2*HERO_COST);assert.equal(p.shop[0],null);
 }
});
test('Riki from a previous battle upgrades in place and preserves assigned rune',()=>{
 const {r,p,buy,a}=set();
 buy('riki',spot('board',3));const id=p.board[3].uid;
 act(r,'b',{matchId:r.matchId,round:r.round,type:'ready'},1,rng);
 a('ready');advance(r,r.deadline,rng);
 assert.equal(p.board[3].uid,id);
 p.rune={id:'illusion',uid:id};
 buy('riki',spot('bench',0));
 assert.deepEqual(p.board[3],u('riki',id,true));
 assert.equal(p.rune.uid,id);assert.equal(p.bench[0],null);
});
test('tap matching board tile, or deploy a reserve copy into an explicitly chosen empty combat slot',()=>{
 const {p,buy}=set();buy('riki',spot('board',2));const uid=p.board[2].uid;
 buy('riki',spot('board',2));assert.deepEqual(p.board[2],u('riki',uid,true));
 const next=set();next.buy('axe');const old=next.p.bench[0];
 next.buy('axe',spot('board',5));assert.deepEqual(next.p.board[5],{...old,upgraded:true});
 assert.equal(next.p.bench[0],null);
});
test('a full board and reserve still merge; unrelated and reserved destinations do not spend gold',()=>{
 const {p,buy}=set();
 p.board=['axe','mars','riki','sniper','viper','nyx'].map((id,i)=>u(id,'b'+i));
 p.bench=['treant','drow','zeus','io','creep-melee','creep-ranged'].map((id,i)=>u(id,'a'+i));
 assert.throws(()=>buy('riki',spot('board',1)),/занята/);
 assert.throws(()=>buy('riki',spot('bench',4)),/только для/);
 assert.equal(p.gold,6);
 buy('riki');assert.equal(p.board[2].upgraded,true);
 assert.throws(()=>buy('riki'),/Нет свободного места/);
 assert.equal(p.gold,3);assert.equal(p.shop[0],'riki');
});
test('legacy pairs convert on recruitment without charge, not in battle; odds and existing golden cards stay intact',()=>{
 const {r,p,buy,a}=set();
 p.board[0]=u('riki','front');p.board[2]=u('riki','rune');p.bench[0]=u('riki','third');p.bench[1]=u('riki','existing',true);
 p.rune={id:'illusion',uid:'rune'};
 r.phase='battle';assert.equal(advance(r,0,rng),false);assert.equal(p.board[0].upgraded,false);
 r.phase='shop';assert.equal(advance(r,0,rng),true);
 assert.equal(p.board[0],null);assert.deepEqual(p.board[2],u('riki','rune',true));
 assert.equal(p.bench[0].upgraded,false);assert.equal(p.bench[1].upgraded,true);assert.equal(p.gold,6);
 assert.equal(advance(r,1,rng),false);
 buy('riki');assert.equal(p.bench[0].upgraded,true);
 assert.equal(p.bench[1].uid,'existing');assert.equal(p.board[2].uid,'rune');
 assert.throws(()=>a('triple',{cardId:'riki'}),/автоматически/);
});
