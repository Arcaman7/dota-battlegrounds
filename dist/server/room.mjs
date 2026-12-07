import {SHOP_WEIGHTS,SHOP_SLOTS,forcedShopTier,eligibleShopWeights} from '../client/shop-odds.mjs';
import {GOLDEN_COPIES,findNormalCopy,isNormalCopy} from '../client/golden.mjs';
import {HERO_COST,ROUND_LIMIT,STARTING_THRONE_HP} from '../client/game-values.mjs';
import { serverBattleTiming } from '../client/battle-clock.mjs';
import { CARDS,CREEP_IDS,isCreep } from '../client/cards.mjs';
import { resolveBattle } from './battle.mjs';
export const TIMES=Object.freeze({waiting:60000,runes:8000,shop:45000,result:30000,heartbeat:12000,online:30000});
export {SHOP_WEIGHTS};
export const SHOP_SIZES=Object.freeze(Array(5).fill(SHOP_SLOTS));
const unlockedAt=[1,2,4,6,8], costs=[5,7,8,9], runes=['illusion','arcane','regen'], runesAt=new Set([3,6,9]);
const cards=Array.isArray(CARDS)?CARDS:Object.values(CARDS), byId=Object.fromEntries(cards.map(c=>[c.id,c]));
const tierIds=Array.from({length:5},(_,i)=>cards.filter(c=>+c.tier===i+1).map(c=>c.id)), arr=n=>Array(n).fill(null);
export class RuleError extends Error{constructor(message,status=409){super(message);this.status=status}}
const req=(ok,msg,status)=>{if(!ok)throw new RuleError(msg,status)}, bad=msg=>{throw new RuleError(msg,400)};
export function randomInt(max){
  if(!Number.isSafeInteger(max)||max<1||max>0x100000000)throw new RangeError('Random bound');
  const bound=Math.floor(0x100000000/max)*max;let n;
  do{n=crypto.getRandomValues(new Uint32Array(1))[0]}while(n>=bound);
  return n%max;
}
export function randomKey(){return [...crypto.getRandomValues(new Uint8Array(16))].map(x=>x.toString(16).padStart(2,'0')).join('')}
export function emptyRoom(){return {phase:'empty',seats:[null,null],matchId:null,round:0,deadline:null,hp:[STARTING_THRONE_HP,STARTING_THRONE_HP],runeOffer:[],runeChooser:null,runeTie:0,battle:null,winner:null,reason:null,history:[],seq:0}}
export function seatOf(r,token){return token?r.seats.findIndex(s=>s?.token===token):-1}
export function safeName(n,s){
  const v=typeof n==='string'?n.trim().normalize('NFC').replace(/[<>&\p{Cc}\p{Cf}]/gu,'').trim():'';
  return [...v].slice(0,24).join('') || `Игрок ${s+1}`;
}
function player(token,name,lastSeen){return {token,name,lastSeen,missed:0,acted:false,board:arr(6),bench:arr(6),creepRound:null,shop:[],shopId:null,tier:1,tierAge:0,upgradedThisRound:false,missShop:0,gold:0,frozen:false,ready:false,rune:null,rematch:false}}
function shuffle(a,rng){for(let i=a.length-1;i>0;i--){const j=rng(i+1);[a[i],a[j]]=[a[j],a[i]]}return a}
function shopDraw(tier,size,rng,{exclude=[],first=null}={}){
  const blocked=new Set(exclude);
  const pools=tierIds.map(t=>t.filter(id=>!blocked.has(id))),shelf=[];
  for(let i=0;i<size;i++){
    let pick=i===0?first:null;
    if(pick===null){
      const weights=eligibleShopWeights(tier,pools.map(ids=>ids.length));
      const total=weights.reduce((n,w)=>n+w,0);
      if(!total)break;
      let choice=rng(total);
      pick=weights.findIndex(w=>w>0&&(choice-=w)<0);
    }
    const card=pools[pick].splice(rng(pools[pick].length),1)[0];shelf.push(card);
  }
  return shelf;
}
export function rollShop(tier,miss,rng=randomInt) {
  const shelf=shopDraw(tier,SHOP_SLOTS,rng,{first:forcedShopTier(tier,miss)});
  return {shelf:shuffle(shelf,rng),miss:shelf.some(id=>+byId[id].tier===tier)?0:miss+1};
}
function expandLegacyShelf(p,rng){
  if(p.shop.length>=SHOP_SLOTS||!p.shopId)return false;
  // Leave old positions and sold slots intact, even if the shelf is frozen.
  // Legacy saves don't store sold IDs; prefer not to re-offer heroes already owned.
  const offered=p.shop.filter(Boolean),need=SHOP_SLOTS-p.shop.length;
  const owned=p.shop.includes(null)?[...p.board,...p.bench].filter(Boolean).map(u=>u.id):[];
  const more=shopDraw(p.tier,need,rng,{exclude:[...offered,...owned]});
  if(more.length<need)more.push(...shopDraw(p.tier,need-more.length,rng,{exclude:[...offered,...more]}));
  p.shop.push(...more);
  if(more.some(id=>byId[id].tier===p.tier))p.missShop=0;
  return true;
}
const seq=r=>`${r.matchId}.${++r.seq}`;
function refill(p,r,rng){const {shelf,miss}=rollShop(p.tier,p.missShop,rng);p.shop=shelf;p.shopId=seq(r);p.missShop=miss;p.frozen=false}
export const upgradeCost=p=>p.tier<5?Math.max(3,costs[p.tier-1]-p.tierAge):null;
const canUpgrade=(p,r)=>p.tier<5&&!p.upgradedThisRound&&r.round>=unlockedAt[p.tier]&&p.gold>=upgradeCost(p);
function removeCreeps(p){
  for(const zone of ['board','bench']) p[zone]=p[zone].map(u=>isCreep(u)?null:u);
}
function prepareCreeps(r,p){
  let changed=false;
  while(p.bench.length<6){p.bench.push(null);changed=true;}
  if(r.phase==='shop'&&p.creepRound!==r.round){
    removeCreeps(p);
    for(let i=0;i<2;i++)p.bench[4+i]={id:CREEP_IDS[i],uid:seq(r),upgraded:false};
    p.creepRound=r.round;changed=true;
  }
  return changed;
}
function startShop(r,at,rng){
  r.phase='shop';r.deadline=at+TIMES.shop;r.runeChooser=null;r.runeOffer=[];
  for(const p of r.seats){
    prepareCreeps(r,p);normalizeGoldenPairs(p);p.gold=Math.min(10,5+r.round);p.ready=false;p.acted=false;p.upgradedThisRound=false;
    if(p.frozen){expandLegacyShelf(p,rng);p.frozen=false;p.shopId=seq(r)}else refill(p,r,rng);
  }
}
function begin(r,at,rng,key){
  const seats=r.seats.map(s=>player(s.token,s.name,Math.max(s.lastSeen,at)));
  Object.assign(r,emptyRoom(),{seats,matchId:key(),round:1});
  startShop(r,at,rng);
}
function startRound(r,at,rng){
  r.round+=1;
  for(const p of r.seats){p.tierAge+=1;p.rune=null}
  if(!runesAt.has(r.round)){startShop(r,at,rng);return}
  r.runeOffer=shuffle([...runes],rng).slice(0,2);
  const recent=r.history.at(-1), lower=r.hp[0]===r.hp[1]?null:r.hp[0]<r.hp[1]?0:1;
  r.runeChooser=recent?.winner??lower??(r.runeTie++%2);r.phase='runes';r.deadline=at+TIMES.runes;
}
function chooseRune(r,id,at,rng){
  const s=r.runeChooser,other=r.runeOffer.find(x=>x!==id);
  r.seats[s].rune={id,uid:null};r.seats[1-s].rune={id:other,uid:null};startShop(r,at,rng);
}
function finish(r,winner,reason,at){for(const p of r.seats)if(p)removeCreeps(p);r.phase='ended';r.winner=winner;r.reason=reason;r.deadline=at+TIMES.result}
function beginBattle(r,at){
  for(const p of r.seats){p.ready=true;p.missed=p.acted||at-p.lastSeen<=TIMES.online?0:p.missed+1}
  const gone=r.seats.map(p=>p.missed>=2);
  if(gone[0]||gone[1]){finish(r,gone[0]===gone[1]?null:gone[0]?1:0,'abandoned',at);return}
  const b=resolveBattle(r.seats.map(p=>p.board),{runes:r.seats.map(p=>p.rune?.uid&&p.board.some(x=>x?.uid===p.rune.uid)?p.rune:null)});
  const [a,c]=b.wins,winner=a===c?null:a>c?0:1,damage=winner===null?0:2+Math.abs(a-c)+(r.round>=8?1:0),after=[...r.hp];
  if(winner!==null)after[1-winner]=Math.max(0,after[1-winner]-damage);
  const outcome={...b,winner,damage,after};
  const timing=serverBattleTiming(outcome,at,r.hp);
  r.battle={...outcome,...timing,round:r.round,id:`${r.matchId}:${r.round}`};
  r.deadline=timing.endsAt;r.phase='battle';
}
function concludeBattle(r,at,rng){
  const b=r.battle;r.hp=[...b.after];
  for(const p of r.seats)removeCreeps(p);
  r.history.push({round:r.round,winner:b.winner,damage:b.damage,hp:[...r.hp],wins:[...b.wins],lanes:[...b.lanes]});
  if(r.hp.some(n=>n===0)){finish(r,r.hp[0]===0?1:0,'throne',at);return}
  if(r.round>=ROUND_LIMIT){finish(r,r.hp[0]===r.hp[1]?null:r.hp[0]>r.hp[1]?0:1,'roundLimit',at);return}
  startRound(r,at,rng);
}
export function advance(r,now,rng=randomInt){
  let changed=false;
  for(const p of r.seats)if(p){
    changed=prepareCreeps(r,p)||changed;
    // Convert formerly allowed pairs during recruitment, never mid-battle.
    if(r.phase==='shop'){
      changed=normalizeGoldenPairs(p)||changed;
      changed=expandLegacyShelf(p,rng)||changed;
    }
  }
  for(let i=0;i<32&&r.deadline!==null&&now>=r.deadline;i++){
    const at=r.deadline;changed=true;
    if(r.phase==='waiting'||r.phase==='ended'){Object.assign(r,emptyRoom());break}
    if(r.phase==='runes'){chooseRune(r,r.runeOffer[0],at,rng);continue}
    if(r.phase==='shop'){beginBattle(r,at);continue}
    if(r.phase==='battle'){concludeBattle(r,at,rng);continue}
    break;
  }
  return changed;
}
export function touch(r,token,now){
  const s=seatOf(r,token);
  if(s<0||now-r.seats[s].lastSeen<TIMES.heartbeat)return false;
  r.seats[s].lastSeen=now;
  if(r.phase==='waiting')r.deadline=now+TIMES.waiting;
  return true;
}
export function join(r,token,name,now,rng=randomInt,key=randomKey){
  if(seatOf(r,token)>=0)return touch(r,token,now);
  req(r.phase==='empty'||r.phase==='waiting','Комната занята.');
  const s=r.seats.indexOf(null);req(s>=0,'Комната занята.');
  r.seats[s]=player(token,safeName(name,s),now);
  if(r.seats.every(Boolean))begin(r,now,rng,key);
  else{r.phase='waiting';r.deadline=now+TIMES.waiting}
  return true;
}
function loc(p,q){
  if(!q||!['board','bench'].includes(q.zone)||!Number.isInteger(q.slot)||q.slot<0||q.slot>=p[q.zone].length)bad('Неверная позиция карты.');
  return {zone:q.zone,slot:q.slot};
}
const pos=p=>['board','bench'].flatMap(zone=>p[zone].map((u,slot)=>({zone,slot,u})));
const get=(p,x)=>p[x.zone][x.slot],put=(p,x,u)=>p[x.zone][x.slot]=u;
const reserve=x=>x.zone==='bench'&&x.slot>=4;
const fits=(u,x)=>!u||x.zone==='board'||reserve(x)===isCreep(u);
function free(p,zone){const slot=(zone==='bench'?p[zone].slice(0,4):p[zone]).indexOf(null);return slot<0?null:{zone,slot}}
function normalizeGoldenPairs(p){
  const groups=new Map();
  for(const spot of pos(p)){
    if(reserve(spot)||!isNormalCopy(spot.u))continue;
    const copies=groups.get(spot.u.id)??[];
    copies.push(spot);groups.set(spot.u.id,copies);
  }
  let changed=false;
  for(const copies of groups.values()){
    const runeIndex=copies.findIndex(x=>x.zone==='board'&&x.u.uid===p.rune?.uid);
    if(runeIndex>0)copies.unshift(copies.splice(runeIndex,1)[0]);
    for(let i=0;i+GOLDEN_COPIES<=copies.length;i+=GOLDEN_COPIES){
      const keep=copies[i];
      put(p,keep,{...keep.u,upgraded:true});
      for(const remove of copies.slice(i+1,i+GOLDEN_COPIES))put(p,remove,null);
      changed=true;
    }
  }
  return changed;
}
function buyHero(r,p,id,to){
  const exists=findNormalCopy(p,id);
  const target=to!=null?loc(p,to):null;
  if(target){
    req(!reserve(target),'Эти места только для бесплатных крипов.');
    const occupied=get(p,target);
    req(!occupied||isNormalCopy(occupied,id),'Позиция занята.');
  }
  if(exists){
    // Preserve the deployed hero's slot, UID and equipped rune.
    // If reserved, an explicitly chosen empty field slot deploys the pair.
    const dest=exists.zone==='bench'&&target?.zone==='board'&&!get(p,target)?target:exists;
    const golden={...get(p,exists),upgraded:true};
    put(p,exists,null);put(p,dest,golden);
    return;
  }
  const dest=target??free(p,'bench')??free(p,'board');
  req(dest,'Нет свободного места для героя.');
  put(p,dest,{id,uid:seq(r),upgraded:false});
}
export function act(r,token,a,now,rng=randomInt,key=randomKey){
  const s=seatOf(r,token);req(s>=0,'Ты не участник этой партии.',403);
  const p=r.seats[s];if(typeof a.type!=='string')bad('Некорректное действие.');
  req(a.matchId===r.matchId&&a.round===r.round,'Партия или раунд изменились. Обновляю игру.');
  if(a.type==='leave'){
    if(r.phase==='waiting'||r.phase==='ended')Object.assign(r,emptyRoom());
    else if(r.phase!=='empty'){finish(r,1-s,'forfeit',now);p.rematch=false}
    else return false;
    return true;
  }
  if(a.type==='rematch'){
    req(r.phase==='ended','Реванш доступен только после партии.');
    p.rematch=a.ready!==false;p.lastSeen=now;
    if(r.seats.every(x=>x?.rematch))begin(r,now,rng,key);
    return true;
  }
  if(a.type==='rune'){
    req(r.phase==='runes'&&s===r.runeChooser,'Сейчас не твой выбор руны.');
    req(r.runeOffer.includes(a.runeId),'Такой руны нет в выборе.');
    p.lastSeen=now;chooseRune(r,a.runeId,now,rng);return true;
  }
  req(r.phase==='shop','Закупка в этом раунде закрыта.');
  if(a.type==='ready'){
    if(a.ready!==undefined&&typeof a.ready!=='boolean')bad('Признак готовности должен быть логическим.');
    p.ready=a.ready!==false;p.acted=true;p.lastSeen=now;
    if(r.seats.every(x=>x.ready))beginBattle(r,now);
    return true;
  }
  req(!p.ready,'Отмени готовность, чтобы изменить отряд.');
  switch(a.type){
    case 'buy':{
      const k=a.shopSlot;req(a.shopId===p.shopId,'Полка уже изменилась.');
      req(Number.isInteger(k)&&!!p.shop[k],'Эта карта уже недоступна.');req(p.gold>=HERO_COST,'Не хватает золота.');
      const id=p.shop[k];req(Object.hasOwn(byId,id),'Эта карта недоступна для покупки.');
      buyHero(r,p,id,a.to);
      p.gold-=HERO_COST;p.shop[k]=null;break;
    }
    case 'move':{
      const f=loc(p,a.from),t=loc(p,a.to),u=get(p,f),v=get(p,t);
      req(u,'В выбранной позиции нет карты.');
      req(fits(u,t)&&fits(v,f),'Крипы и герои хранятся отдельно. Для крипа выбери свободный боевой слот или место подмоги.');put(p,f,v);put(p,t,u);
      if(p.rune?.uid&&!p.board.some(x=>x?.uid===p.rune.uid))p.rune.uid=null;
      break;
    }
    case 'sell':{
      const f=loc(p,a.from),u=get(p,f);req(u,'В выбранной позиции нет карты.');
      req(!isCreep(u),'Бесплатных крипов нельзя продать.');
      if(p.rune?.uid===u.uid)p.rune.uid=null;p.gold+=u.upgraded?2:1;put(p,f,null);break;
    }
    case 'triple': bad('Золотая карта теперь собирается автоматически из двух обычных копий.');break;
    case 'reroll':req(p.gold>=1,'Не хватает золота.');p.gold--;refill(p,r,rng);break;
    case 'freeze':req(p.frozen||p.shop.some(Boolean),'В таверне нечего замораживать.');p.frozen=!p.frozen;break;
    case 'upgrade':
      req(canUpgrade(p,r),'Улучшение таверны пока недоступно.');
      p.gold-=upgradeCost(p);p.tier++;p.tierAge=0;p.upgradedThisRound=true;p.missShop=0;break;
    case 'equipRune':{
      req(p.rune,'В этом раунде нет руны.');
      if(a.uid===null){p.rune.uid=null;break}
      const u=p.board.find(x=>x?.uid===a.uid);req(u&&!isCreep(u),'Руну можно дать только герою на поле.');
      req(p.rune.id!=='arcane'||byId[u.id]?.active,'Чародейство действует только на героя с активной способностью.');
      p.rune.uid=u.uid;break;
    }
    default:bad('Неизвестное действие.');
  }
  p.acted=true;p.lastSeen=now;return true;
}
export function snapshot(r,token,revision,now){
  const s=seatOf(r,token),p=r.seats[s],o=r.seats[1-s],occupied=r.seats.filter(Boolean).length;
  const base={phase:r.phase,seat:s<0?null:s,occupied,serverTime:now,revision,deadline:null,round:0,matchId:null,hp:null,you:null,opponent:null,runeOffer:[],runeChooser:null,battle:null,winner:null,reason:null,history:[]};
  if(!p)return base;
  return {...base,round:r.round,deadline:r.deadline,matchId:r.matchId,hp:r.hp,battle:r.battle,history:r.history,winner:r.winner,reason:r.reason,
    runeOffer:r.runeOffer,runeChooser:r.runeChooser,
    you:{seat:s,name:p.name,online:true,board:p.board,bench:p.bench,shop:p.shop,shopId:p.shopId,nextShopGuaranteed:forcedShopTier(p.tier,p.missShop)!==null,tier:p.tier,gold:p.gold,frozen:p.frozen,ready:p.ready,upgradeCost:upgradeCost(p),upgradeRound:unlockedAt[p.tier]??null,upgradedThisRound:p.upgradedThisRound,canUpgrade:canUpgrade(p,r),rune:p.rune,rematch:p.rematch},
    opponent:o?{seat:1-s,name:o.name,online:now-o.lastSeen<=TIMES.online,tier:o.tier,ready:o.ready,rematch:o.rematch}:null};
}
