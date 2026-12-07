import {SHOP_WEIGHTS,SHOP_SLOTS,SHOP_TIER_COUNTS,SHOP_GUARANTEE_MISSES,shopChances} from './shop-odds.mjs?v=shop-five-1';
const tiers=['I','II','III','IV','V'];
export const pct=(p)=>new Intl.NumberFormat('ru-RU',{style:'percent',maximumFractionDigits:1}).format(p);
const table=(caption,rows)=>'<div class="odds-table-wrap"><table class="odds-table"><caption>'+caption+'</caption><thead><tr><th scope="col">Таверна</th>'+tiers.map(t=>'<th scope="col">'+t+'</th>').join('')+'</tr></thead><tbody>'+rows.map((row,i)=>'<tr><th scope="row">'+tiers[i]+'</th>'+tiers.map((_,k)=>'<td>'+((row[k]??0)>0?pct(row[k]):'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
export function renderOdds({currentTier,nextShopGuaranteed}={}){
  const ordinary=tiers.map((_,i)=>shopChances(i+1));
  const guaranteed=tiers.map((_,i)=>shopChances(i+1,{guaranteed:true}));
  return '<p class="reference-kicker">ТАВЕРНА · '+SHOP_SLOTS+' МЕСТ</p>'+
    '<p class="reference-lead">Таверна выбирает сначала тир карты, потом случайного героя этого тира. Внутри одной новой полки герои не повторяются, но могут снова выпасть при обновлении.</p>'+
    (nextShopGuaranteed&&currentTier>1?'<p class="shop-status">На следующей новой полке гарантирован хотя бы один герой тира '+tiers[currentTier-1]+'.</p>':'')+
    table('Базовый шанс выбрать тир при розыгрыше одной карты',SHOP_WEIGHTS.map(row=>row.map(w=>w/100)))+
    '<p>Если все герои какого-то тира уже заняли места на полке, оставшиеся веса пересчитываются. На тирах I–V героев соответственно '+SHOP_TIER_COUNTS.join(', ')+'.</p>'+
    table('Шанс увидеть конкретного героя на всей новой полке',ordinary.map(r=>r.specific))+
    '<p>Пример: в таверне I пять карт из восьми возможных. Шанс увидеть Рики на обычной полке — '+pct(ordinary[0].specific[0])+'. Карты выше тира таверны не выпадают.</p>'+
    '<details class="guide-extra"><summary>Защита от невезения</summary><p>Если '+SHOP_GUARANTEE_MISSES+' новые полки подряд без героев текущего тира, на следующей один герой этого тира гарантирован. Не конкретный герой. Порядок карт перемешивается. Купленные карты не заменяются до обновления; заморозка сохраняет остаток полки.</p>'+
    table('Шанс увидеть конкретного героя на полке с гарантией',guaranteed.map(r=>r.specific))+'</details>';
}
