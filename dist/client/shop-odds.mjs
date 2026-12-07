import {CARDS} from './cards.mjs';
export const SHOP_SLOTS=5;
export const SHOP_WEIGHTS=Object.freeze([[100],[65,35],[35,40,25],[20,30,30,20],[10,20,25,25,20]].map(Object.freeze));
export const SHOP_TIER_COUNTS=Object.freeze(Array.from({length:5},(_,i)=>CARDS.filter(c=>c.tier===i+1).length));
export const SHOP_GUARANTEE_MISSES=2;

export function eligibleShopWeights(tier,remaining){
  return SHOP_WEIGHTS[tier-1].map((w,i)=>remaining[i]>0?w:0);
}
export function forcedShopTier(tier,miss){
  return tier>1&&miss>=SHOP_GUARANTEE_MISSES?tier-1:null;
}
export function shopChances(tier,{guaranteed=false}={}){
  const max=tier-1,counts=SHOP_TIER_COUNTS,force=forcedShopTier(tier,guaranteed?SHOP_GUARANTEE_MISSES:0);
  let states=new Map([['0,0,0,0,0',1]]);
  for(let n=0;n<SHOP_SLOTS;n++){
    const next=new Map();
    for(const [key,p] of states){
      const chosen=key.split(',').map(Number);
      let weights=eligibleShopWeights(tier,counts.map((c,i)=>c-chosen[i]));
      if(n===0&&force!==null)weights=weights.map((_,i)=>i===force?1:0);
      const total=weights.reduce((a,b)=>a+b,0);
      for(let k=0;k<weights.length;k++){
        if(!weights[k])continue;
        chosen[k]++;
        const dest=chosen.join(',');
        next.set(dest,(next.get(dest)??0)+p*weights[k]/total);
        chosen[k]--;
      }
    }
    states=next;
  }
  const specific=counts.map(()=>0),atLeastOne=counts.map(()=>0);
  for(const [key,p] of states){
    const hits=key.split(',').map(Number);
    for(let i=0;i<=max;i++){
      specific[i]+=p*hits[i]/counts[i];
      if(hits[i])atLeastOne[i]+=p;
    }
  }
  return {specific,atLeastOne};
}
