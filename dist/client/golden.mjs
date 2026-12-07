import {CARD_BY_ID,isCreep} from './cards.mjs';
export const GOLDEN_COPIES=2;
export function isNormalCopy(card,id=card?.id){
  return typeof id==='string'&&Object.hasOwn(CARD_BY_ID,id)&&!isCreep(id)&&card?.id===id&&!card.upgraded;
}
export function findNormalCopy(player,id){
  for(const zone of ['board','bench']){
    const slot=(player?.[zone]??[]).findIndex((unit,slot)=>(zone==='board'||slot<4)&&isNormalCopy(unit,id));
    if(slot>=0)return {zone,slot};
  }
  return null;
}
