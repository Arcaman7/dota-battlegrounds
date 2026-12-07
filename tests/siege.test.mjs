import {test} from 'node:test';
import assert from 'node:assert/strict';
import {playSiege} from '../dist/client/siege.mjs';

function environment(work){
 const names=['document','innerWidth','innerHeight','requestAnimationFrame','cancelAnimationFrame','setTimeout','clearTimeout','matchMedia'];
 const before=Object.fromEntries(names.map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const set=(k,v)=>Object.defineProperty(globalThis,k,{value:v,configurable:true,writable:true});
 const calls=[],gradients=[],frames=new Map,timers=new Map;
 let id=0;
 const surface={
  width:0,height:0,style:{},
  setAttribute(...args){calls.push(['attr',...args]);},
  remove(){calls.push(['remove']);},
  getContext(){
   return new Proxy({}, {get(target,k){
    if(k==='createRadialGradient')return ()=>({addColorStop:(...args)=>gradients.push(args)});
    return target[k]??((...args)=>calls.push([k,...args]));
   }});
  },
 };
 const box=(x,y)=>({getBoundingClientRect:()=>({x,y,width:30,height:30}),animate:(keyframes,options)=>{calls.push(['flash',keyframes,options]);return{cancel:()=>calls.push(['flash-cancel'])};}});
 try{
  set('document',{documentElement:{},createElement:()=>surface,body:{appendChild:()=>calls.push(['mount'])}});
  set('innerWidth',390);set('innerHeight',844);
  set('requestAnimationFrame',fn=>(frames.set(++id,fn),id));
  set('cancelAnimationFrame',i=>frames.delete(i));
  set('setTimeout',(fn,ms)=>(timers.set(++id,{fn,ms}),id));
  set('clearTimeout',i=>timers.delete(i));
  const draw=elapsed=>{const [key,fn]=frames.entries().next().value||[];frames.delete(key);fn?.(performance.now()+elapsed);};
  const timerAt=ms=>{const match=[...timers].find(([,t])=>Math.abs(t.ms-ms)<1e-5);assert.ok(match,JSON.stringify([...timers.values()].map(t=>t.ms)));timers.delete(match[0]);match[1].fn();};
  work({calls,gradients,surface,box,draw,timerAt,frames,timers,set});
 }finally{
  for(const name of names){if(before[name])Object.defineProperty(globalThis,name,before[name]);else delete globalThis[name];}
 }
}
test('gold and violet shots trace across the board then hit exactly once, with noninteractive cleanup',()=>{
 for(const [faction,color] of [['light','#ffd36d'],['dark','#c296ff']]) environment(({box,draw,timerAt,calls,gradients,surface})=>{
  let hits=0;
  playSiege({from:box(15,100),to:box(315,120),faction,duration:1400,onImpact:()=>hits++});
  draw(520);assert.equal(hits,0);
  assert.match(surface.style.cssText,/pointer-events:none/);
  assert.ok(calls.some(([type,x])=>type==='translate'&&x>30&&x<330));
  assert.ok(gradients.some(([,c])=>c===color));
  timerAt(980);assert.equal(hits,1);
  draw(1060);assert.equal(hits,1);
  draw(1450);assert.equal(hits,1);
  assert.equal(calls.filter(([kind])=>kind==='remove').length,1);
 });
});
test('reduced mode draws only the terminal flash, offset resumes or skips without duplicating damage',()=>{
 environment(({box,draw,timerAt,calls,gradients,frames})=>{
  let hits=0;
  playSiege({from:box(15,100),to:box(315,120),faction:'dark',duration:1400,reduced:true,startOffsetMs:650,onImpact:()=>hits++});
  draw(20);assert.equal(gradients.length,0);
  timerAt(330);draw(360);assert.equal(hits,1);
  assert.ok(gradients.some(([,c])=>c==='#c296ff'));
  assert.ok(!calls.some(([kind])=>kind==='translate'));
  draw(900);assert.equal(frames.size,0);
  playSiege({from:box(15,100),to:box(315,120),duration:1400,startOffsetMs:1700,onImpact:()=>hits++});
  timerAt(0);assert.equal(hits,2);assert.equal(frames.size,0);
 });
});
test('cancel tears down canvas, timers, and any pending callback',()=>{
 environment(({box,calls,frames,timers})=>{
  let hits=0;
  const cancel=playSiege({from:box(20,30),to:box(230,68),duration:1400,onImpact:()=>hits++});
  assert.equal(timers.size,2);
  cancel();cancel();
  assert.equal(timers.size,0);assert.equal(frames.size,0);
  assert.equal(hits,0);assert.equal(calls.filter(([kind])=>kind==='remove').length,1);
 });
});
