// Display-only signatures. A cue never creates a hit, buff, mana, or target.
const signatures={
 axe:['aegis','#ffd09a',4,1,-1],treant:['root','#a7e794',5,1,1],
 drow:['shard','#a4eaff',6,1,-1],sniper:['prism','#ffd697',4,2,1],
 zeus:['bolt','#eafaff',5,2,-1],bounty:['star','#f6d29a',4,2,1],
 riki:['daggers','#d3acfc',3,2,-1],maiden:['shard','#aeefff',6,2,1],
 slardar:['trident','#78e7f2',3,1,1],clinkz:['flamewave','#ffa743',5,1,-1],
 lina:['flamewave','#ff9d67',7,2,1],nyx:['spike','#e2f396',5,2,-1],
 phantom:['daggers','#c9deff',4,1,-1],dazzle:['aegis','#fcb1ff',6,2,1],
 omni:['cross','#fff0ad',4,2,-1],tide:['geyser','#71eacb',5,2,1],
 mars:['spear','#ff9d78',4,2,-1],viper:['venom','#b9f674',6,1,1],
 jakiro:['duet','#ccedff',6,3,-1],slark:['knife','#83f4d0',3,2,1],
 witch:['bead','#fce39f',3,3,1],bristle:['quills','#ffd393',7,1,-1],
 wind:['windarrow','#a9f7d8',5,3,1],shaker:['fault','#ffc58d',6,1,-1],
 weaver:['thread','#a9ffed',8,1,1],oracle:['prism','#ffe3a1',4,3,-1],
 medusa:['scale','#d5fab1',6,2,-1],enigma:['vortex','#d3a6ff',7,3,1],
 invoker:['orbs','#ffd4fd',3,3,-1],io:['pulse','#c7f7ff',4,3,1]
};
export const ABILITY_FX=Object.freeze(Object.fromEntries(Object.entries(signatures).map(([id,[shape,color,rays,rings,spin]])=>[id,Object.freeze({shape,color,rays,rings,spin})])));
const passiveEvents={
 axe:['shield'],treant:['shield'],drow:['attack:frost'],sniper:['attack:exposed'],
 bounty:['passive:ambush'],riki:['attack:blink'],maiden:['mana:maiden'],slardar:['status:slardar'],
 clinkz:['attack:ashes'],nyx:['status:nyx'],mars:['shield'],viper:['status:antiheal'],
 bristle:['passive:bristle'],medusa:['attack:split-shot'],io:['passive:attack-buff']
};
export function abilityCues(events,board){
  const marks=new Map();
  for(const e of events??[]){
    if(!e)continue;
    const side=e.side??e.sourceSide,slot=e.slot??e.sourceSlot;
    if(!Number.isInteger(side)||!Number.isInteger(slot))continue;
    const id=e.cardId??e.actorId??board?.[side]?.[slot]?.id, sig=ABILITY_FX[id];
    if(!sig)continue;
    const passive=passiveEvents[id]?.some(key=>key===e.type||key===e.type+':'+e.effect);
    const kind=e.type==='cancel'?'blocked':e.type==='cast'?(e.miss?'miss':'cast'):passive?'passive':null;
    if(!kind)continue;
    const key=side+':'+slot+':'+kind;
    const item=marks.get(key)??{id,side,slot,kind,sig,targets:[]};
    if(!e.miss&&kind!=='blocked'&&Number.isInteger(e.targetSide)&&Number.isInteger(e.targetSlot)&&
      !item.targets.some(t=>t.side===e.targetSide&&t.slot===e.targetSlot)){
      item.targets.push({side:e.targetSide,slot:e.targetSlot});
    }
    marks.set(key,item);
  }
  return [...marks.values()];
}
