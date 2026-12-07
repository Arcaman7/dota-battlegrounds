import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { existsSync,readFileSync } from 'node:fs';
const hosted=new URL('../dist/server/app-hosted.mjs',import.meta.url);
const {serveAPI}=await import(existsSync(hosted)?hosted:new URL('../dist/server/index.js',import.meta.url));
import { CARDS } from '../dist/client/cards.mjs';
import { act,advance,emptyRoom,join,rollShop,SHOP_SIZES,TIMES,upgradeCost } from '../dist/server/room.mjs';
const schema=readFileSync(new URL('../drizzle/0000_room.sql',import.meta.url),'utf8');
const cardList=Array.isArray(CARDS)?CARDS:Object.values(CARDS);
const byId=Object.fromEntries(cardList.map(c=>[c.id,c]));
function fixture(){
  const raw=new DatabaseSync(':memory:');
  raw.exec(schema);
  const db={
    prepare(sql){
      const ps=raw.prepare(sql);
      const prep=args=>({bind(...x){return prep(x)},first(){return ps.get(...args)},run(){const {changes}=ps.run(...args);return {meta:{changes:Number(changes)}}}});
      return prep([]);
    },
    batch(statements){
      raw.exec('BEGIN IMMEDIATE');
      try{const r=statements.map(x=>x.run());raw.exec('COMMIT');return r}
      catch(e){raw.exec('ROLLBACK');throw e}
    },
    withSession(kind){assert.equal(kind,'first-primary');return db}
  };
  let now=1000000,seq=0;
  function client(){
    let cookie=null;
    return {
      async call(route,body=null,options={}){
        const {origin,id,headers}=options;
        const h=new Headers({'content-type':'application/json',...headers});
        if(cookie)h.set('cookie',cookie);
        if(origin)h.set('origin',origin);
        if(id&&body)body={...body,id};
        const url='https://example.test/api/'+route;
        const r=await serveAPI(new Request(url,{method:body?'POST':'GET',headers:h,body:body?JSON.stringify(body):undefined}),{DB:db},'/api/'+route,()=>now);
        if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];
        return {code:r.status,x:await r.json()};
      },
      check(){return this.call('state')},
      join(name){return this.call('join',{name})},
      action(s,type,parts={},id=`cmd_test_${++seq}`){return this.call('action',{type,matchId:s.matchId,round:s.round,...parts},{id})}
    };
  }
  const jump=n=>{now=n};
  return {client,jump,raw,t:()=>now};
}
async function duo(){
  const h=fixture(),a=h.client(),b=h.client(),c=h.client();
  await Promise.all([a.check(),b.check(),c.check()]);
  await a.join('Axe');
  const r=await b.join('Lina');
  assert.equal(r.x.phase,'shop');
  const {x:as}=await a.check();
  return {h,a,b,c,as,bs:r.x};
}
test('singleton seat races, spectator and private state redaction', async()=>{
  const h=fixture(),a=h.client(),b=h.client(),c=h.client();
  await Promise.all([a.check(),b.check(),c.check()]);
  const r=await Promise.all([a.join('Игрок A'),b.join('Игрок B'),c.join('Игрок C')]);
  assert.deepEqual(r.map(x=>x.code).sort(),[200,200,409]);
  const v=await Promise.all([a.check(),b.check(),c.check()]);
  assert.deepEqual(v.filter(z=>z.x.seat!==null).map(z=>z.x.seat).sort(),[0,1]);
  const publicView=v.find(z=>z.x.seat===null).x;
  assert.equal(publicView.occupied,2);
  assert.equal(publicView.you,null);
  assert.equal(publicView.battle,null);
  const views=v.filter(z=>z.x.seat!==null).map(z=>z.x);
  assert.deepEqual(views[0].you.shop.length,5);
  assert.notEqual(views[0].you.name,views[1].you.name);
  assert.equal(Object.hasOwn(views[0].opponent,'board'),false);
  assert.equal(Object.hasOwn(views[0].opponent,'shop'),false);
  assert.equal(Object.hasOwn(views[0].you,'token'),false);
});
test('CAS protects spend on concurrent same command and stale shelf', async()=>{
  const {a,as,h}=await duo();
  const cmd='same_purchase_123';
  const params={shopSlot:0,shopId:as.you.shopId};
  const r=await Promise.all([a.action(as,'buy',params,cmd),a.action(as,'buy',params,cmd)]);
  assert.deepEqual(r.map(x=>x.code),[200,200]);
  assert.equal((await a.check()).x.you.gold,3);
  assert.equal(h.raw.prepare('SELECT count(*) AS n FROM tri_receipts').get().n,1);
  const rr=await a.action(as,'reroll');
  assert.equal(rr.x.you.gold,2);
  assert.equal((await a.action(as,'buy',{shopSlot:1,shopId:as.you.shopId})).code,409);
  assert.equal((await a.check()).x.you.gold,2);
});
test('closed waiting tab expires and becomes available',async()=>{
  const h=fixture(),a=h.client(),b=h.client();
  const first=(await a.join()).x;assert.equal(first.phase,'waiting');assert.equal(first.seat,0);
  h.jump(first.deadline+1);
  const next=(await b.join()).x;assert.equal(next.phase,'waiting');assert.equal(next.seat,0);
  assert.equal((await a.check()).x.seat,null);
});
test('seat reconnect, readiness locks, battle spectators, timer and rune choice',async()=>{
  const {a,b,c,as,bs,h}=await duo();
  const pick=(await a.action(as,'buy',{shopSlot:0,shopId:as.you.shopId,to:{zone:'board',slot:0}})).x;
  assert.ok(pick.you.board[0]?.uid);
  assert.equal((await a.check()).x.you.board[0].uid,pick.you.board[0].uid);
  const ready=(await a.action(as,'ready')).x;
  assert.equal(ready.you.ready,true);
  assert.equal((await a.action(as,'reroll')).code,409);
  let s=(await b.action(bs,'ready')).x;
  assert.equal(s.phase,'battle');assert.equal(s.battle.winner,0);assert.equal(s.battle.damage,3);
  assert.equal((await c.check()).x.battle,null);
  assert.deepEqual((await a.check()).x.battle,s.battle);
  h.jump(s.deadline+1);
  s=(await b.check()).x;assert.equal(s.hp[1],21);assert.equal(s.phase,'shop');assert.equal(s.round,2);
  assert.equal((await a.action(as,'ready')).code,409); // stale round
  await a.action(s,'ready');s=(await b.action(s,'ready')).x;
  h.jump(s.deadline+1);s=(await a.check()).x;
  assert.equal(s.phase,'runes');assert.equal(s.runeChooser,0);assert.equal(s.runeOffer.length,2);
  assert.equal((await b.action(s,'rune',{runeId:s.runeOffer[0]})).code,409);
  const ss=(await a.action(s,'rune',{runeId:s.runeOffer[1]})).x;
  assert.equal(ss.phase,'shop');assert.equal(ss.you.rune.id,s.runeOffer[1]);
  assert.equal((await b.check()).x.you.rune.id,s.runeOffer[0]);
});
test('complete twelve-round match, draw outcome and simultaneous rematch',async()=>{
  const {a,b,as,h}=await duo();
  let s=as;
  for(let n=1;n<=12;n++){
    if(s.phase==='runes'){h.jump(s.deadline+1);s=(await a.check()).x}
    assert.equal(s.phase,'shop');assert.equal(s.round,n);
    await a.action(s,'ready');
    s=(await b.action(s,'ready')).x;assert.equal(s.phase,'battle');
    h.jump(s.deadline+1);s=(await a.check()).x;
  }
  assert.equal(s.phase,'ended');assert.equal(s.winner,null);assert.equal(s.reason,'roundLimit');
  assert.equal(s.history.length,12);
  await a.action(s,'rematch');
  const s2=(await b.action(s,'rematch')).x;
  assert.equal(s2.round,1);assert.equal(s2.phase,'shop');assert.notEqual(s2.matchId,s.matchId);
  assert.equal(s2.history.length,0);
  assert.equal((await a.action(s,'ready')).code,409);
});
test('technical loss after two unattended shops, a third cannot take seat mid-game',async()=>{
  const {a,b,c,as,h}=await duo();
  assert.equal((await c.join()).code,409);
  await a.action(as,'ready');
  h.jump(as.deadline+1);
  let s=(await a.check()).x;
  assert.equal(s.phase,'battle');h.jump(s.deadline+1);
  s=(await a.check()).x;assert.equal(s.phase,'shop');assert.equal(s.round,2);
  await a.action(s,'ready');h.jump(s.deadline+1);
  s=(await a.check()).x;assert.equal(s.phase,'ended');assert.equal(s.reason,'abandoned');assert.equal(s.winner,0);
  assert.equal((await b.check()).x.seat,1);
  h.jump(s.deadline+1);assert.equal((await c.join()).x.phase,'waiting');
});
test('shop odds rules never duplicate IDs and pity forces current tier',()=>{
  let seed=4444;
  const rng=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n};
  for(let t=1;t<=5;t++)for(let i=0;i<1000;i++){
    const {shelf,miss}=rollShop(t,i%3,rng);
    assert.equal(shelf.length,SHOP_SIZES[t-1]);
    assert.equal(new Set(shelf).size,shelf.length);
    assert.equal(shelf.every(id=>byId[id].tier<=t),true);
    if(i%3===2){assert.ok(shelf.some(id=>byId[id].tier===t));assert.equal(miss,0)}
  }
});
test('economy: freeze preserves gaps, purchases/pairs/upgrade are checked',()=>{
  const r=emptyRoom();join(r,'A','a',0);join(r,'B','b',0);
  const p=r.seats[0], a=(type,args={})=>act(r,'A',{matchId:r.matchId,round:r.round,type,...args},1);
  const offer=p.shop[0];a('buy',{shopSlot:0,shopId:p.shopId,to:{zone:'board',slot:0}});a('freeze');
  // Empty slots survive the frozen round; price falls only as a round completes.
  act(r,'B',{matchId:r.matchId,round:r.round,type:'ready'},1);a('ready');advance(r,r.deadline);
  assert.equal(r.round,2);assert.equal(p.shop[0],null);assert.equal(p.frozen,false);
  assert.equal(upgradeCost(p),4);a('upgrade');assert.equal(p.tier,2);assert.equal(p.gold,3);assert.equal(p.shop.length,5);
  p.shop[0]=offer;
  a('buy',{shopSlot:0,shopId:p.shopId});
  assert.equal(p.board[0].upgraded,true);assert.equal(p.bench.slice(0,4).filter(Boolean).length,0);
  a('sell',{from:{zone:'board',slot:0}});assert.equal(p.gold,2);
  a('reroll');assert.equal(p.shop.length,5);assert.equal(p.gold,1);
});
test('cross-origin command blocked and inactive third cannot act',async()=>{
  const {a,c,as}=await duo();
  assert.equal((await a.call('action',{id:'cross_origin_1',type:'ready',round:as.round,matchId:as.matchId},{origin:'https://other.invalid'})).code,403);
  assert.equal((await c.action(as,'ready')).code,403);
  assert.equal((await a.check()).x.you.ready,false);
});
