import {abilityCues,ABILITY_FX} from './ability-fx.mjs?v=card-motion-1';
/**
 * Decorative battle renderer. Consumes an immutable server frame and never
 * mutates board/simulation state. Define a different signature for each card.
 */
const profiles = {
 'creep-melee':['blade','thrust','spark','#d9bd87',160,'Рубка коротким мечом'],
 'creep-ranged':['windarrow','rail','feather','#9de1dd',360,'Болт из ручного арбалета'],
 axe:     ['axe','cleave','ember','#f7a16d',95, 'Подъём топора и рубящий удар'],
 treant:  ['root','burrow','splinters','#a7d57a',80, 'Корни пробегают до цели'],
 drow:    ['icearrow','needle','crystal','#b5eaff',520, 'Выстрел ледяной стрелой'],
 sniper:  ['rifle','rail','spark','#ffd487',175, 'Медный трассер винтовки'],
 zeus:    ['bolt','zigzag','fork','#fff0ad',380, 'Тонкий ломаный разряд'],
 bounty:  ['star','lowspin','spark','#f3c46b',510, 'Вращающийся сюрикен'],
 riki:    ['daggers','blink','smoke','#d8a5fc',360, 'Скрещённые кинжалы'],
 maiden:  ['shard','lob','glass','#c4f8ff',680, 'Льдинка по высокой дуге'],
 slardar: ['trident','thrust','splash','#7bd4ef',190, 'Колющий рывок трезубцем'],
 clinkz:  ['firearrow','cinder','ember','#f1a451',490, 'Обугленная стрела с дымом'],
 lina:    ['fireball','straight','flame','#ff9355',290, 'Огненный снаряд из ладони'],
 nyx:     ['spike','rise','plates','#e7ba77',135, 'Высокий хитиновый шип'],
 phantom: ['blade','diagonal','slash','#98d0ff',210, 'Диагональный выпад клинком'],
 dazzle:  ['bone','spiral','shards','#f0a3fe',475, 'Костяной осколок по спирали'],
 omni:    ['hammer','plunge','seal','#fff1aa',125, 'Молот оставляет золотую печать'],
 tide:    ['anchor','sweep','water','#81dfc5',110, 'Боковой взмах якорем'],
 mars:    ['spear','lunge','bronze','#fa9b69',165, 'Выпад копьём из-за щита'],
 viper:   ['venom','viscous','puddle','#b2e367',243, 'Капля яда шипит и растекается'],
 jakiro:  ['duet','paired','steam','#ade7ff',310, 'Огонь и лёд сходятся в одну точку'],
 slark:   ['knife','pounce','spray','#8ef4e2',220, 'Прыжок с зазубренным ножом'],
 witch:   ['bead','bounce','beads','#facef9',610, 'Костяная бусина скачет к цели'],
 bristle: ['quills','fan','needles','#efc282',195, 'Иглы разлетаются конусом'],
 wind:    ['windarrow','ribbon','swirl','#a9ecc2',410, 'Гибкая стрела с завитком ветра'],
 shaker:  ['totem','crack','rubble','#efad79',75, 'Последовательность разломов'],
 weaver:  ['thread','tether','thread','#9ff1e8',560, 'Нить натягивается и стягивается'],
 oracle:  ['prism','glyph','prism','#ffe49a',570, 'Вращающаяся золотая призма'],
 medusa:  ['scale','serpentine','scales','#bdeaa0',450, 'Стрела с чешуйчатым следом'],
 enigma:  ['orb','gravity','gravity','#c9a7ff',65, 'Шар сгибает свет'],
 invoker: ['orbs','orbit','runic','#f9d1ff',530, 'Заряд из трёх орбитальных сфер'],
 io:      ['pulse','pulse','ripple','#d7feff',730, 'Импульс от спутников сферы'],
};
export const attackProfiles=Object.freeze(Object.fromEntries(Object.entries(profiles).map(([id,[shape,curve,impact,color,hz,label]])=>[id,Object.freeze({shape,curve,impact,color,hz,label})])));
const castCurves={
  axe:'plunge',treant:'bloom',drow:'paired',sniper:'crosshair',zeus:'verticalbolt',
  bounty:'diagonal',riki:'highpounce',maiden:'tether',slardar:'rise',clinkz:'ribbon',
  lina:'wave',nyx:'plunge',phantom:'lunge',dazzle:'bloom',omni:'bloom',
  tide:'geyser',mars:'bloom',viper:'bloom',jakiro:'crosswave',slark:'highpounce',
  witch:'paired',bristle:'bloom',wind:'windfork',shaker:'landbreak',weaver:'blink',
  oracle:'bloom',medusa:'paired',enigma:'singularity',invoker:'constellation',io:'tether'
};
const castShapes={zeus:'thunderhead',lina:'flamewave',phantom:'daggers',dazzle:'aegis',omni:'cross',tide:'geyser',jakiro:'twinbreath',slark:'hook',witch:'ward',wind:'windfork',shaker:'fault',weaver:'web',oracle:'prismSeal',enigma:'vortex',invoker:'constellation'};
const clamp=(a,b=0,c=1)=>Math.max(b,Math.min(c,a));
const mix=(a,b,t)=>a+(b-a)*t;
const ease=t=>1-(1-t)**3;
const TAU=Math.PI*2;
const frozen={shape:'pulse',curve:'straight',impact:'ripple',color:'#f9dab3',hz:190,label:'Удар'};
const directEffects={
  redirect:['aegis','thrust','bronze','#ffda8b',120],
  intercept:['aegis','thrust','bronze','#ffda8b',120],
  shield:['aegis','bloom','seal','#f7d282',415],
  absorb:['aegis','bloom','seal','#f7d282',240],
  block:['aegis','bloom','seal','#f7d282',240],
  status:['prism','bloom','runic','#f9d38c',250],
  skip:['star','bloom','spark','#fbe59b',265],
  heal:['cross','bloom','ripple','#a4f5b5',565],
  mana:['orb','tether','ripple','#86dfee',615],
  transfer:['orb','tether','ripple','#86dfee',615],
  stun:['star','bloom','spark','#fbe59b',265],
  cancel:['spike','rise','plates','#dbb8f5',110],
  death:['daggers','bloom','smoke','#dbc3bc',76],
  mark:['prism','bloom','runic','#eba0a5',255],
  synergy:['cross','tether','runic','#9dffd8',380],
  buff:['cross','bloom','ripple','#a4f5b5',550],
};
export function profileFor(id,type='attack'){
  if (directEffects[type]){
    const [shape,curve,impact,color,hz]=directEffects[type];
    return {shape,curve,impact,color,hz,label:type};
  }
  const p=attackProfiles[id]??frozen;
  if(type==='cast')return {...p,curve:castCurves[id]??p.curve,shape:castShapes[id]??p.shape,color:ABILITY_FX[id]?.color??p.color,large:true};
  if(type==='passive')return {...p,curve:castCurves[id]??p.curve,shape:ABILITY_FX[id]?.shape??p.shape,large:true};
  return p;
}
export function trajectory(curve,t,a,b){
  t=clamp(t);
  const x=mix(a.x,b.x,t),y=mix(a.y,b.y,t),wave=Math.sin(Math.PI*t);
  const d=Math.hypot(b.x-a.x,b.y-a.y);
  const h=clamp(d*.16,15,62);
  switch(curve){
    case 'cleave': return {x:mix(a.x,b.x,ease(t)),y:y-h*.9*wave};
    case 'burrow': return {x,y:y+wave*11+Math.sin(t*TAU*3)*wave*5};
    case 'needle': return {x:mix(a.x,b.x,t*t),y:y-4*wave};
    case 'rail': return {x:mix(a.x,b.x,Math.sqrt(t)),y};
    case 'zigzag': return {x,y:y+Math.sin(Math.floor(t*13)*2.8)*wave*16};
    case 'lowspin': return {x,y:y+12*wave};
    case 'blink': return {x:mix(a.x,b.x,clamp((t-.45)*2)),y:y-9*wave};
    case 'lob': return {x,y:y-h*1.35*wave};
    case 'thrust': return {x:mix(a.x,b.x,t**2.5),y:y+3*wave};
    case 'cinder': return {x,y:y+Math.sin(t*TAU*2)*4*wave};
    case 'rise': return {x:mix(a.x,b.x,Math.min(1,t*1.8)),y:y+h*.7*wave};
    case 'diagonal': return {x:mix(a.x,b.x,ease(t)),y:y-h*.65*wave*(1-t)};
    case 'spiral': return {x,y:y+Math.sin(t*TAU*2.7)*h*.4*wave};
    case 'plunge': return {x:mix(a.x,b.x,Math.min(1,t*1.55)),y:y-h*1.38*wave};
    case 'sweep': return {x,y:y+h*.75*wave};
    case 'lunge': return {x:mix(a.x,b.x,1-(1-t)**4),y:y+wave*5};
    case 'viscous': return {x:mix(a.x,b.x,t**1.25),y:y-h*.78*wave*(1+t*.3)};
    case 'paired': return {x,y:y-h*.3*wave};
    case 'pounce': return {x:mix(a.x,b.x,ease(t)),y:y-h*1.2*wave};
    case 'highpounce': return {x,y:y-h*1.8*wave};
    case 'bounce': return {x,y:y-Math.abs(Math.sin(t*Math.PI*3))*h*.52*(1-t*.6)};
    case 'fan': return {x,y:y+h*.2*wave};
    case 'ribbon': return {x,y:y+Math.sin(t*TAU*1.8)*h*.42*wave};
    case 'crack': return {x:mix(a.x,b.x,t**.79),y:y+Math.sign(Math.sin(t*37))*6*wave};
    case 'tether': return {x,y:y+Math.sin(t*TAU)*h*.23*wave};
    case 'glyph': return {x,y:y-h*.86*(1-(1-2*t)**4)};
    case 'serpentine': return {x,y:y+Math.sin(t*TAU*2)*h*.3*wave};
    case 'gravity': return {x:mix(a.x,b.x,t*t*.7+t*.3),y:y+h*.37*wave};
    case 'orbit': return {x:x+Math.sin(t*TAU*2)*wave*13,y:y+Math.cos(t*TAU*2)*wave*17};
    case 'pulse': return {x,y:y+Math.sin(t*TAU)*wave*h*.64};
    case 'crosswave': return {x,y:y+Math.sin(t*TAU)*h*.55*wave};
    case 'windfork': return {x:mix(a.x,b.x,t**.76),y:y+Math.sin(t*TAU*1.6)*h*.4*wave};
    case 'landbreak': return {x,y:y+Math.sign(Math.sin(t*42))*8*wave};
    case 'singularity': return {x:mix(a.x,b.x,ease(t)),y:y+Math.cos(t*TAU)*h*.73*wave};
    case 'constellation': return {x,y:y+Math.sin(t*TAU*3)*wave*h*.5};
    case 'wave': return {x,y:y+Math.sin(t*Math.PI*2)*wave*11};
    case 'geyser': return {x:mix(a.x,b.x,Math.min(1,t*1.5)),y:y+h*1.15*wave};
    case 'verticalbolt': return {x:mix(a.x,b.x,Math.min(1,t*1.8)),y:y-h*1.65*wave};
    default: return {x,y};
  }
}
function chain(ctx,pts,close=false){
 ctx.beginPath();
 pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
 if(close)ctx.closePath();
}
function polygon(ctx,pts,fill=true){chain(ctx,pts,true);if(fill)ctx.fill();ctx.stroke();}
function line(ctx,pts){chain(ctx,pts);ctx.stroke();}
function round(ctx,x,y,r,fill=false){ctx.beginPath();ctx.arc(x,y,r,0,TAU);fill?ctx.fill():ctx.stroke();}
function ellipse(ctx,x,y,a,b){ctx.beginPath();ctx.ellipse(x,y,a,b,0,0,TAU);ctx.stroke();}
function star(ctx,r,points=4){
 polygon(ctx,Array.from({length:points*2},(_,i)=>[Math.cos(i*Math.PI/points)*r*(i%2?.42:1),Math.sin(i*Math.PI/points)*r*(i%2?.42:1)]));
}
function glyph(ctx,shape,t){
 switch(shape){
   case 'axe': line(ctx,[[-15,9],[7,-9]]); polygon(ctx,[[1,-5],[4,-16],[18,-17],[14,-5],[10,1]]);break;
   case 'root': line(ctx,[[-18,9],[-8,4],[-1,4],[12,-9]]);line(ctx,[[-6,5],[-3,-7],[3,-12]]);line(ctx,[[2,1],[9,4],[14,2]]);break;
   case 'icearrow': line(ctx,[[-15,0],[12,0]]);polygon(ctx,[[14,0],[7,-5],[7,4]]);line(ctx,[[-14,-5],[-10,0],[-14,5]]);break;
   case 'rifle': line(ctx,[[-18,0],[15,0]]);round(ctx,10,0,2,true);break;
   case 'bolt': polygon(ctx,[[16,-11],[0,-3],[6,0],[-15,10],[-5,0],[-10,-2]]);break;
   case 'star': ctx.rotate(t*TAU*2);star(ctx,12,4);round(ctx,0,0,2);break;
   case 'daggers': line(ctx,[[-12,8],[12,-8]]);line(ctx,[[-12,-8],[12,8]]);polygon(ctx,[[-4,3],[13,-9],[6,-8]]);polygon(ctx,[[-4,-3],[13,9],[6,8]]);break;
   case 'shard': polygon(ctx,[[14,-2],[1,-9],[-10,1],[-1,10],[11,4]]);line(ctx,[[-10,1],[14,-2],[-1,10]]);break;
   case 'trident': line(ctx,[[-17,0],[12,0]]);line(ctx,[[13,-7],[4,-7],[2,0],[4,7],[13,7]]);break;
   case 'firearrow': line(ctx,[[-16,-3],[-1,0],[14,0]]);polygon(ctx,[[15,0],[6,-4],[7,0],[6,4]]);round(ctx,-10,0,3);break;
   case 'fireball': round(ctx,3,0,7,true);polygon(ctx,[[-17,1],[-4,-7],[6,-5],[9,0],[6,5],[-4,7]]);break;
   case 'spike': polygon(ctx,[[-9,9],[-3,-6],[11,-17],[6,5],[0,11]]);line(ctx,[[-3,7],[11,-17]]);break;
   case 'blade': polygon(ctx,[[-13,8],[-1,0],[13,-10],[8,1],[-4,6]]);line(ctx,[[-12,2],[-6,11]]);break;
   case 'bone': round(ctx,-8,0,4,true);round(ctx,9,0,4,true);line(ctx,[[-8,0],[9,0]]);break;
   case 'hammer': line(ctx,[[-12,9],[6,-7]]);polygon(ctx,[[-5,-12],[10,-15],[15,-4],[1,1]]);break;
   case 'anchor': line(ctx,[[0,-13],[0,11]]);line(ctx,[[-12,-1],[-10,7],[0,12],[10,7],[12,-1]]);round(ctx,0,-12,3);break;
   case 'spear': line(ctx,[[-18,0],[12,0]]);polygon(ctx,[[17,0],[4,-5],[8,0],[4,5]]);break;
   case 'venom': ctx.beginPath();ctx.moveTo(14,0);ctx.bezierCurveTo(8,-13,-10,-7,-13,0);ctx.bezierCurveTo(-10,7,8,13,14,0);ctx.fill();ctx.stroke();break;
   case 'duet': ctx.fillStyle='#ffae77';round(ctx,0,-6,5,true);ctx.fillStyle='#d5faff';round(ctx,3,6,5,true);break;
   case 'knife': polygon(ctx,[[-10,6],[1,-3],[4,-1],[9,-7],[15,-9],[12,1],[2,6]]);break;
   case 'bead': round(ctx,0,0,5,true);round(ctx,-7,-3,2);round(ctx,7,3,2);break;
   case 'quills': for(let i=-2;i<=2;i++)line(ctx,[[-12,i*1.6],[13,i*6]]);break;
   case 'windarrow': ctx.beginPath();ctx.moveTo(-17,5);ctx.bezierCurveTo(-7,-8,5,8,15,0);ctx.stroke();line(ctx,[[9,-5],[16,0],[8,4]]);break;
   case 'totem': polygon(ctx,[[-10,-10],[12,-7],[9,7],[-13,9]],false);line(ctx,[[-8,-5],[9,-4],[7,2],[-8,3]]);break;
   case 'thread': line(ctx,[[-20,-1],[-8,3],[1,-3],[13,0]]);round(ctx,10,0,4);break;
   case 'prism': ctx.rotate(t*TAU);polygon(ctx,[[0,-13],[10,0],[0,13],[-10,0]],false);line(ctx,[[-10,0],[10,0],[0,-13],[0,13]]);break;
   case 'scale': for(let i=0;i<4;i++){ctx.beginPath();ctx.arc(i*6-10,0,4,-1.2,1.2);ctx.stroke();}break;
   case 'orb': round(ctx,0,0,8,true);ellipse(ctx,0,0,13,6);ellipse(ctx,0,0,16,11);break;
   case 'orbs': for(let i=0;i<3;i++){const a=t*TAU+i*TAU/3;round(ctx,Math.cos(a)*11,Math.sin(a)*8,3,true);}star(ctx,6);break;
   case 'pulse': round(ctx,0,0,5,true);round(ctx,0,0,11);ellipse(ctx,0,0,17,7);break;
   case 'flamewave':
     for(let i=-2;i<=2;i++){const y=i*5;polygon(ctx,[[14-Math.abs(i)*2,y],[-8,y-4],[-14,y],[-9,y+3]]);}break;
   case 'geyser':
     for(let i=-2;i<=2;i++){const x=i*6;polygon(ctx,[[x-3,8],[x-1,-9-Math.abs(i)*2],[x+2,1],[x+3,8]]);}break;
   case 'fault': line(ctx,[[-18,9],[-8,-1],[-5,4],[1,-7],[6,-4],[17,-12]]);line(ctx,[[1,-7],[-2,-16],[-6,-19]]);line(ctx,[[6,-4],[10,7],[18,10]]);break;
   case 'vortex':
     for(let i=0;i<3;i++){ctx.rotate(.55+t);ellipse(ctx,0,0,17-i*4,7-i*1.4);}round(ctx,0,0,4,true);break;
   case 'thunderhead': for(let i=-1;i<=1;i++)line(ctx,[[i*8+5,-18],[i*8-4,-5],[i*8+4,-4],[i*8-4,10]]);break;
   case 'twinbreath': for(let i=-1;i<=1;i+=2){ctx.strokeStyle=i>0?'#b9efff':'#ff9b67';line(ctx,[[-18,i*10],[-5,i*6],[7,i*14],[18,i*6]]);line(ctx,[[0,i*8],[5,i*2],[15,i*8]]);}break;
   case 'hook': line(ctx,[[-16,-12],[-5,-6],[5,-1],[13,5],[11,12],[4,12],[2,6]]);ellipse(ctx,6,5,12,10);break;
   case 'ward': polygon(ctx,[[0,-14],[10,-5],[7,10],[-7,10],[-10,-5]],false);line(ctx,[[0,-14],[0,17]]);round(ctx,0,-4,4,true);break;
   case 'windfork': for(let i=-1;i<=1;i++){line(ctx,[[-17,0],[-5,i*3],[13,i*10]]);line(ctx,[[7,i*9-4],[13,i*10],[7,i*11+4]]);}break;
   case 'web': for(let i=0;i<3;i++){ctx.rotate(Math.PI/3);line(ctx,[[-16,0],[16,0]]);}round(ctx,0,0,9);round(ctx,0,0,15);break;
   case 'prismSeal': star(ctx,13,4);ellipse(ctx,0,0,18,8);ellipse(ctx,0,0,9,16);break;
   case 'constellation': polygon(ctx,[[0,-14],[13,9],[-13,9]],false);round(ctx,0,-14,4,true);round(ctx,13,9,4,true);round(ctx,-13,9,4,true);break;
   case 'aegis': polygon(ctx,[[-8,-12],[8,-12],[11,-6],[8,7],[0,13],[-8,7],[-11,-6]],false);line(ctx,[[0,-8],[0,8]]);break;
   case 'cross': line(ctx,[[-8,0],[8,0]]);line(ctx,[[0,-8],[0,8]]);break;
   default:round(ctx,0,0,5,true);
 }
}
function drawImpact(ctx,p,t,x,y){
 const q=clamp(t),r=(p.large?34:24)*ease(q);
 ctx.save();ctx.translate(x,y);
 ctx.globalAlpha=(1-q)*.94;
 ctx.strokeStyle=p.color;ctx.fillStyle=p.color;ctx.lineWidth=1.5;
 switch(p.impact){
  case 'seal': case 'runic':
   ctx.rotate(q*.8);round(ctx,0,0,r);star(ctx,r*.83,p.impact==='seal'?4:6);break;
  case 'gravity':
   ctx.rotate(q*2);ellipse(ctx,0,0,(1-q)*21+2,(1-q)*11+2);ellipse(ctx,0,0,r,Math.max(1,r*.42));break;
  case 'water':case 'puddle':case 'ripple':case 'splash':
   for(let i=0;i<3;i++) ellipse(ctx,0,i*3,r*(1-i*.17),Math.max(1,r*(.27-i*.04)));
   if(p.impact==='splash') for(let i=-2;i<=2;i++) round(ctx,i*r*.33,-Math.sin(i+3)*r*.4,2,true);
   break;
  case 'slash':
   ctx.rotate(-.63); ellipse(ctx,0,0,r,Math.max(1,r*.18));break;
  case 'swirl':
   ctx.rotate(q*4);ctx.beginPath();for(let i=0;i<38;i++){const v=i/37,x2=Math.cos(v*10)*r*v,y2=Math.sin(v*10)*r*v*.56;i?ctx.lineTo(x2,y2):ctx.moveTo(x2,y2);}ctx.stroke();break;
  case 'crystal':case 'glass':case 'prism':case 'plates':case 'shards':case 'scales':case 'splinters':case 'rubble':
   for(let i=0;i<6;i++){const a=i*TAU/6+q,dx=Math.cos(a)*r*(.7+i%2*.25),dy=Math.sin(a)*r*.55;polygon(ctx,[[dx+3,dy],[dx,dy-5],[dx-4,dy],[dx,dy+3]],false);}break;
  case 'smoke':case 'steam':
   for(let i=0;i<5;i++){const a=i*TAU/5;round(ctx,Math.cos(a)*r*.56,Math.sin(a)*r*.44,Math.max(2,r*.33));}break;
  case 'thread':
   for(let i=0;i<8;i++){const a=i*TAU/8;line(ctx,[[0,0],[Math.cos(a)*r,Math.sin(a)*r*.52]]);}break;
  default:
   for(let i=0;i<8;i++){const a=i*TAU/8,xx=Math.cos(a),yy=Math.sin(a);line(ctx,[[xx*r*.5,yy*r*.36],[xx*r,yy*r*.65]]);}
   if(p.impact==='flame'||p.impact==='ember') star(ctx,r*.42,5);
 }
 ctx.restore();
}
export function visualEvents(events,board){
 const raw=Array.isArray(events)?events:[];
 const recognized=new Set(['attack','cast','passive',...Object.keys(directEffects)]);
 return raw.flatMap(e=>{
   if(!e||e.miss||!recognized.has(e.type))return [];
   const side=e.side??e.sourceSide??0,slot=e.slot??e.sourceSlot;
   const intercepted=e.type==='redirect'||e.type==='intercept';
   const targetSide=intercepted?side:(e.targetSide??side),targetSlot=intercepted?slot:(e.targetSlot??slot);
   const unit=board?.[side]?.[slot];
   const id=e.cardId??e.actorId??unit?.id??unit?.cardId;
   let profile=profileFor(id,e.type);
   if(e.type==='status'){
     if(e.effect==='stun')profile=profileFor(id,'stun');
     if(e.effect==='antiheal')profile={...profile,shape:'cross',impact:'seal',color:'#b8ee7f'};
     if(e.effect==='nyx')profile={...profile,shape:'spike',impact:'plates'};
     if(e.effect==='slardar')profile={...profile,shape:'trident',impact:'splash',color:'#7ad2ee'};
   }
   if(e.type==='shield'&&id==='treant')profile={...profile,shape:'root',impact:'splinters',color:'#a7d57a'};
   if(e.type==='shield'&&id==='mars')profile={...profile,impact:'bronze',color:'#fa9b69'};
   if(e.type==='passive'&&(e.effect==='illusion'||e.effect==='illusion-block'))profile=profileFor(id,'shield');
   if(e.type==='heal'&&id==='weaver')profile={...profile,shape:'thread',impact:'thread'};
   return [{...e,side,slot,targetSide,targetSlot,id,profile}];
 });
}
let audio;
export function unlockSound(){
 try{
   const Constructor=globalThis.AudioContext??globalThis.webkitAudioContext;
   if(!Constructor)return;
   audio??=new Constructor();
   if(audio.state==='suspended')audio.resume().catch(()=>{});
 }catch{}
}
function tone(p,amp=.026){
 if(!audio||audio.state!=='running')return;
 try{
   const t=audio.currentTime, o=audio.createOscillator(),gain=audio.createGain();
   o.type=['cleave','crack','plunge','sweep','gravity'].includes(p.curve)?'triangle':p.curve==='rail'?'square':'sine';
   o.frequency.setValueAtTime(p.hz,t);o.frequency.exponentialRampToValueAtTime(p.hz*.48,t+.095);
   gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(amp,t+.014);gain.gain.exponentialRampToValueAtTime(.0001,t+.14);
   o.connect(gain);gain.connect(audio.destination);o.start(t);o.stop(t+.15);
 }catch{}
}
function rectCenter(el){
 const r=el?.getBoundingClientRect?.();
 return r&&r.width>0&&r.height>0?{x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height}:null;
}
function pose(curve,dir,reduced){
 if(reduced)return [{filter:'brightness(1)'},{filter:'brightness(1.35)'},{filter:'brightness(1)'}];
 const melee=['cleave','thrust','diagonal','plunge','sweep','lunge','pounce','highpounce','crack','blink'].includes(curve);
 const signs={cleave:-13,thrust:1,diagonal:11,plunge:-6,sweep:17,lunge:-2,pounce:-11,highpounce:-13,crack:8,blink:-5};
 const spin=signs[curve]??({rail:2,needle:-3,spiral:8,duet:2,orbit:-8,tether:5,gravity:10}[curve]??4);
 const leap=curve.includes('pounce')?-12:curve==='rise'?4:0;
 const pre=melee?5:3,post=melee?9:2;
 return [
 {transform:'translate(0,0) rotate(0)',offset:0},
 {transform:'translate('+-dir*pre+'px,0) rotate('+dir*spin+'deg)',offset:.28},
 {transform:'translate('+dir*post+'px,'+leap+'px) rotate('+(-dir*spin*.36)+'deg)',filter:'brightness(1.22)',offset:.6},
 {transform:'translate(0,0) rotate(0)',filter:'brightness(1)',offset:1}
 ];
}
function chargePose(reduced){
 if(reduced)return pose('',1,true);
 return [
   {transform:'scale(1)',filter:'brightness(1)',offset:0},
   {transform:'scale(.96)',filter:'brightness(1.35)',offset:.27},
   {transform:'scale(1.065)',filter:'brightness(1.33)',offset:.54},
   {transform:'scale(1)',filter:'brightness(1)',offset:1}
 ];
}
function abilityRune(ctx,cue,coords,q,{target=false,reduced=false}={}){
 const {sig,kind}=cue, radius=Math.min(coords.w,coords.h)*.49;
 const color=kind==='blocked'?'#f68bb2':sig.color;
 const t=target?clamp((q-.50)/.46):q;
 if(target&&q<.51)return;
 const envelope=target?(1-t)*.83:clamp(t*9)*Math.pow(1-t,.72)*.90;
 if(envelope<.01)return;
 ctx.save();ctx.translate(coords.x,coords.y);ctx.globalAlpha=envelope;
 ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=target?1.4:2;
 if(target){
   const r=radius*(.54+.72*ease(t));
   ellipse(ctx,0,coords.h*.23,r,Math.max(1,r*.48));
   ctx.scale(.68,.68);glyph(ctx,sig.shape,reduced?0:t);
 }else{
   if(!reduced&&kind!=='blocked')ctx.rotate(t*.75*sig.spin);
   const r=radius*(reduced?.96:.63+.58*Math.sin(Math.min(t*1.65,1)*Math.PI*.78));
   for(let i=0;i<sig.rings;i++){
     const rr=r-i*4;
     if(rr>1) ellipse(ctx,0,0,rr,rr*(.65+i*.07));
   }
   for(let i=0;i<sig.rays;i++){
     const a=i*TAU/sig.rays,x=Math.cos(a),y=Math.sin(a);
     line(ctx,[[x*r*.72,y*r*.49],[x*r*1.04,y*r*.72]]);
     if(kind==='cast'&&!reduced)round(ctx,x*r*1.13,y*r*.8,1.3,true);
   }
   if(kind==='blocked'){line(ctx,[[-10,-10],[10,10]]);line(ctx,[[10,-10],[-10,10]]);}
   else{ctx.scale(.71,.71);glyph(ctx,sig.shape,reduced?0:t);}
 }
 ctx.restore();
}
export function playBattleFx({events=[],board,resolveSlot,duration=750,reduced=false,sound=true}={}){
 if(typeof document==='undefined'||typeof resolveSlot!=='function')return ()=>{};
 reduced=Boolean(reduced||globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
 const cues=abilityCues(events,board).map(c=>{
   const el=resolveSlot(c.side,c.slot), origin=rectCenter(el);
   const targets=c.targets.filter(t=>t.side!==c.side||t.slot!==c.slot)
     .map(t=>rectCenter(resolveSlot(t.side,t.slot))).filter(Boolean);
   return origin?{...c,el,origin,targetPoints:targets}:null;
 }).filter(Boolean).slice(0,20);
 // Mana is awarded on frame resolution, not during the initial attack animation.
 const list=visualEvents(events,board).filter(e=>e.type!=='mana'&&e.type!=='transfer').map(e=>{
   const a=resolveSlot(e.side,e.slot), b=resolveSlot(e.targetSide,e.targetSlot)??a;
   const from=rectCenter(a),to=rectCenter(b);
   return from&&to?{...e,a,b,from,to}:null;
 }).filter(Boolean).slice(0,32);
 if(!list.length&&!cues.length)return ()=>{};
 const nt=clamp(duration,160,2600),fx=nt*(reduced?.49:.9),anim=[];
 const seen=new Set(),pending=new Set();
 for(const c of cues)if(c.kind==='cast'||c.kind==='miss'||c.kind==='blocked'){seen.add(c.el);try{if(c.el.animate)anim.push(c.el.animate(chargePose(reduced),{duration:fx*.84,easing:'ease-in-out'}))}catch{}}
 const timer=(fn,t)=>{const h=setTimeout(()=>{pending.delete(h);fn();},t);pending.add(h);};
 for(const e of list){
   if(!seen.has(e.a)&&['attack','cast','passive'].includes(e.type)){
     seen.add(e.a);
     try{if(e.a.animate)anim.push(e.a.animate(pose(e.profile.curve,e.to.x>=e.from.x?1:-1,reduced),{duration:fx*.76,easing:'ease-in-out'}));}catch{}
   }
 }
 const quiet=list.filter(v=>v.type==='attack'||v.type==='cast'||v.type==='passive');
 if(sound&&quiet.length){
   // Cap simultaneous tones to avoid a loud spike in full-board turns.
   const ordered=[...quiet.filter(e=>e.type==='cast'),...quiet.filter(e=>e.type!=='cast')].slice(0,3);
   ordered.forEach((v,i)=>timer(()=>tone(v.profile,.022/Math.sqrt(ordered.length)),fx*.44+i*15));
 }
 const canvas=document.createElement('canvas'),dpr=Math.min(globalThis.devicePixelRatio??1,1.6);
 const w=globalThis.innerWidth||document.documentElement.clientWidth,h=globalThis.innerHeight||document.documentElement.clientHeight;
 canvas.width=w*dpr;canvas.height=h*dpr;
 canvas.setAttribute('aria-hidden','true');
 canvas.setAttribute('data-battle-fx',cues.map(c=>c.id+':'+c.kind).join(' '));
 canvas.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:18;contain:strict;';
 document.body.appendChild(canvas);
 const ctx=canvas.getContext('2d');
 if(!ctx){canvas.remove();return ()=>{for(const t of pending)clearTimeout(t);};}
 ctx.scale(dpr,dpr);
 const begin=performance.now();
 let rid=0;let alive=true;
 function tick(now){
   if(!alive)return;
   const q=clamp((now-begin)/fx);
   ctx.clearRect(0,0,w,h);
   for(const c of cues){abilityRune(ctx,c,c.origin,q,{reduced});if(c.kind==='cast')for(const pt of c.targetPoints)abilityRune(ctx,c,pt,q,{target:true,reduced});}
   for(const e of list){
     const p=e.profile,from=e.from,to=e.to;
     const isCast=e.type==='cast', launch=isCast?.23:.11;
     const t=clamp((q-launch)/(.66-launch));
     if(!reduced&&q>=launch&&q<.69){
       const at=trajectory(p.curve,t,from,to);
       const prior=trajectory(p.curve,Math.max(0,t-.021),from,to);
       const direction=at.x===prior.x&&at.y===prior.y?(to.x>=from.x?0:Math.PI):Math.atan2(at.y-prior.y,at.x-prior.x);
       ctx.save();ctx.strokeStyle=p.color;ctx.fillStyle=p.color;ctx.lineWidth=p.large?2.45:1.75;
       ctx.lineCap='round';ctx.lineJoin='round';
       const n=p.curve==='rail'?9:12;
       ctx.globalAlpha=.44*clamp(q*7);
       let pts=Array.from({length:n+1},(_,i)=>trajectory(p.curve,Math.max(0,t-(n-i)*(p.curve==='tether'?.06:.025)),from,to));
       line(ctx,pts.map(v=>[v.x,v.y]));
       if(['paired','fan','wave','ribbon','crosswave','windfork','landbreak'].includes(p.curve)){
         ctx.globalAlpha=.31;ctx.strokeStyle=['paired','crosswave'].includes(p.curve)?'#ffaf84':p.color;
         line(ctx,pts.map((v,i)=>[v.x,v.y+Math.sin(i/n*Math.PI)*12]));
         if(p.curve==='fan')line(ctx,pts.map((v,i)=>[v.x,v.y-Math.sin(i/n*Math.PI)*14]));
       }
       ctx.translate(at.x,at.y);ctx.rotate(direction);ctx.globalAlpha=.93*clamp(q*8);
       const size=p.large?1.26:.9;
       ctx.scale(size,size);
       glyph(ctx,p.shape,t);
       ctx.restore();
     }
     if(q>.54||reduced)drawImpact(ctx,p,reduced?q:clamp((q-.54)/.46),to.x,to.y);
   }
   if(q<1)rid=requestAnimationFrame(tick);
   else{alive=false;canvas.remove();}
 }
 rid=requestAnimationFrame(tick);
 return ()=>{
   alive=false;cancelAnimationFrame(rid);canvas.remove();
   for(const h of pending)clearTimeout(h);
   for(const a of anim)a.cancel?.();
 };
}
