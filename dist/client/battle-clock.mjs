export const TURN_MS=1600;
export const REVEAL_MS=1400;
export const SIEGE_MS=1500;
export const RESULT_HOLD_MS=850;
export const IMPACT_FRACTION=.7;
export const hasSiege=b=>Number(b?.damage)>0&&(b?.winner===0||b?.winner===1);
export const factionFor=seat=>seat===0?'light':'dark';
export function serverBattleTiming(b,now,health){
 const startsAt=now+700,frames=b.frames??[];
 const revealMs=frames[0]?.tick===0?REVEAL_MS:0;
 const unitsEnd=revealMs+(frames.length-(revealMs?1:0))*TURN_MS;
 const siegeMs=hasSiege(b)?SIEGE_MS:0;
 return {
   before:[...health],startsAt,tickMs:TURN_MS,revealMs,siegeMs,
   siegeStartsAt:startsAt+unitsEnd,
   hpChangesAt:startsAt+unitsEnd+Math.round(siegeMs*IMPACT_FRACTION),
   endsAt:startsAt+unitsEnd+siegeMs+RESULT_HOLD_MS
 };
}
export function siegeStage(b,age,unitsEnd,siegeMs){
 if(!hasSiege(b)||siegeMs<=0)return 'done';
 const t=age-unitsEnd;
 if(t<0)return 'units';
 if(t<siegeMs*IMPACT_FRACTION)return 'flight';
 if(t<siegeMs)return 'impact';
 return 'done';
}
