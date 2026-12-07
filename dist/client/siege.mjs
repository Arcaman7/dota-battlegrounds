/** Cosmetic throne-to-throne shot driven by an already-authoritative result. */
const PALETTES = Object.freeze({
  light: Object.freeze({edge:'#ffd36d', hot:'#fff7db', haze:'#ff9f3e', sigil:'#d59137'}),
  dark: Object.freeze({edge:'#c296ff', hot:'#f3dcff', haze:'#9846ec', sigil:'#a55aff'}),
});
const PI=Math.PI, TAU=PI*2, IMPACT=.7;
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>1-(1-t)**3;
const lerp=(a,b,t)=>a+(b-a)*t;
const center=el=>{
 const r=el?.getBoundingClientRect?.();
 if(!r||!r.width||!r.height)return null;
 return {x:(r.x??r.left)+r.width/2,y:(r.y??r.top)+r.height/2};
};
function pathPoint(a,b,t){
 const travel=Math.hypot(b.x-a.x,b.y-a.y);
 const arc=Math.min(56,Math.max(13,travel*.085));
 return {x:lerp(a.x,b.x,t),y:lerp(a.y,b.y,t)-Math.sin(t*PI)*arc};
}
function ring(ctx,x,y,r,squash=1){
 ctx.beginPath();ctx.ellipse(x,y,Math.max(.5,r),Math.max(.5,r*squash),0,0,TAU);ctx.stroke();
}
function motes(ctx,p,x,y,q,dark){
 const e=ease(q),d=dark?16:21;
 ctx.strokeStyle=p.hot;ctx.lineWidth=1.6;
 for(let i=0;i<d;i++){
  const a=i*TAU/d+.3, n=(i*17%11)/11, reach=(24+n*40)*e;
  const dx=Math.cos(a)*reach,dy=Math.sin(a)*reach*.83;
  ctx.globalAlpha=(1-q)*(.35+n*.62);
  ctx.beginPath();ctx.moveTo(x+dx*.53,y+dy*.53);ctx.lineTo(x+dx,y+dy+q*q*11);ctx.stroke();
 }
}
function sigil(ctx,p,x,y,r,turn,dark){
 ctx.save();ctx.translate(x,y);ctx.rotate(turn);ctx.strokeStyle=p.edge;
 ring(ctx,0,0,r);
 ctx.beginPath();
 const count=dark?3:4;
 for(let side=0;side<count;side++){
  const a=side*TAU/count;
  ctx.moveTo(Math.cos(a)*r*.9,Math.sin(a)*r*.9);
  ctx.lineTo(Math.cos(a+.39)*r*.55,Math.sin(a+.39)*r*.55);
  ctx.lineTo(Math.cos(a+.71)*r*.79,Math.sin(a+.71)*r*.79);
 }
 ctx.stroke();ctx.restore();
}
function bloom(ctx,p,x,y,r,opacity){
 ctx.save();ctx.globalAlpha*=opacity;
 const grad=ctx.createRadialGradient(x,y,0,x,y,Math.max(1,r));
 grad.addColorStop(0,p.hot);grad.addColorStop(.24,p.edge);
 grad.addColorStop(.52,p.haze+'8c');grad.addColorStop(1,p.haze+'00');
 ctx.fillStyle=grad;ctx.fillRect(x-r,y-r,r*2,r*2);ctx.restore();
}
function drawShot(ctx,p,a,b,t,dark){
 const q=clamp(t), head=pathPoint(a,b,q),prev=pathPoint(a,b,Math.max(0,q-.012));
 const angle=Math.atan2(head.y-prev.y,head.x-prev.x);
 ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
 for(let i=dark?2:1;i>=-1;i--){
  ctx.beginPath();ctx.strokeStyle=i===0?p.hot:p.haze;
  ctx.globalAlpha=i===0?.81:.52;ctx.lineWidth=i===0?2.45:1.55;
  for(let n=0;n<16;n++){
   const u=n/15,s=Math.max(0,q-(1-u)*(.22+Math.abs(i)*.047));
   const pt=pathPoint(a,b,s), wave=Math.sin(u*4.8+q*7+i)*i*(1-u)*12;
   const x=pt.x-Math.sin(angle)*wave,y=pt.y+Math.cos(angle)*wave;
   if(n===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
  }ctx.stroke();
 }
 ctx.globalAlpha=1;
 bloom(ctx,p,head.x,head.y,dark?22:24,.62);
 ctx.translate(head.x,head.y);ctx.rotate(angle);
 ctx.fillStyle=p.hot;ctx.strokeStyle=p.edge;ctx.lineWidth=1.5;
 ctx.beginPath();
 if(dark){ctx.moveTo(12,0);ctx.lineTo(-2,-6);ctx.lineTo(-13,0);ctx.lineTo(-2,6);}
 else{ctx.moveTo(13,0);ctx.lineTo(-5,-5);ctx.lineTo(-2,0);ctx.lineTo(-5,5);}
 ctx.closePath();ctx.fill();ctx.stroke();
 ctx.restore();
}
/**
 * @param {{from:Element,to:Element,faction?:string,duration?:number,reduced?:boolean,onImpact?:()=>void,startOffsetMs?:number}} opts
 * @returns {()=>void} idempotent cancel; suppresses an impact that has not fired.
 */
export function playSiege({from,to,faction='light',duration=1400,reduced=false,onImpact,startOffsetMs=0}={}){
 const run=Number.isFinite(duration)?Math.max(120,Math.min(5000,duration)):1400;
 const offset=Number.isFinite(startOffsetMs)?Math.max(0,startOffsetMs):0;
 const dark=['dark','violet','dire','тьма'].includes(String(faction).toLowerCase());
 const palette=dark?PALETTES.dark:PALETTES.light;
 let active=true,hit=false,canvas=null,af=0;
 const animations=[];
 function impact(){
  if(!active||hit)return;
  hit=true;
  // Reduced motion still shows the exact status change without moving the scene.
  try{
   if(to?.animate&&offset<run){
    const glow='drop-shadow(0 0 11px '+palette.edge+')';
    animations.push(to.animate([{filter:'brightness(1)'},{filter:'brightness(1.48) '+glow},{filter:'brightness(1)'}],
    {duration:Math.min(330,run*.42),easing:'ease-out'}));
   }
  }catch{}
  onImpact?.();
 }
 function remove(){canvas?.remove();canvas=null;if(af)globalThis.cancelAnimationFrame?.(af);af=0;}
 const trigger=setTimeout(impact,Math.max(0,run*IMPACT-offset));
 const end=setTimeout(()=>{if(active){try{impact();}finally{remove();}}},Math.max(0,run+50-offset));
 function stop(){
  if(!active)return;
  active=false;clearTimeout(trigger);clearTimeout(end);remove();
  for(const a of animations)a.cancel?.();
 }
 if(offset>=run||typeof document==='undefined'||typeof globalThis.requestAnimationFrame!=='function')return stop;
 reduced=Boolean(reduced||globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
 let a=center(from),b=center(to);
 if(!a||!b)return stop;
 const w=globalThis.innerWidth||document.documentElement.clientWidth;
 const h=globalThis.innerHeight||document.documentElement.clientHeight;
 const dpr=Math.min(globalThis.devicePixelRatio||1,1.7);
 canvas=document.createElement('canvas');
 canvas.setAttribute('aria-hidden','true');
 canvas.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:24;contain:strict;';
 canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
 const ctx=canvas.getContext('2d');
 if(!ctx){canvas=null;return stop;}
 document.body.appendChild(canvas);
 ctx.scale(dpr,dpr);
 const start=performance.now()-offset;
 function frame(now){
  if(!active||!canvas)return;
  const fraction=clamp((now-start)/run);
  if(fraction>=IMPACT)impact();
  if(!active||!canvas)return;
  a=center(from)??a;b=center(to)??b;
  ctx.clearRect(0,0,w,h);
  if(!reduced&&fraction<.34){
   const q=clamp(fraction/.34);
   ctx.save();ctx.globalAlpha=Math.sin(q*PI)*.92;ctx.lineWidth=1.55;
   bloom(ctx,palette,a.x,a.y,24+q*12,.54);sigil(ctx,palette,a.x,a.y,14+q*15,q*(dark?-1:1),dark);ctx.restore();
  }
  if(!reduced&&fraction>=.22&&fraction<IMPACT){
   const q=clamp((fraction-.22)/(IMPACT-.22));
   drawShot(ctx,palette,a,b,q*q*(3-2*q),dark);
  }
  if(fraction>=IMPACT){
   const q=clamp((fraction-IMPACT)/(1-IMPACT)),fade=1-q;
   bloom(ctx,palette,b.x,b.y,(reduced?18:24)+ease(q)*28,fade*.9);
   if(!reduced){
    ctx.save();ctx.globalAlpha=fade*.9;ctx.strokeStyle=palette.edge;ctx.lineWidth=2;
    ring(ctx,b.x,b.y,10+ease(q)*44,.72);
    ctx.globalAlpha=fade*.6;sigil(ctx,palette,b.x,b.y,7+ease(q)*25,q*(dark?-2:1.2),dark);
    motes(ctx,palette,b.x,b.y,q,dark);ctx.restore();
   }
  }
  if(fraction<1)af=globalThis.requestAnimationFrame(frame);
  else remove();
 }
 af=globalThis.requestAnimationFrame(frame);
 return stop;
}
