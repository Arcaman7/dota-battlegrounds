import {GOLDEN_BONUS,CAST_MANA} from '../client/game-values.mjs';
import { CARD_BY_ID, RUNE_DEFS, SYNERGIES } from '../client/cards.mjs';

export const MAX_TICKS = 8;
const SIZE = 6;
const near = [[1], [0,2], [1]];
const range = [0,1,2,3,4,5];
const order = (a,b) => a.slot - b.slot || a.side - b.side;
const at = (u,side,slot) => u[side]?.[slot] ?? null;
const live = (x) => !!x && x.hp > 0;
const front = (u) => u.slot % 2 === 0;
const lane = (u) => Math.floor(u.slot / 2);
const upgrade = (u,a,b) => u.upgraded ? b : a;
const name = (u) => u?.card.name ?? '';
const coords = (u) => u ? { side:u.side, slot:u.slot, cardId:u.id, actorId:u.id, actorUid:u.uid } : {};
const targetCoords = (u) => u ? { targetSide:u.side, targetSlot:u.slot, targetId:u.id, targetUid:u.uid } : {};
const event = (type,actor,target,amount,text,extra={}) => ({type,...coords(actor),...targetCoords(target),amount,text,...extra});
const toUnit = (raw,side,slot) => {
  const d = raw && typeof raw.id === 'string' && Object.hasOwn(CARD_BY_ID,raw.id) ? CARD_BY_ID[raw.id] : null;
  if (!d) return null;
  const upgraded = !!raw.upgraded;
  const hp = d.hp + (upgraded ? GOLDEN_BONUS : 0);
  return { uid:String(raw.uid ?? (side + ':' + slot)), id:d.id, upgraded, side, slot, card:d, hp, maxHp:hp, atk:d.atk + (upgraded ? GOLDEN_BONUS : 0), mana:0, spent:false, shields:[], uses:0, antiheal:-1, stun:-1, nyx:false, slardar:null, illusion:false, regen:false, ambushMark:false };
};
const publicBoard = (u,tick) => u.map(side => side.map(x => live(x) ? ({
  uid:x.uid, id:x.id, upgraded:x.upgraded, hp:x.hp, maxHp:x.maxHp, atk:x.atk, mana:x.mana,
  shield:x.shields.reduce((a,s)=>a+s.left,0),
  spent:x.spent, castUsed:x.spent, statuses:[
    ...(x.stun>=tick+1 ? ['stunned'] : []),
    ...(x.antiheal>=tick && x.antiheal>=0 ? ['antiheal'] : []),
    ...(x.nyx ? ['nyx'] : []),
    ...(x.slardar && tick < 1 ? ['slardar'] : []),
    ...(x.illusion ? ['illusion'] : []),
    ...(x.ambushMark && tick < 2 ? ['ambush'] : []),
  ]
}) : null));
const pairsOf = (u) => u.map(side => near.map((_,n)=>{
  const f=side[n*2], r=side[n*2+1];
  return live(f) && live(r) && Object.hasOwn(SYNERGIES,f.card.role) && f.card.role===r.card.role && f.id!==r.id
    ? {f,r,role:f.card.role,used:false,mark:null} : null;
}));
export function synergyForLane(cards) {
  const a=cards?.[0], b=cards?.[1];
  const ra=a && CARD_BY_ID[a.id]?.role, rb=b && CARD_BY_ID[b.id]?.role;
  return ra && Object.hasOwn(SYNERGIES,ra) && ra===rb && a.id!==b.id ? {role:ra,...SYNERGIES[ra]} : null;
}
function runeFor(list,side) {
  // Stable contract is an array, retaining support for indexed objects too.
  const r=list?.[side];
  return r && Object.hasOwn(RUNE_DEFS, r.id) && r.uid!=null ? r : null;
}

function simulatePhase(board,pairs,tick,pre,assigned) {
  const units=board.flat().filter(live).sort(order);
  const started=new Set(units);
  const activePairs=pairs.flat().filter(p=>p && !p.used && started.has(p.f) && started.has(p.r));
  const e=[], packets=[], modifiers=[], heals=[], statusMods=[], attacks=new Map();
  const unit=(s,i)=>{const a=at(board,s,i);return started.has(a)?a:null;};
  const slotFor=(s,n,k)=>unit(s,n*2+k);
  const foeF=(a,n=lane(a))=>slotFor(1-a.side,n,0);
  const foeR=(a,n=lane(a))=>slotFor(1-a.side,n,1);
  const closest=(a,n=lane(a))=>foeF(a,n)||foeR(a,n);
  const partner=(a)=>unit(a.side, a.slot^1);
  const addShield=(a,t,x,expires)=>{if(t)modifiers.push(()=>{t.shields.push({left:x,expires});e.push(event('shield',a,t,x,`${name(a)}: щит ${x} для ${name(t)}`,{expires}));});};
  const addMana=(a,t,x,label='мана')=>{if(t?.card.active && !t.spent){const n=Math.min(x,CAST_MANA-t.mana);if(n>0){t.mana+=n;e.push(event('mana',a,t,n,`${name(t)}: +${n} к мане`,{effect:label}));}}};
  const addHeal=(a,t,x,extra={})=>{if(t)heals.push({a,t,x,extra});};
  const applyHeal=(a,t,x,extra={})=>{
    if(!live(t)||t.antiheal>=tick)return 0;
    const gain=Math.min(x,t.maxHp-t.hp);
    if(gain>0){t.hp+=gain;e.push(event('heal',a,t,gain,`${name(t)}: +${gain} здоровья`,extra));}
    return gain;
  };
  const damage=(a,t,x,type='cast',flags={})=>{
    if(!t||x<=0)return null;
    const ev=event(type,a,t,x,`${name(a)} → ${name(t)}: ${x}`,flags.effect ? {effect:flags.effect} : {});
    e.push(ev);
    const p={a,t,x,originalTarget:t,type,ev,aoe:!!flags.aoe};
    packets.push(p);
    return p;
  };
  const previewCast=(a,t,effect=null)=>e.push(event('cast',a,t,0,t?`${name(a)} применяет способность`:`${name(a)}: способность без цели`,{effect,miss:!t}));
  const wound=(x)=>x.maxHp-x.hp;
  const stun=(a,t)=>{ if(t)statusMods.push({a,t,kind:'stun',until:tick+1}); };
  const ant=(a,t,until)=>{ if(t)statusMods.push({a,t,kind:'antiheal',until}); };

  if(pre){
    for(let s=0;s<2;s++){
      const r=runeFor(assigned,s);
      const target=r && board[s].find(u=>live(u)&&u.uid===String(r.uid));
      if(!target)continue;
      if(r.id==='arcane')modifiers.push(()=>addMana(target,target,1,'arcane'));
      if(r.id==='illusion')modifiers.push(()=>{target.illusion=true;e.push(event('passive',target,target,0,'Руна иллюзии',{effect:'illusion'}));});
      if(r.id==='regen')target.regen=true;
    }
    for(const a of units){
      const b=partner(a);
      switch(a.id) {
        case 'axe': if(front(a))addShield(a,a,upgrade(a,2,4),1);break;
        case 'treant': if(front(a))addShield(a,b,upgrade(a,2,3),upgrade(a,1,2));break;
        case 'maiden': modifiers.push(()=>addMana(a,b,upgrade(a,1,2),'maiden'));break;
        case 'bounty': damage(a,foeR(a),upgrade(a,2,3),'passive',{effect:'ambush'});break;
        case 'slardar': {const t=closest(a);if(t)modifiers.push(()=>{t.slardar={a,x:upgrade(a,1,2)};e.push(event('status',a,t,0,`Slardar: метка на ${name(t)}`,{effect:'slardar'}));});break;}
        case 'nyx': {const t=foeR(a)||(a.upgraded?closest(a):null);if(t){modifiers.push(()=>{t.nyx=true;e.push(event('status',a,t,0,`Nyx: метка на ${name(t)}`,{effect:'nyx'}));});if(a.upgraded)damage(a,t,1,'passive',{effect:'nyx'});}break;}
        case 'mars': if(front(a)){addShield(a,a,upgrade(a,2,4),2);addShield(a,b,upgrade(a,2,3),2);}break;
        case 'io': if(b){modifiers.push(()=>{const n=upgrade(a,1,2);b.atk+=n;e.push(event('passive',a,b,n,`Io: +${n} к атаке ${name(b)}`,{effect:'attack-buff'}));});addShield(a,b,upgrade(a,2,4),1);}break;
      }
    }
  } else {
    for(const a of units) {
      if(a.stun===tick){e.push(event('skip',a,a,0,`${name(a)} пропускает действие из-за оглушения`,{effect:'stunned'}));continue;}
      if(a.card.active && !a.spent && a.mana>=CAST_MANA) {
        a.spent=true; a.mana=0;
        e.push(event('mana-spent',a,a,CAST_MANA,`${name(a)}: −${CAST_MANA} маны на способность`));
        if(a.nyx){a.nyx=false;e.push(event('cancel',a,a,0,`Nyx отменяет способность ${name(a)}`,{effect:'nyx'}));continue;}
        const opponent=closest(a), back=foeR(a), forward=foeF(a), ally=partner(a);
        const foes=[forward,back].filter(Boolean);
        const neighbors=near[lane(a)].map(n=>closest(a,n)).filter(Boolean);
        switch (a.id) {
          case 'zeus': if(!damage(a,opponent,upgrade(a,4,6)))previewCast(a,null);break;
          case 'lina': if(!foes.length)previewCast(a,null); for(const t of foes)damage(a,t,upgrade(a,2,3),'cast',{aoe:true});break;
          case 'phantom': if(!damage(a,back||forward,back?upgrade(a,5,7):upgrade(a,3,4)))previewCast(a,null);break;
          case 'dazzle': previewCast(a,ally,'shield');addShield(a,ally,upgrade(a,4,6),tick+(a.upgraded?1:0));break;
          case 'omni': previewCast(a,ally||(a.upgraded?a:null),'heal');addHeal(a,ally,upgrade(a,3,5));if(a.upgraded)addHeal(a,a,2);break;
          case 'tide': {const t=forward || (a.upgraded?back:null);if(damage(a,t,upgrade(a,2,3)))stun(a,t);else previewCast(a,null);break;}
          case 'jakiro': if(!foes.length)previewCast(a,null); for(const t of foes)damage(a,t,upgrade(a,2,3),'cast',{aoe:true});stun(a,opponent);break;
          case 'slark': {const t=near[lane(a)].map(n=>foeR(a,n)).find(Boolean);if(!damage(a,t||(a.upgraded?opponent:null),t?upgrade(a,4,6):3))previewCast(a,null);break;}
          case 'witch': {if(!damage(a,opponent,upgrade(a,1,2)))previewCast(a,ally,ally?'heal':null);addHeal(a,ally,upgrade(a,3,5));break;}
          case 'wind': {const splash=front(a)?[]:neighbors;const main=damage(a,opponent,upgrade(a,4,5),'cast',{aoe:!front(a)});for(const t of splash)damage(a,t,upgrade(a,2,3),'cast',{aoe:true});if(!main&&!splash.length)previewCast(a,null);break;}
          case 'shaker': {const main=damage(a,forward,upgrade(a,3,4),'cast',{aoe:true});for(const t of neighbors)damage(a,t,upgrade(a,2,3),'cast',{aoe:true});if(!main&&!neighbors.length)previewCast(a,null);break;}
          case 'weaver': {const t=back||(a.upgraded?forward:null);if(!damage(a,t,back?upgrade(a,5,7):3))previewCast(a,null);addHeal(a,a,upgrade(a,2,3));break;}
          case 'oracle': {
            const n=lane(a);
            const t=units.filter(x=>x!==a&&x.side===a.side&&(lane(x)===n||near[n].includes(lane(x)))).sort((x,y)=>wound(y)-wound(x)||Number(lane(y)===n)-Number(lane(x)===n)||order(x,y))[0];
            previewCast(a,t,'shield');addShield(a,t,upgrade(a,4,6),tick+(a.upgraded?1:0));break;
          }
          case 'enigma': if(!foes.length)previewCast(a,null);for(const t of foes){if(a.upgraded)damage(a,t,2,'cast',{aoe:true,effect:'stun'});else previewCast(a,t,'stun');stun(a,t);}break;
          case 'invoker': {
            const t=neighbors.sort((x,y)=>x.hp-y.hp||order(x,y))[0];
            const main=damage(a,opponent,upgrade(a,4,6),'cast',{aoe:true});
            const other=damage(a,t,upgrade(a,4,5),'cast',{aoe:true});
            if(!main&&!other)previewCast(a,null);break;
          }
        }
        continue;
      }
      const f=foeF(a),r=foeR(a);
      let t=f||r, x=a.atk;
      if(!t)continue;
      const isBack=!front(a);
      let flavor=null;
      if(a.id==='drow'&&isBack&&partner(a)){x+=upgrade(a,1,2);flavor='frost';}
      if(a.id==='sniper'&&isBack&&!f&&a.uses===0){x+=upgrade(a,2,4);a.uses++;flavor='exposed';}
      if(a.id==='clinkz'&&isBack&&!partner(a)&&a.uses===0){x+=upgrade(a,2,4);a.uses++;flavor='ashes';}
      if(a.id==='riki'&&isBack&&f&&r&&a.uses<upgrade(a,1,2)){t=r;a.uses++;flavor='blink';}
      const p=damage(a,t,x,'attack',{effect:flavor});
      if(p)attacks.set(a,p);
      if(a.id==='viper'&&p&&a.uses===0){a.uses++;ant(a,t,upgrade(a,tick+1,MAX_TICKS));}
      if(a.id==='medusa'&&isBack&&f&&r&&t===f&&a.uses===0){a.uses++;damage(a,r,upgrade(a,3,5),'attack',{effect:'split-shot'});}
    }
  }

  // Defenses are applied before any damage, even when their caster will fall.
  for(const f of modifiers)f();

  if(!pre)for(const p of activePairs.filter(p=>p.role==='ranged')){
    const f=attacks.get(p.f),r=attacks.get(p.r);
    if(f&&r&&f.t===r.t){p.used=true;r.x++;e.push(event('synergy',p.r,r.t,1,'Перекрёстный огонь',{effect:'ranged'}));}
  }
  for(const g of activePairs.filter(p=>p.role==='guard')){
    const p=packets.filter(p=>p.t===g.r&&!p.aoe&&p.x>0).sort((a,b)=>b.x-a.x||order(a.a,b.a))[0];
    if(p){g.used=true;p.t=g.f;
      e.push(event('redirect',g.f,g.r,p.x,`${name(g.f)} прикрывает ${name(g.r)}`,{effect:'guard',packetSourceSide:p.a.side,packetSourceSlot:p.a.slot}));
      Object.assign(p.ev,targetCoords(g.f),{redirected:true,originalTargetSide:g.r.side,originalTargetSlot:g.r.slot});
    }
  }
  if(tick<=2)for(const p of activePairs.filter(p=>p.role==='assassin')){
    const expected=foeR(p.f);
    if(!expected)continue;
    for(const a of packets.filter(a=>(a.a===p.f||a.a===p.r)&&a.t===expected&&!a.aoe&&a.x>0).sort((x,y)=>order(x.a,y.a))){
      if(!p.mark){ p.mark={target:expected,actor:a.a}; expected.ambushMark=true;
        e.push(event('synergy',a.a,expected,0,'Двойная засада: тыл отмечен',{effect:'assassin-mark'}));}
      else if(p.mark.target===expected&&p.mark.actor!==a.a){
        p.used=true;expected.ambushMark=false;a.x++;
        e.push(event('synergy',a.a,expected,1,'Двойная засада: +1 к урону',{effect:'assassin'}));
        break;
      }
    }
  }
  for(const p of packets){
    p.ev.amount=p.x;p.ev.text=`${name(p.a)} → ${name(p.t)}: ${p.x}`;
    if(p.t.illusion&&p.x>0){
      p.t.illusion=false;
      const n=Math.min(2,p.x);p.x-=n;
      e.push(event('passive',p.t,p.t,n,`Иллюзия поглотила ${n}`,{effect:'illusion-block'}));
    }
  }
  const wounded=new Set();
  for(const t of units){
    const hits=packets.filter(p=>p.t===t&&p.x>0);
    if(!hits.length)continue;
    let total=hits.reduce((a,p)=>a+p.x,0);
    if(tick===1&&t.slardar){const s=t.slardar; t.slardar=null;total+=s.x; e.push(event('passive',s.a,t,s.x,`Метка Slardar: +${s.x} урона`,{effect:'slardar'}));}
    if(!pre&&t.id==='bristle'&&front(t)&&tick<=upgrade(t,2,3)){
      const reduced=Math.min(total,upgrade(t,2,3));total-=reduced;
      e.push(event('passive',t,t,reduced,`Bristleback поглотил ${reduced}`,{effect:'bristle'}));
    }
    t.shields.sort((a,b)=>a.expires-b.expires);
    for(const sh of t.shields){
      if(total<=0)break;
      const p=Math.min(total,sh.left);sh.left-=p;total-=p;
      if(p)e.push(event('block',t,t,p,`${name(t)}: щит поглотил ${p}`,{effect:'shield'}));
    }
    if(total>0){
      const lost=Math.min(t.hp,total);t.hp-=lost; wounded.add(t);
      e.push(event('damage',hits[0].a,t,lost,`${name(t)}: −${lost} здоровья`,{hp:t.hp,incoming:total}));
    }
  }
  for(const t of units) if(!live(t))e.push(event('death',t,t,0,`${name(t)} выбыл`));

  if(!pre){
    // Stuns/debuffs take effect after current resolution; prior antiheal is respected.
    for(const h of heals)applyHeal(h.a,h.t,h.x,h.extra);
    for(const p of activePairs.filter(p=>p.role==='support'&&live(p.f)&&live(p.r))){
      const t=[p.f,p.r].filter(t=>wounded.has(t)&&t.antiheal<tick&&wound(t)>0).sort((x,y)=>wound(y)-wound(x)||order(x,y))[0];
      if(t&&applyHeal(t===p.f?p.r:p.f,t,2,{effect:'support'})){
        p.used=true;e.push(event('synergy',t===p.f?p.r:p.f,t,2,'Запас сил',{effect:'support'}));
      }
    }
    for(const s of statusMods)if(live(s.t)){
      if(s.kind==='stun')s.t.stun=Math.max(s.t.stun,s.until);
      if(s.kind==='antiheal')s.t.antiheal=Math.max(s.t.antiheal,s.until);
      e.push(event('status',s.a,s.t,0,`${name(s.t)}: ${s.kind==='stun'?'оглушение':'запрет лечения'}`,{effect:s.kind,expires:s.until}));
    }
    // A front mage's earned point can be donated only after ordinary mana.
    const candidates=new Map(activePairs.filter(p=>p.role==='mage'&&p.f.card.active&&p.r.card.active&&
      live(p.f)&&live(p.r)&&!p.f.spent&&attacks.has(p.f)).map(p=>[p.f,p]));
    for(const [a] of attacks)if(live(a)&&a.card.active&&!a.spent&&!candidates.has(a))addMana(a,a,1);
    for(const [a,p] of candidates){
      if(!p.r.spent&&p.r.mana<CAST_MANA){
        addMana(a,p.r,1,'mage');p.used=true;
        e.push(event('synergy',a,p.r,1,'Передача искры',{effect:'mage'}));
      }else addMana(a,a,1);
    }
    if(tick===1)for(const a of units.filter(a=>a.regen)){
      a.regen=false;
      applyHeal(a,a,3,{effect:'regen'});
    }
  }

  for(const a of units)a.shields=a.shields.filter(sh=>sh.left>0&&sh.expires>tick);
  return e;
}

export function resolveBattle(boards, {runes}={}) {
  const board=[0,1].map(s=>range.map(i=>toUnit(boards?.[s]?.[i],s,i)));
  const pairs=pairsOf(board);
  const initial=publicBoard(board,-1);
  const frames=[];
  const prep=simulatePhase(board,pairs,0,true,runes);
  frames.push({tick:0,events:prep,board:publicBoard(board,0)});
  for(let tick=1;tick<=MAX_TICKS;tick++){
    if(!board.every(b=>b.some(live)))break;
    const actions=simulatePhase(board,pairs,tick,false,runes);
    if(actions.length===0)break;
    frames.push({tick,events:actions,board:publicBoard(board,tick)});
  }
  const lanes=near.map((_,l)=>{
    const seen=board.map(b=>live(b[2*l])||live(b[2*l+1]));
    return seen[0]===seen[1]?null:seen[0]?0:1;
  });
  const wins=[0,1].map(s=>lanes.filter(l=>l===s).length);
  return {initial,frames,wins,lanes};
}
export default resolveBattle;
