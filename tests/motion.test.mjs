import {test} from 'node:test';
import assert from 'node:assert/strict';
import {attackProfiles,profileFor,trajectory,visualEvents,playBattleFx} from '../dist/client/motion.mjs';
test('every one of the thirty cards has a unique visible silhouette and named renderer',()=>{
 const ids='axe treant drow sniper zeus bounty riki maiden slardar clinkz lina nyx phantom dazzle omni tide mars viper jakiro slark witch bristle wind shaker weaver oracle medusa enigma invoker io'.split(' ');
 assert.deepEqual(Object.keys(attackProfiles).filter(id=>!id.startsWith('creep-')).sort(),ids.sort());
 const all=ids.map(id=>attackProfiles[id]);
 assert.equal(new Set(all.map(v=>v.shape)).size,30);
 assert.equal(new Set(all.map(v=>v.curve)).size,30);
 assert.equal(new Set(all.map(v=>v.label)).size,30);
 for(const id of ids){
  const basic=profileFor(id),cast=profileFor(id,'cast');
  assert.match(basic.color,/^#[a-f0-9]{6}$/i);
  assert.equal(cast.large,true);
  assert.notEqual(cast.curve,basic.curve);
  for(const p of [basic,cast]){
    const a={x:22,y:11},b={x:330,y:180};
    for(const t of [0,.001,.12,.19,.29,.45,.6,.77,.98,1]){
     const v=trajectory(p.curve,t,a,b);assert.ok(Number.isFinite(v.x)&&Number.isFinite(v.y),id);
    }
    const last=trajectory(p.curve,1,a,b);
    assert.ok(Math.abs(last.x-b.x)<1e-10&&Math.abs(last.y-b.y)<1e-10,id);
  }
 }
});
test('decorative event parser keeps intended actor and target without inventing duplicate projectile',()=>{
 const board=[[{id:'drow'}], [{id:'axe'}]];
 const events=[
  {type:'attack',side:0,slot:0,targetSide:1,targetSlot:0},
  {type:'damage',side:0,slot:0,targetSide:1,targetSlot:0},
  {type:'shield',side:1,slot:0,amount:2},
  {type:'cast',side:0,slot:0,targetSide:1,targetSlot:0,cardId:'lina'},
 ];
 const before=JSON.stringify({events,board});
 const v=visualEvents(events,board);
 assert.deepEqual(v.map(e=>e.id),['drow','axe','lina']);
 assert.deepEqual(v.map(e=>e.profile.shape),['icearrow','aegis','flamewave']);
 assert.equal(v[0].targetSide,1);assert.equal(v[1].targetSide,1);
 assert.equal(JSON.stringify({events,board}),before);
});
test('renderer plays and cancels, including reduced-motion branch',()=>{
 const prev={document:globalThis.document,requestAnimationFrame:globalThis.requestAnimationFrame,cancelAnimationFrame:globalThis.cancelAnimationFrame};
 let removed=0,painted=0,animated=0,cancelled=0,queue=[];
 const ctx=new Proxy({}, {get(target,k){return target[k]??(()=>{painted++;});}});
 const makeCanvas=()=>({setAttribute(){},style:{},remove(){removed++;},getContext(){return ctx;}});
 try{
  globalThis.document={createElement:makeCanvas,body:{appendChild(){}},documentElement:{clientWidth:390,clientHeight:844}};
  globalThis.requestAnimationFrame=fn=>{queue.push(fn);return queue.length;};
  globalThis.cancelAnimationFrame=()=>{cancelled++;};
  const resolveSlot=(side)=>({getBoundingClientRect:()=>({x:side===1?260:60,y:120,width:50,height:80}),animate(){animated++;return{cancel(){cancelled++;}};}});
  for(const reduced of [false,true]){
   const stop=playBattleFx({events:[{type:'attack',side:0,slot:0,targetSide:1,targetSlot:0,cardId:'drow'}],resolveSlot,reduced,sound:false});
   queue.shift()?.(performance.now()+120);
   stop();queue=[];assert.equal(removed,reduced?2:1);
  }
  assert.ok(painted>10);assert.equal(animated,2);assert.equal(cancelled,4);
 }finally {Object.assign(globalThis,prev);}
});
test('live combat contract: guard interception and multi-target cast retain authentic branches',async()=>{
 const {resolveBattle}=await import('../dist/server/battle.mjs');
 const make=(id)=>({id,uid:id,upgraded:false});
 const boards=[
   ['axe','tide','maiden','lina',null,null].map(x=>x&&make(x)),
   ['bounty',null,'treant','dazzle',null,null].map(x=>x&&make(x))
 ];
 const b=resolveBattle(boards);
 const first=visualEvents(b.frames[0].events,b.initial);
 const weapon=first.find(e=>e.id==='bounty'&&e.type==='passive');
 assert.equal(weapon.targetSide,0);assert.equal(weapon.targetSlot,0);
 const guard=first.find(e=>e.type==='redirect');
 assert.equal(guard.targetSlot,guard.slot);
 const lina=b.frames.flatMap(f=>visualEvents(f.events,b.initial)).filter(e=>e.type==='cast'&&e.id==='lina');
 assert.equal(lina.length,2);
 assert.deepEqual(lina.map(e=>e.targetSlot).sort(),[2,3]);
 assert.ok(lina.every(e=>e.profile.shape==='flamewave'));
});
