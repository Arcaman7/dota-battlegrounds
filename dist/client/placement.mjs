import {CARD_BY_ID,SYNERGIES,isCreep} from './cards.mjs';
import {findNormalCopy,isNormalCopy} from './golden.mjs';
import {HERO_COST} from './game-values.mjs';

export const reserveSlot=spot=>spot?.zone==='bench'&&spot.slot>=4;
export const fitsSlot=(unit,spot)=>!unit||spot.zone==='board'||reserveSlot(spot)===isCreep(unit);
const same=(a,b)=>a?.zone===b?.zone&&a?.slot===b?.slot;
const at=(p,spot)=>p?.[spot?.zone]?.[spot?.slot]??null;
export function canPlace(player,selected,to){
 if(!player||!selected||!to||!Number.isInteger(to.slot)||to.slot<0||!['board','bench'].includes(to.zone)||to.slot>=6)return false;
 const there=at(player,to);
 if(selected.kind==='shop')return player.gold>=HERO_COST&&Object.hasOwn(CARD_BY_ID,selected.cardId)&&!isCreep(selected.cardId)&&!reserveSlot(to)&&(!there||isNormalCopy(there,selected.cardId));
 if(selected.kind!=='owned'||same(selected,to))return false;
 const from=at(player,selected);
 return !!from&&fitsSlot(from,to)&&fitsSlot(there,selected);
}
export function pairRole(a,b){
 const ra=CARD_BY_ID[a?.id]?.role,rb=CARD_BY_ID[b?.id]?.role;
 return a&&b&&a.id!==b.id&&ra===rb&&Object.hasOwn(SYNERGIES,ra)?ra:null;
}
export function positionEffect(unit,board,slot){
 const c=CARD_BY_ID[unit?.id];if(!c)return '';
 const rear=slot%2===1,partner=board[slot^1],mate=CARD_BY_ID[partner?.id],gold=!!unit.upgraded;
 switch(c.id){
  case 'axe':return rear?'Сзади не получает стартовый щит':'Стартовый щит на '+(gold?4:2)+' урона';
  case 'treant':return rear?'Сзади не раздаёт стартовый щит':partner?'Даёт '+mate.name+' щит на '+(gold?3:2)+' урона':'Нужен боец сзади, чтобы раздать щит';
  case 'drow':return rear?(partner?'+'+(gold?2:1)+' урон к выстрелу, пока '+mate.name+' жив спереди':'Без бойца спереди бонуса к выстрелу нет'):'Спереди бонуса к выстрелу нет';
  case 'sniper':return rear?'Бонус к выстрелу, если у врага опустеет фронт':'Спереди бонуса по открытому тылу нет';
  case 'clinkz':return rear?(partner?'Бонус к выстрелу, когда передний боец выбудет':'+'+(gold?4:2)+' урона к первому выстрелу без союзника спереди'):'Спереди бонуса к выстрелу нет';
  case 'riki':return rear?'Может обойти вражеский фронт и ударить тыл':'Спереди не обходит вражеский фронт';
  case 'maiden':return mate?.active?'До боя даёт '+mate.name+' '+(gold?2:1)+' маны':'Нет союзника с активной способностью рядом';
  case 'mars':return rear?'Сзади не даёт стартовые щиты':partner?'Стартовые щиты себе и '+mate.name:'Стартовый щит только себе';
  case 'bristle':return rear?'Сзади не снижает входящий урон':'Спереди снижает урон на первых шагах';
  case 'medusa':return rear?'Может зацепить заднего врага вторым выстрелом':'Спереди не делает двойной выстрел';
  case 'wind':return rear?'Способность бьёт и по соседним линиям':'Способность бьёт только по своей линии';
  case 'dazzle':return partner?'Может дать щит '+mate.name:'Без напарника способность не даст щит';
  case 'omni':return partner?'Может вылечить '+mate.name:gold?'Без напарника лечит только себя':'Без напарника способность не лечит';
  case 'witch':return partner?'Может вылечить '+mate.name:'Без напарника способность только наносит урон';
  case 'io':return partner?'Даёт '+mate.name+' бонус атаки и стартовый щит':'Без напарника бонус не сработает';
  case 'slark':return ['Ищет заднего врага на центральной линии','Ищет заднего врага: сначала сверху, затем снизу','Ищет заднего врага на центральной линии'][Math.floor(slot/2)];
  case 'creep-melee':case 'creep-ranged':return 'Крип на один бой; связок не даёт';
  default:return rear?(partner?'Передний союзник принимает обычные удары':'Без бойца спереди сам принимает обычные удары'):'Первым принимает обычные удары';
 }
}
export function previewPlacement(player,selected,to){
 if(!canPlace(player,selected,to)||to.zone!=='board')return null;
 const board=[...player.board], target=at(player,to);
 const before=pairRole(board[to.slot&~1],board[to.slot|1]);
 let next,actual=to,merged=false;
 if(selected.kind==='owned'){
   next=at(player,selected);
   if(selected.zone==='board')board[selected.slot]=target;
 }else{
   const first=findNormalCopy(player,selected.cardId);
   merged=!!first;
   next={id:selected.cardId,upgraded:merged};
   if(first?.zone==='board')actual=first;
 }
 if(actual.slot!==to.slot)return {text:'Золотая карта останется в прежнем боевом слоте',tone:'gold',actual};
 board[to.slot]=next;
 const after=pairRole(board[to.slot&~1],board[to.slot|1]);
 const effect=positionEffect(next,board,to.slot);
 let prefix='',tone='plain';
 if(merged){prefix='Станет золотой. ';tone='gold'}
 if(after&&before!==after){prefix+='Включится «'+SYNERGIES[after].name+'». ';tone=merged?'gold':'pair'}
 else if(before&&!after){prefix+='Пропадёт «'+SYNERGIES[before].name+'». ';tone='warn'}
 if(selected.kind==='owned'&&selected.zone==='board'&&(selected.slot>>1)!==(to.slot>>1)){
   const i=selected.slot&~1, fromBefore=pairRole(player.board[i],player.board[i+1]),fromAfter=pairRole(board[i],board[i+1]);
   if(fromBefore&&fromBefore!==fromAfter){prefix+='В прежней линии пропадёт «'+SYNERGIES[fromBefore].name+'». ';if(tone==='plain')tone='warn'}
 }
 return {text:prefix+effect,tone,actual};
}

export function tavernUpgradeHint(you,round,tiers){
 const tier=you.tier+1;
 if(tier>5)return 'Тир V · максимум';
 const name='Тир '+tiers[tier];
 if(you.upgradedThisRound)return name+' · не в этот раунд';
 if(you.upgradeRound>round)return name+' · с раунда '+you.upgradeRound;
 const missing=you.upgradeCost-you.gold;
 if(missing>0)return name+' · не хватает '+missing+' зол.';
 return name+' · '+you.upgradeCost+' зол.';
}
