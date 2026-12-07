import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const base=new URL(process.argv[2]||'http://localhost:4173');
const call=async(u,path,data)=>{
 const h=new Headers();if(u.cookie)h.set('cookie',u.cookie);if(data){h.set('content-type','application/json');h.set('origin',base.origin);}
 const r=await fetch(new URL(path,base),{method:data?'POST':'GET',headers:h,body:data?JSON.stringify(data):undefined,redirect:'manual'});
 const ct=r.headers.get('content-type')||'';
 if(!ct.includes('application/json'))throw Error(`Invalid HTTP response ${path}: ${r.status} ${ct}`);
 const b=await r.json();u.cookie=r.headers.get('set-cookie')?.split(';')[0]||u.cookie;
 if(r.ok)u.state=b;
 return {code:r.status,b};
};
const initial=await fetch(base,{redirect:'manual'});assert.equal(initial.status,200);assert.match(await initial.text(),/Три линии/);
const a={},b={},s={};
let cleanup=false;
const states=()=>Promise.all([a,b,s].map(u=>call(u,'/api/state')));
const send=async(u,type,fields={},id=randomUUID())=>call(u,'/api/action',{type,matchId:u.state.matchId,round:u.state.round,id,...fields});
try{
 await states();assert.equal(s.state.occupied,0,'Table already used; do not interrupt players');
 const j1=await call(a,'/api/join',{name:'Проверка A'});cleanup=true;assert.equal(j1.b.phase,'waiting');
 const j2=await call(b,'/api/join',{name:'Проверка B'});assert.equal(j2.b.phase,'shop');
 await states();assert.equal(s.state.occupied,2);assert.equal(s.state.you,null);assert.equal(s.state.battle,null);
 const blocked=await call(s,'/api/join',{name:'Проверка C'});assert.equal(blocked.code,409);
 assert.equal(a.state.opponent.shop,undefined);assert.equal(a.state.opponent.board,undefined);
 const id=randomUUID();const order={shopSlot:0,shopId:a.state.you.shopId,to:{zone:'board',slot:0}};
 const [one,retry]=await Promise.all([send(a,'buy',order,id),send(a,'buy',order,id)]);
 assert.equal(one.code,200);assert.equal(retry.code,200);await states();
 assert.equal(a.state.you.gold,3);assert.equal(a.state.you.board.filter(Boolean).length,1);
 assert.equal((await send(b,'buy',{shopSlot:0,shopId:b.state.you.shopId,to:{zone:'board',slot:0}})).code,200);
 const phase=await Promise.all([send(a,'ready'),send(b,'ready')]);assert.equal(phase[0].code,200);assert.equal(phase[1].code,200);
 await states();assert.equal(a.state.phase,'battle');assert.ok(a.state.battle.frames.length);
 assert.deepEqual(a.state.battle,b.state.battle);assert.equal(s.state.battle,null);
 const reloaded={cookie:a.cookie};await call(reloaded,'/api/state');assert.equal(reloaded.state.seat,a.state.seat);assert.equal(reloaded.state.battle.id,a.state.battle.id);
 console.log('HTTP: an anonymous guest joined as second player; third blocked; isolated hands; idempotent parallel buy; identical combat replay; reconnect verified.');
}finally{
 if(cleanup){for(const p of [a,b]){try{await call(p,'/api/state');if(p.state?.you)await send(p,'leave');}catch(e){console.error('Cleanup:',e.message);}}}
}
