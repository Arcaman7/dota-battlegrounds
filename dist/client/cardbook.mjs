import {GOLDEN_COPIES} from './golden.mjs?v=golden-pair-1';
import {CARDS,CREEPS,ROLE_NAMES,SYNERGIES,SYNERGY_REQUIREMENT,RUNE_DEFS} from './cards.mjs?v=card-motion-1';
import {HERO_COST,GOLDEN_BONUS,CAST_MANA,STARTING_THRONE_HP,ROUND_LIMIT} from './game-values.mjs';

export const tiers=['','I','II','III','IV','V'];
export const esc=x=>String(x??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'})[c]);
const roster=[...CARDS,...CREEPS];
const aliases={axe:'акс экс',treant:'трент энт',drow:'дроу тракса',sniper:'снайпер',zeus:'зевс',bounty:'баунти гондар',riki:'рики',maiden:'кристал мейден цм цмка',slardar:'слардар',clinkz:'клинкз клинкс',lina:'лина',nyx:'никс нюкс',phantom:'фантомка фантoм ассасин морта',dazzle:'даззл дазл',omni:'омникнайт омник',tide:'тайдхантер тайд',mars:'марс',viper:'вайпер',jakiro:'джакиро якиро',slark:'сларк',witch:'витч доктор вд',bristle:'бристлбек бристл',wind:'виндренджер врка вр лиралей',shaker:'шейкер эртшейкер',weaver:'вивер',oracle:'оракл оракул',medusa:'медуза',enigma:'энигма',invoker:'инвокер',io:'ио висп'};
const normalize=text=>String(text).normalize('NFKC').toLowerCase().replaceAll('ё','е');
export function listCards({query='',tier='',role=''}={}){
  const words=normalize(query).trim().split(/\s+/).filter(Boolean);
  return roster.filter(c=>{
    const haystack=normalize([c.name,c.roleName,aliases[c.id]??''].join(' '));
    return (tier===''||String(c.tier)===tier)&&(role===''||c.role===role)&&words.every(w=>haystack.includes(w));
  });
}
const stats=(atk,hp)=>'<span class="book-stats"><span>Атака <b>'+atk+'</b></span><span>Здоровье <b>'+hp+'</b></span></span>';
const mana=c=>c.active?'Активная способность · '+CAST_MANA+' маны · один раз за бой':'Пассивная способность · срабатывает сама, без маны';
export function describeSynergy(role,{heading=true,example=true}={}){
  const pair=Object.hasOwn(SYNERGIES,role)?SYNERGIES[role]:null;
  if(!pair)return '<p class="book-role-note"><strong>Связки роли нет.</strong> Крипы не заменяют героя в паре.</p>';
  return '<div class="book-role-note">'+
    (heading?'<strong>Связка роли «'+esc(ROLE_NAMES[role])+'»: '+esc(pair.name)+'.</strong> ':'')+
    esc(pair.text)+' <span>'+esc(SYNERGY_REQUIREMENT)+'</span>'+
    (example?'<p class="role-example"><b>Пример:</b> '+esc(pair.example)+'</p>':'')+'</div>';
}
const cardEntry=c=>`
  <details class="book-entry">
    <summary>
      <img src="/art/${esc(c.id)}.webp" width="48" height="48" loading="lazy" decoding="async" alt="">
      <span class="book-identity"><strong>${esc(c.name)}</strong><small>${esc(c.roleName)} · ${c.temporary?'Подмога':'Тир '+tiers[c.tier]}</small></span>
      <span class="book-price">${c.temporary?'Бесплатно':'◈ '+HERO_COST}</span>
      <span class="book-chevron" aria-hidden="true"></span>
    </summary>
    <div class="book-card-body">
      <p class="book-mana">${c.temporary?'Нет способности · не использует ману':mana(c)}</p>
      <div class="book-variants">
        <section class="book-variant"><h3>${c.temporary?'На один раунд':'Обычная'}</h3>${stats(c.atk,c.hp)}<p>${esc(c.description)}</p></section>
        ${c.temporary?'':`<section class="book-variant book-golden"><h3>Золотая</h3>${stats(c.atk+GOLDEN_BONUS,c.hp+GOLDEN_BONUS)}<p>${esc(c.upgradeText)}</p></section>`}
      </div>
      ${describeSynergy(c.role)}
      <p class="book-source">${c.temporary?'Выдаётся бесплатно в начале закупки. Золотой версии нет.':`Покупка: ${HERO_COST} золота в таверне ${tiers[c.tier]} и выше. При покупке второй обычной копии они автоматически становятся одной золотой картой.`}</p>
    </div>
  </details>`;
export function renderCardList(filters){
  const cards=listCards(filters);
  return {count:cards.length,html:cards.length?cards.map(cardEntry).join(''):'<p class="book-empty">Таких карт нет. Попробуй другое имя или сбрось фильтры.</p>'};
}
export function renderBook(){
  return `<p class="reference-kicker">ТАВЕРНА И ПОДМОГА</p>
  <p class="reference-lead">Все ${CARDS.length} героев и оба крипа. Открой карту, чтобы сравнить версии и узнать, что даёт пара героев одной роли.</p>
  <p class="reference-lead book-step-note"><b>Шаг боя</b> — один обмен действиями: бойцы остаются на своих местах и одновременно атакуют, применяют способность или пропускают действие. «Ближайший враг» — передний боец, а если его нет, задний.</p>
  <div class="book-filters">
    <label for="bookSearch">Поиск<input id="bookSearch" type="search" placeholder="Например, Лина или Lina" autocomplete="off"></label>
    <label for="bookTier">Тир таверны<select id="bookTier"><option value="">Все тиры</option>${tiers.slice(1).map((t,i)=>`<option value="${i+1}">Тир ${t}</option>`).join('')}<option value="0">Подмога</option></select></label>
    <label for="bookRole">Роль<select id="bookRole"><option value="">Все роли</option>${Object.entries(ROLE_NAMES).map(([k,v])=>`<option value="${esc(k)}">${esc(v)}</option>`).join('')}<option value="creep">Крипы</option></select></label>
  </div>
  <div class="book-list-head"><span id="bookCount" role="status">Найдено: ${roster.length}</span><button type="button" class="subtle" data-ui="book-reset" hidden>Сбросить фильтры</button></div>
  <div id="bookEntries" class="book-list">${renderCardList().html}</div>
  <div class="reference-links"><button type="button" class="subtle" data-ui="rules">Как играть</button></div>`;
}
export function renderGuide(){
  return `<p class="reference-kicker">ПЕРВАЯ ПАРТИЯ</p>
  <p class="reference-lead">Нажми «Участвовать». Дуэль начнётся, когда оба игрока займут места. Цель: разрушить трон соперника или сохранить больше здоровья к концу ${ROUND_LIMIT}-го раунда.</p>
  <ol class="guide-steps">
    <li><div><h3>Купи героя</h3><p>Выбери карту в таверне, затем свободный слот на поле или нажми «Купить». Герой стоит ${HERO_COST} золота. В первом раунде у тебя 6 золота: можно взять двух героев.</p></div></li>
    <li><div><h3>Расставь отряд</h3><p>На каждой из трёх линий есть фронт и тыл. Оба бойца действуют со своих мест уже с первого шага. Любая обычная атака идёт в переднего врага на своей линии, а если передний слот пуст, в заднего. Если оба слота пусты, обычной атаки нет. Только отдельные способности и пассивки обходят фронт или задевают соседнюю линию. Два разных героя одной роли на одной линии дают возможность разыграть связку.</p><p>Выложи из запаса бесплатных крипов. Они уходят после боя, даже если выжили; в следующей закупке придёт новая пара. Герои остаются, даже если пали в бою. Запас в бою не участвует.</p></div></li>
    <li><div><h3>Нажми «Готов» и смотри бой</h3><p>Способности вручную нажимать не нужно. Герой с активной способностью получает +1 ману за обычную атаку, если пережил обмен ударами. При ${CAST_MANA} маны применяет способность вместо следующей атаки. Если оглушён, сначала пропустит действие, а потом сможет применить способность. Мана тратится, даже если нет подходящей цели или способность отменил Nyx. Галочка рядом со значком маны означает, что повторного применения в этом бою не будет. Огонь, щиты и лечение считаются по общим правилам: щиты поглощают урон, а лечение после урона помогает только выжившим.</p></div></li>
    <li><div><h3>Выиграй больше линий</h3><p>Бой заканчивается не позднее восьмого шага. Линия твоя, если на ней остались только твои бойцы. Если выжили обе стороны или не выжил никто, линию никто не получает. Трон победителя раунда стреляет по другому трону; при равном числе выигранных линий выстрела нет. Оба трона начинают с ${STARTING_THRONE_HP} здоровья. Урон победителя: 2 + разница выигранных линий; с 8-го раунда ещё +1. Например, счёт по линиям 2:1 даёт 3 урона, а с 8-го раунда 4.</p></div></li>
  </ol>
  <details class="guide-extra"><summary>Таверна, золотые карты и руны</summary>
    <ul><li><b>Таверна:</b> обновление полки стоит 1 золото, заморозка оставляет непроданные карты на следующий раунд. Повышение тира открывает новых героев, а карты ранних тиров по-прежнему могут выпасть. Золото обновляется в начале каждой закупки: 6 в первом раунде, затем на 1 больше до 10. Остаток не переносится.</li>
    <li><b>Золотая карта:</b> ${GOLDEN_COPIES} обычные копии одного героя объединяются автоматически при покупке второй. Игра ищет копию на поле и в запасе. Если герой уже на поле, золотая карта остаётся в том же слоте. Свободное место для слияния не нужно. Покупка стоит как обычно, а за слияние доплаты нет. Получишь +${GOLDEN_BONUS} к атаке, +${GOLDEN_BONUS} к здоровью и усиленный эффект. Золотые карты между собой не объединяются.</li>
    <li><b>Руны:</b> доступны в раундах 3, 6 и 9. Назначай руну герою на поле: ${Object.values(RUNE_DEFS).map(r=>'<b>'+esc(r.name)+'</b>: '+esc(r.text)).join(' ')}</li></ul>
  </details>
  <details class="guide-extra"><summary>Что дают связки ролей</summary>
    <div class="guide-synergy-list">${Object.keys(SYNERGIES).map(role=>describeSynergy(role)).join('')}</div>
  </details>
  <div class="reference-links"><button class="subtle" type="button" data-ui="cardbook">Открыть книгу карт</button> <button class="subtle" type="button" data-ui="shop-odds">Шансы таверны</button></div>`;
}
