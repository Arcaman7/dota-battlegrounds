import {renderOdds} from './odds-view.mjs?v=shop-five-1';
import {canPlace,previewPlacement,pairRole,tavernUpgradeHint} from './placement.mjs?v=tavern-ux-1';
import {findNormalCopy,isNormalCopy} from './golden.mjs?v=golden-pair-1';
import {renderBook,renderGuide,renderCardList,describeSynergy} from './cardbook.mjs?v=shop-five-1';
import {GOLDEN_BONUS,CAST_MANA,HERO_COST} from './game-values.mjs';
import {CARD_BY_ID,CARDS,RUNE_DEFS,SYNERGIES,isCreep} from './cards.mjs?v=card-motion-1';
import {playBattleFx,unlockSound} from './motion.mjs?v=card-motion-1';
import {playSiege} from './siege.mjs';
import {TURN_MS,REVEAL_MS,SIEGE_MS,IMPACT_FRACTION,hasSiege,factionFor,siegeStage} from './battle-clock.mjs';

const $=(id)=>document.getElementById(id);
const laneNames=[['Верх','Корни'],['Мид','Переправа'],['Низ','Топь']];
const tiers=['','I','II','III','IV','V'];
const roleIcons={guard:'◈',ranged:'↗',mage:'✦',assassin:'◆',support:'✚'};
const statusNames={stunned:'Оглушение: пропустит следующее действие',antiheal:'Запрет лечения: не восстанавливает здоровье',nyx:'Метка Nyx: следующая способность отменится, но потратит ману',slardar:'Метка Slardar: урон по этой цели в первом шаге усилен',ambush:'Метка засады: подходящий удар второго засадника усилен',illusion:'Иллюзия: первый удар слабее на 2'};
const runeIcons={illusion:'◐',arcane:'✦',regen:'✚'};
const matchPhases={runes:'ВЫБОР РУНЫ',shop:'ЗАКУПКА',battle:'АВТОБОЙ',ended:'ИТОГ МАТЧА'};
const number=(n,f=0)=>Number.isFinite(n)?n:f;
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const esc=(x)=>String(x??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'})[c]);
const emptyBoard=()=>Array(6).fill(null), emptyBench=()=>Array(6).fill(null);
const reducedPref=matchMedia('(prefers-reduced-motion: reduce)');
let prefs={reduced:reducedPref.matches,sound:false};
try{prefs={...prefs,...JSON.parse(localStorage.getItem('three-lines:preferences')||'{}')}}catch{}
let state=null, offset=0, selected=null, runeMode=false, pending=false, online='connecting';
let latestBattle=null, latestBattleKey=null, playback=null, noticeTimer=null, pollBusy=false, lastResponse=0;
const caches=new Map();
const uiHTML=(name,value)=>{const el=$(name);if(caches.get(name)!==value){caches.set(name,value);el.innerHTML=value;}};
const setText=(name,s)=>{$(name).textContent=s};
const setHidden=(name,h)=>{$(name).hidden=h};
const hasSeat=()=>state?.seat===0||state?.seat===1;
const canEdit=()=>state?.phase==='shop'&&state.you&&!state.you.ready&&!pending;
const cardOf=(u)=>CARD_BY_ID[typeof u==='string'?u:u?.id];
const portrait=(id)=>'<span class="portrait"><img alt="" draggable="false" decoding="async" src="/art/'+esc(id)+'.webp"></span>';
const uid=()=>globalThis.crypto?.randomUUID?.()??('browser-'+Date.now()+'-'+Math.random().toString(36).slice(2));
const boardInShop=()=>state?.you?.board??emptyBoard();
const benchInShop=()=>state?.you?.bench??emptyBench();
const mergeTarget=id=>findNormalCopy(state?.you,id);
const canBuyInto=(id,u,spot)=>!isReserve(spot)&&(!u||isNormalCopy(u,id));
const buyLabel=id=>(mergeTarget(id)?'В золотую · ':'Купить · ')+HERO_COST;
function prefSave(){
  document.documentElement.dataset.motion=prefs.reduced?'low':'full';
  try{localStorage.setItem('three-lines:preferences',JSON.stringify(prefs))}catch{}
}
prefSave();
function notice(message){
  setText('notice',message);setHidden('notice',false);clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>setHidden('notice',true),3900);
}
function connection(value){
  if(online===value&&$('online').dataset.state===value)return;
  online=value;$('online').dataset.state=value;
  $('online').querySelector('span').textContent=({online:'В сети',offline:'Нет связи',connecting:'Подключение'})[value];
}
function dialog(title,body,variant=''){
  const modal=$('dialog'), open=modal.open;
  modal.dataset.view=variant;
  $('dialogBody').innerHTML='<h2 id="dialogTitle" tabindex="-1">'+esc(title)+'</h2>'+body;
  if(!open)modal.showModal();
  modal.scrollTop=0;
  if(variant)$('dialogTitle').focus({preventScroll:true});
}
function showRules(){dialog('Как играть',renderGuide(),'guide')}
function refreshCardbook(){
  if(!$('bookEntries'))return;
  const filters={query:$('bookSearch').value,tier:$('bookTier').value,role:$('bookRole').value};
  const {count,html}=renderCardList(filters);
  $('bookEntries').innerHTML=html;
  setText('bookCount','Найдено: '+count);
  setHiddenBookReset(!Object.values(filters).some(Boolean));
}
function setHiddenBookReset(hidden){
  $('dialogBody').querySelector('[data-ui="book-reset"]').hidden=hidden;
}
function showCardbook(){
  dialog('Книга карт',renderBook(),'book');
  $('bookSearch').addEventListener('input',refreshCardbook);
  $('bookTier').addEventListener('change',refreshCardbook);
  $('bookRole').addEventListener('change',refreshCardbook);
}
function showSettings(){
  dialog('Настройки','<label><input id="soundCheck" type="checkbox" '+(prefs.sound?'checked':'')+'> Звуки сражения</label><label><input id="motionCheck" type="checkbox" '+(prefs.reduced?'checked':'')+'> Уменьшить движение</label><p>На исход боя настройки не влияют. Анимации можно пропустить в любой момент.</p>');
  $('soundCheck').addEventListener('change',e=>{prefs.sound=e.target.checked;if(prefs.sound)unlockSound();prefSave()});
  $('motionCheck').addEventListener('change',e=>{prefs.reduced=e.target.checked;prefSave()});
}
function cardDetail(u,shopOffer=null){
  const c=cardOf(u);if(!c)return;
  const up=typeof u==='object'&&u.upgraded;
  const p=up?c.upgradeText:c.description;
  dialog(c.name, '<img class="detail-art" alt="" src="/art/'+esc(c.id)+'.webp"><p class="detail-meta">'+esc(c.roleName)+(c.temporary?' · На один раунд':' · Тир '+esc(tiers[c.tier]))+(up?' · Золотая':'')+' · Атака '+(c.atk+(up?GOLDEN_BONUS:0))+' · Здоровье '+(c.hp+(up?GOLDEN_BONUS:0))+'</p><p><b>'+(c.temporary?'Подмога':c.active?'Активная способность · '+CAST_MANA+' маны':'Пассивная способность · без маны')+'</b></p><p>'+esc(p)+'</p>'+(up||c.temporary?'':'<p><b>Улучшенная карта:</b> '+esc(c.upgradeText)+'</p>')+describeSynergy(c.role)+(shopOffer&&canEdit()?'<div class="detail-actions"><button type="button" class="gold-action" data-ui="offer-buy" data-slot="'+shopOffer.slot+'" data-offer="'+esc(c.id)+'" data-shelf="'+esc(shopOffer.shelf)+'" '+(state.you.gold<HERO_COST?'disabled':'')+'>'+buyLabel(c.id)+'</button></div>':''));
}
async function request(path,data){
  const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),9000);
  try{
    const options={credentials:'same-origin',cache:'no-store',signal:controller.signal};
    if(data!==undefined)Object.assign(options,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    const start=Date.now();
    const res=await fetch('/api/'+path,options);
    const value=await res.json();
    lastResponse=Date.now();connection('online');
    const payload=value.state??value;
    if(payload&&typeof payload.phase==='string'){
      const rtt=Date.now()-start;
      if(Number.isFinite(payload.serverTime))offset=payload.serverTime+rtt/2-Date.now();
      accept(payload);
    }
    if(!res.ok||value.error)throw new Error(value.error||'Действие не принято');
    return value;
  }finally{clearTimeout(timeout)}
}
function select(value){selected=value;runeMode=false;render()}
function clearSelection(){selected=null;runeMode=false}
function pickFrom(spot){return spot.zone==='board'?boardInShop()[spot.slot]:benchInShop()[spot.slot]}
function validSelection(){
  if(!selected)return;
  if(!canEdit()&&!pending){clearSelection();return}
  if(selected.kind==='shop'&&state.you?.shop?.[selected.slot]!==selected.cardId)clearSelection();
  else if(selected.kind==='owned'&&pickFrom(selected)?.uid!==selected.uid)clearSelection();
}
function accept(next){
  const old=state;
  if(old&&Number.isFinite(next.revision)&&next.revision<old.revision)return;
  if(old&&(old.round!==next.round||old.phase!==next.phase||old.matchId!==next.matchId)){clearSelection();}
  if(old?.matchId!==next.matchId){latestBattle=null;latestBattleKey=null;stopPlayback()}
  const oldNormals=new Set(old&&old.matchId===next.matchId?[...(old.you?.board??[]),...(old.you?.bench??[])].filter(x=>x&&!x.upgraded).map(x=>x.uid):[]);
  const merged=[...(next.you?.board??[]),...(next.you?.bench??[])].filter(x=>x?.upgraded&&oldNormals.has(x.uid));
  state=next;
  if(merged.length===1)notice('Золотая карта: '+cardOf(merged[0]).name);
  else if(merged.length>1)notice('Золотых карт собрано: '+merged.length);
  if(next.battle?.frames&&hasSeat()){
    const k=next.battle.id??String(next.matchId)+':'+String(next.battle.startsAt??next.round);
    if(k!==latestBattleKey){
      latestBattle=next.battle;latestBattleKey=k;
      if(next.phase==='battle')startPlayback(next.battle,false);
    }
  }
  if(!hasSeat())stopPlayback();
  if(old?.phase==='battle'&&next.phase!=='battle'&&playback&&!playback.replay)stopPlayback();
  render();
}
async function poll(){
  if(pollBusy||pending)return;
  pollBusy=true;
  try{await request('state')}
  catch{if(Date.now()-lastResponse>2200)connection('offline');if(!state)setText('lobbyState','Нет связи. Пытаемся подключиться снова…')}
  finally{pollBusy=false}
}
function actionPayload(type,extra){
  const body={id:uid(),type,matchId:state?.matchId,round:state?.round,...extra};
  if(type==='buy')body.shopId=state?.you?.shopId;
  return body;
}
async function act(type,extra={}){
  if(pending||!hasSeat())return;
  pending=true;render();
  try{
    if(prefs.sound)unlockSound();
    await request('action',actionPayload(type,extra));
    if(['buy','move','sell','equipRune','reroll','leave','ready','upgrade'].includes(type))clearSelection();
  }catch(e){notice(e.name==='AbortError'?'Не получили ответ. Проверяем состояние…':e.message||'Не удалось выполнить действие')}
  finally{pending=false;render();poll()}
}
async function join(){
  if(pending||!state||state.occupied>=2)return;
  pending=true;render();
  try{if(prefs.sound)unlockSound();await request('join',{})}
  catch(e){notice(e.message||'Не удалось занять место')}
  finally{pending=false;render();poll()}
}
function stopPlayback(){
  if(playback?.timer)clearTimeout(playback.timer);
  playback?.cancelFx?.();playback?.cancelSiege?.();playback=null;
}
function stopReplay(){
  stopPlayback();render();
}
function startPlayback(b,replay){
  stopPlayback();
  const startsAt=replay?Date.now()+offset:number(b.startsAt,Date.now()+offset);
  const step=Math.max(350,number(b.tickMs??b.frameMs,replay?TURN_MS:800));
  const lead=Math.max(0,number(b.revealMs,replay?REVEAL_MS:700));
  playback={b,replay,startsAt,step,lead,board:b.initial??[emptyBoard(),emptyBoard()],index:-1,activeIndex:-1,logs:[],done:false,outcome:false,siegeHit:false,siegePlayed:false,siegeMs:hasSiege(b)?number(b.siegeMs,replay?SIEGE_MS:0):0,timer:null,cancelFx:null,cancelSiege:null};
  updatePlayback();
}
function boardAt(p,i){return i>=0?(p.b.frames[i]?.board??p.b.initial):p.b.initial}
function fillFrame(p,i){
  if(i<=p.index)return;
  p.index=i;p.board=boardAt(p,i);p.logs=p.b.frames.slice(0,i+1).flatMap(f=>(f.events??[]).map(e=>({...e,tick:f.tick})));
}
function slotElement(side,slot){return $('battlefield').querySelector('[data-seat="'+side+'"][data-slot="'+slot+'"]')}
function manaPulse(events,type){
  const gained=new Map();
  for(const e of (events??[]).filter(e=>e.type===type)){
    const target=type==='mana'?slotElement(e.targetSide,e.targetSlot):slotElement(e.side,e.slot);
    if(target)gained.set(target,(gained.get(target)??0)+(Number(e.amount)||0));
  }
  for(const [target,count] of gained){
    target.querySelector('.mana-pop')?.remove();
    target.querySelector('.mana-sparks')?.remove();
    const tag=document.createElement('span'), gain=type==='mana';
    tag.className='mana-pop '+(gain?'mana-gain':'mana-expense');
    tag.textContent=gain?'+'+count+' к мане':'−'+count+' маны';
    tag.setAttribute('aria-hidden','true');target.append(tag);setTimeout(()=>tag.remove(),gain?615:730);
    const meter=target.querySelector('.mana-meter');
    if(!meter)continue;
    const sparks=document.createElement('span');
    sparks.className='mana-sparks '+(gain?'is-inflow':'is-outflow');
    sparks.setAttribute('aria-hidden','true');
    for(let i=0;i<5;i++){const spark=document.createElement('i');spark.style.setProperty('--particle',i);sparks.append(spark);}
    target.append(sparks);setTimeout(()=>sparks.remove(),580);
    meter.animate?.(gain?[
      {outlineColor:'transparent'},{outlineColor:'#9de7ff',offset:.27},{outlineColor:'transparent'}
    ]:[{backgroundColor:'#2876c8'},{backgroundColor:'#46325a',outlineColor:'#ffce90',offset:.38},{backgroundColor:'#171b2d',outlineColor:'transparent'}],
    {duration:530,easing:'ease-out'});
  }
}
function showSiege(p,age,unitsEnd){
  p.outcome=true;
  const phase=siegeStage(p.b,age,unitsEnd,p.siegeMs);
  if(phase==='done'||phase==='impact')p.siegeHit=true;
  if((phase==='flight'||phase==='impact')&&!p.siegePlayed){
    p.siegePlayed=true;render();
    const side=p.b.winner;
    const throne=seat=>$(seat===0?'throneLight':'throneDark');
    p.cancelSiege=playSiege({from:throne(side),to:throne(1-side),faction:factionFor(side),
      duration:p.siegeMs,startOffsetMs:Math.max(0,age-unitsEnd),reduced:prefs.reduced,
      onImpact:()=>{if(playback===p){p.siegeHit=true;render();}}});
  }
  if(phase!=='done'){
    render();
    const till=(phase==='flight'?p.siegeMs*IMPACT_FRACTION:p.siegeMs)-(age-unitsEnd);
    p.timer=setTimeout(updatePlayback,Math.max(20,till+10));return;
  }
  p.done=true;render();
  if(p.replay)p.timer=setTimeout(()=>{if(playback===p)stopReplay()},1900);
}
function updatePlayback(){
  const p=playback;if(!p)return;
  const age=Date.now()+offset-p.startsAt, f=p.b.frames, n=f.length;
  const hasPrep=f[0]?.tick===0, lead=hasPrep?p.lead:0;
  let i, frac, span;
  if(age<0){i=-1;frac=0;span=p.step}
  else if(age<lead){i=0;frac=age;span=lead}
  else {i=Math.floor((age-lead)/p.step)+(hasPrep?1:0);frac=(age-lead)%p.step;span=p.step}
  if(i>=n){
    fillFrame(p,n-1);
    showSiege(p,age,lead+(n-(hasPrep?1:0))*p.step);
    return;
  }
  if(i>=0&&i!==p.activeIndex){
    fillFrame(p,i-1);p.activeIndex=i;
    render();
    if(frac<span*.58){
      p.cancelFx?.();
      p.cancelFx=playBattleFx({events:f[i].events,board:p.board,resolveSlot:slotElement,duration:span,reduced:prefs.reduced,sound:prefs.sound});
      manaPulse(f[i].events,'mana-spent');
    }
  }
  const fresh=i>=0&&i>p.index&&frac>=span*.59;
  if(fresh)fillFrame(p,i);
  render();
  if(fresh)manaPulse(f[i].events,'mana');
  const wait=i<0?Math.max(20,-age):frac<span*.59?Math.max(15,span*.59-frac):Math.max(15,span-frac);
  p.timer=setTimeout(updatePlayback,wait+4);
}
function skipBattle(){
  const p=playback;if(!p)return;
  if(p.replay){stopReplay();return}
  clearTimeout(p.timer);p.cancelFx?.();p.cancelSiege?.();p.siegePlayed=true;
  fillFrame(p,p.b.frames.length-1);p.outcome=true;p.siegeHit=true;p.done=true;render();
}
function selectedEqual(x){return selected&&Object.entries(x).every(([k,v])=>selected[k]===v)}
function statusLabel(u){
  const ss=(u?.statuses??[]).map(s=>statusNames[s]??s);if(u?.shield>0)ss.push('Щит '+u.shield);
  return ss.join(', ');
}
const isReserve=spot=>spot?.zone==='bench'&&spot.slot>=4;
const spotFits=(unit,spot)=>!unit||spot.zone==='board'||isReserve(spot)===isCreep(unit);
const iconArt={
  atk:'<path d="M3 13 13 3l2 2L5 15m-2-5 5 5m-6 2 3-3"/>',
  hp:'<path d="M9 15.5 2.9 9.3A4 4 0 0 1 9 4.3a4 4 0 0 1 6.1 5Z" fill="currentColor" stroke="none"/>',
  gold:'<path d="M9 1.8 16.2 9 9 16.2 1.8 9Z" fill="none"/><path d="M9 5.2 12.8 9 9 12.8 5.2 9Z" fill="currentColor" stroke="none"/>',
  mana:'<path d="M9 1.7 14.8 9 9 16.3 3.2 9Z" fill="currentColor" stroke="none"/>'
};
const cardIcon=key=>'<svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+iconArt[key]+'</svg>';
const cardStat=(key,value,label)=>'<span class="card-badge '+key+'-value" aria-label="'+label+' '+value+'">'+cardIcon(key)+'<b>'+value+'</b></span>';
function manaBadge(c,u=null){
 if(!c?.active)return '';
 const mana=number(u?.mana), spent=Boolean(u?.spent), ready=mana>=CAST_MANA;
 const label=u?(spent?'Способность уже потрачена':ready?'Способность готова: '+mana+' из '+CAST_MANA+' маны':mana+' из '+CAST_MANA+' маны'):'Стоимость способности: '+CAST_MANA+' маны';
 const title=ready&&!spent?label+'. Сработает на следующем доступном шаге.':label;
 return '<span class="mana-meter '+(u?'on-unit':'shop-mana')+(spent?' spent':ready?' ready-mana':'')+'" title="'+esc(title)+'" aria-label="'+esc(label)+'">'+cardIcon('mana')+
   '<b>'+(spent?'✓':u?mana+'/'+CAST_MANA:CAST_MANA)+'</b>'+
   (u&&!spent?'<span class="mana-segments" aria-hidden="true">'+Array.from({length:CAST_MANA},(_,i)=>'<i'+(mana>i?' class="charged"':'')+'></i>').join('')+'</span>':'')+'</span>';
}
function unitTile(u,{seat,zone='board',slot,foe=false,closed=false,interactive=false}){
  const c=cardOf(u);
  const name=c?.name;
  const stats=c?[u?.atk??c.atk+(u.upgraded?GOLDEN_BONUS:0),u?.hp??c.hp+(u.upgraded?GOLDEN_BONUS:0)]:null;
  const sel=selectedEqual({kind:'owned',zone,slot});
  const spot={zone,slot};
  const target=interactive&&(canPlace(state.you,selected,spot)||(runeMode&&!!u&&!isCreep(u)&&zone==='board'));
  const preview=target&&zone==='board'&&!runeMode?previewPlacement(state.you,selected,spot):null;
  const cls=['unit',c?.temporary||isReserve(spot)?'temporary':'',c?'filled':closed?'facedown':'empty',u?.upgraded?'upgraded':'',sel?'is-selected':'',target?'is-target':'',preview?'preview-'+preview.tone:'',u?.uid&&state?.you?.rune?.uid===u.uid?'rune-equipped':''].join(' ');
  const title=name+(u?.upgraded?' · Золотая':'')+(statusLabel(u)?' · '+statusLabel(u):'')+(c?.active?(u.spent?' · Способность потрачена':u.mana!==undefined?' · Мана '+u.mana+'/'+CAST_MANA:' · Стоимость способности '+CAST_MANA+' маны'):'');
  const label=closed?'Скрытый слот соперника':c?title:(zone==='bench'?(isReserve(spot)?'Пустое место крипа':'Пустое место запаса'):slot%2===0?'Пустой фронт':'Пустой тыл');
  const manaDisplay=manaBadge(c,u);
  const marker=u?.shield>0?'◈':u?.statuses?.includes('stunned')?'★':u?.statuses?.includes('antiheal')?'⊘':u?.statuses?.length?'◆':'';
  const contents=c?portrait(c.id)+(c.temporary?'<span class="creep-badge" title="Крип на один раунд" aria-hidden="true">⧖</span>':'')+(marker?'<span class="status-marker" title="'+esc(statusLabel(u))+'" aria-label="'+esc(statusLabel(u))+'">'+marker+'</span>':'')+manaDisplay+'<span class="unit-name">'+esc(name)+'</span><span class="stats">'+cardStat('atk',stats[0],'Атака')+cardStat('hp',stats[1],'Здоровье')+'</span>':('<span class="unit-symbol" aria-hidden="true">'+(closed?'·':'+')+'</span>');
  return '<button class="'+cls+'" type="button" '+(c&&interactive?'draggable="true" ':'')+'data-kind="tile" data-seat="'+seat+'" data-slot="'+slot+'" data-zone="'+zone+'" data-side="'+(foe?'foe':'own')+'" aria-label="'+esc(label+(preview?' · '+preview.text:''))+'" title="'+esc(preview?.text??label)+'" '+(!interactive&&!c?'disabled':'')+'>'+contents+'</button>';
}
function laneSynergy(own,i){return pairRole(own[i*2],own[i*2+1]);}
function lanePlacement(i){
  if(!selected||runeMode||!canEdit()||playback?.replay)return '';
  const rows=[i*2,i*2+1].map((slot,j)=>{
    const tip=previewPlacement(state.you,selected,{zone:'board',slot});
    return tip?'<span class="position-cue" data-cue="'+tip.tone+'"><b>'+(j?'Тыл':'Фронт')+'</b> '+esc(tip.text)+'</span>':'';
  }).filter(Boolean);
  return rows.length?'<div class="position-preview">'+rows.join('')+'</div>':'';
}
function renderField(){
  const inBattle=state.phase==='battle'||playback?.replay;
  const seat=state.seat, foe=1-seat;
  const board=inBattle?(playback?.board??latestBattle?.initial??[emptyBoard(),emptyBoard()]):null;
  const own=board?.[seat]??boardInShop();
  const opp=board?.[foe]??emptyBoard();
  const sideCards=side=>side===seat?own:opp;
  const battleResult=playback?.outcome?playback.b:null;
  uiHTML('battlefield',laneNames.map(([title,sub],i)=>{
    const role=laneSynergy(own,i), syn=SYNERGIES[role];
    const winner=battleResult?.lanes?.[i];
    const result=!battleResult?(winner===undefined&&!inBattle?'Расстановка скрыта':''):winner===seat?'Линия взята':winner===foe?'Проиграна':'Ничья на линии';
    const resultMark=!battleResult?'':winner===seat?'own':winner===foe?'foe':'draw';
    const tiles=(arr,index,indices,foeSide)=>indices.map(j=>unitTile(arr[j],{seat:index,slot:j,foe:foeSide,closed:foeSide&&!inBattle,interactive:!foeSide&&canEdit()&&!playback?.replay})).join('');
    return '<div class="lane" data-lane="'+i+'"><div class="lane-name"><strong>'+title+'</strong><small>'+sub+'</small>'+(syn?'<button type="button" data-ui="synergy" data-role="'+role+'" title="'+esc(syn.name)+'">'+roleIcons[role]+' '+esc(syn.name)+'</button>':'')+'</div><div class="side-tiles">'+tiles(sideCards(0),0,[i*2+1,i*2],seat!==0)+'</div><div class="midline" aria-hidden="true"><span>◇</span></div><div class="side-tiles">'+tiles(sideCards(1),1,[i*2,i*2+1],seat!==1)+'</div><div class="lane-result" data-win="'+resultMark+'" title="'+esc(result)+'">'+esc(result)+'</div>'+(!inBattle?lanePlacement(i):'')+'</div>';
  }).join(''));
  const hint=inBattle?(playback?.done?'Раунд рассчитан.':'Бойцы действуют автоматически, не меняя позиции.'):(runeMode?'Выбери героя на поле для руны.':selected?.kind==='shop'?(mergeTarget(selected.cardId)?'Покупка второй копии сразу улучшит героя до золотого.':'Выбери свободный фронт, тыл или место в запасе.'):selected?.kind==='owned'?'Выбери другой слот для переноса или обмена.':'Выбери карту в таверне, затем место на линии или в запасе.');
  setText('fieldHint',hint);
  setText('oppStatus',!state.opponent?.online?'Соперник не в сети':state.opponent?.ready?'Соперник готов':'Тир соперника '+(tiers[state.opponent?.tier]||'I'));
}
function actionButton(label,type,disabled=false,extra=''){return '<button type="button" data-action="'+type+'" '+(disabled?'disabled ':'')+extra+'>'+esc(label)+'</button>'}
function renderShop(){
  const you=state.you;
  const edit=canEdit()&&!playback?.replay;
  setText('tierTag',tiers[you.tier]||'I');setText('shelfCount',(you.shop??[]).filter(Boolean).length+' / '+(you.shop?.length??0));setText('goldAmount',you.gold);setText('dockGold',you.gold);
  setText('benchCount',benchInShop().slice(0,4).filter(Boolean).length+'/4');
  setText('creepCount',benchInShop().slice(4,6).filter(Boolean).length+'/2');
  uiHTML('shop',(you.shop??[]).map((cardId,i)=>{
    const c=cardOf(cardId);
    if(!c)return '<div class="shelf-entry"><button type="button" class="shop-card empty" disabled aria-label="Место продано">·</button></div>';
    const merges=edit&&!!mergeTarget(cardId);
    return '<div class="shelf-entry"><button type="button" class="shop-card '+(merges?'can-merge ':'')+(selectedEqual({kind:'shop',slot:i})?'is-selected':'')+'" data-kind="shop" data-slot="'+i+'" '+(edit?'draggable="true" ':'')+'aria-label="'+esc(c.name)+', уровень '+c.tier+', атака '+c.atk+', здоровье '+c.hp+', '+HERO_COST+' золота'+(merges?', покупка соберёт золотую карту':'')+(c.active?', способность стоит '+CAST_MANA+' маны':'')+'" title="'+esc(c.description)+'">'+portrait(c.id)+manaBadge(c)+'<span class="price">'+cardIcon('gold')+'<b>'+HERO_COST+'</b></span><strong class="hero-label">'+esc(c.name)+'</strong><small class="hero-role">'+roleIcons[c.role]+' '+esc(c.roleName)+' · '+tiers[c.tier]+'</small><span class="stats">'+cardStat('atk',c.atk,'Атака')+cardStat('hp',c.hp,'Здоровье')+'</span>'+(merges?'<span class="shelf-merge">✦ В золотую</span>':'')+'</button><button type="button" class="shelf-info subtle" data-ui="offer-detail" data-slot="'+i+'" aria-label="Описание '+esc(c.name)+'" title="Описание карты">ⓘ</button></div>';
  }).join(''));
  const upCost=you.upgradeCost;
  const upgradeLabel=tavernUpgradeHint(you,state.round,tiers);
  const canReady=state.phase==='shop'&&!pending&&!playback?.replay;
  const readyLabel=state.phase==='battle'?'Идёт автобой':you.ready?'Отменить готовность':'Готов';
  uiHTML('tavernControls',actionButton('Обновить · 1','reroll',!edit||you.gold<1)+actionButton(you.frozen?'Разморозить':'Заморозить','freeze',!edit||(!you.frozen&&!you.shop?.some(Boolean)),'aria-pressed="'+Boolean(you.frozen)+'"')+actionButton(upgradeLabel,'upgrade',!edit||!you.canUpgrade||you.gold<upCost,'class="wide soft-green tier-action"')+actionButton(readyLabel,'ready',!canReady,'class="wide gold-action inline-ready"'));
  uiHTML('dockAction',actionButton(you.ready?'Не готов':'Готов','ready',!canReady,'class="gold-action"'+(you.ready?' aria-label="Отменить готовность"':'')));
  const merge=selected?.kind==='shop'?mergeTarget(selected.cardId):null;
  const place=merge?.zone==='board'?'на поле ('+laneNames[merge.slot>>1][0].toLowerCase()+', '+(merge.slot%2?'тыл':'фронт')+')':'в запасе';
  const info=[you.frozen?'Полка заморожена до следующего раунда.':'',merge?'После покупки '+cardOf(selected.cardId).name+' станет золотым: '+(merge.zone==='board'?'останется '+place+'.':'останется в запасе, если не выбрать свободный боевой слот.'):''].filter(Boolean).join(' ');
  setText('shopStatus',info);setHidden('shopStatus',!info);
  uiHTML('bench',Array.from({length:4},(_,slot)=>unitTile(benchInShop()[slot],{seat:state.seat,zone:'bench',slot,interactive:edit})).join(''));
  uiHTML('creepBench',[4,5].map(slot=>unitTile(benchInShop()[slot],{seat:state.seat,zone:'bench',slot,interactive:edit})).join(''));
  let selectHTML='';
  if(you.rune&&edit)selectHTML='<button data-ui="equip-mode" type="button" aria-pressed="'+runeMode+'">'+(runeIcons[you.rune.id]??'✦')+' '+esc(RUNE_DEFS[you.rune.id]?.name)+' · '+(you.rune.uid?'Переназначить':'Назначить')+'</button>'+(you.rune.uid?'<button data-ui="unequip" type="button">Снять руну</button>':'');
  if(selected&&!runeMode){
    const u=selected.kind==='shop'?selected.cardId:pickFrom(selected),c=cardOf(u);
    if(c){
      selectHTML+='<span class="selection-name">'+esc(c.name)+'</span><button type="button" data-ui="detail">Описание</button>';
      if(selected.kind==='shop')selectHTML+='<button type="button" class="soft-green" data-ui="buy-auto" '+(!edit||you.gold<HERO_COST?'disabled':'')+'>'+buyLabel(c.id)+'</button>';
      else if(edit&&!c.temporary){
        selectHTML+='<button type="button" class="danger" data-ui="sell">Продать · '+(u.upgraded?2:1)+'</button>';
      }
      selectHTML+='<button type="button" data-ui="clear-selection" aria-label="Снять выбор">×</button>';
    }
  }
  if(runeMode)selectHTML+='<button type="button" data-ui="clear-selection">Отмена</button>';
  if(!selected&&!runeMode&&state.phase==='shop'&&latestBattle&&!playback?.replay)selectHTML+='<button type="button" data-ui="replay">Повтор прошлого боя</button>';
  uiHTML('selection',selectHTML);
}
function renderRunes(){
  setHidden('runePanel',state.phase!=='runes');
  if(state.phase!=='runes')return;
  const mine=state.runeChooser===state.seat;
  uiHTML('runePanel','<span class="eyebrow">ПЕРЕД ЗАКУПКОЙ</span><h2>Руны у переправы</h2><p>'+(mine?'Выбери одну руну. Вторая достанется сопернику.':'Соперник выбирает первым. Тебе достанется вторая руна.')+'</p><div class="rune-grid">'+(state.runeOffer??[]).map(x=>{
    const d=RUNE_DEFS[x];if(!d)return '';
    return '<button type="button" class="rune-choice" data-rune="'+esc(x)+'" '+(!mine||pending?'disabled':'')+'><span class="rune-icon">'+runeIcons[x]+'</span><span><b>'+esc(d.name)+'</b><small>'+esc(d.text)+'</small></span></button>';
  }).join('')+'</div>');
}
function renderBattle(){
  const p=playback;
  setHidden('battlePanel',state.phase!=='battle'&&!p?.replay);
  if(!p)return;
  const tick=p.b.frames[Math.max(p.index,p.activeIndex)]?.tick??0;
  setText('tickTag',p.done?'ИТОГ':p.outcome?'ОСАДА':tick>0?'ШАГ '+tick+' / 8':'ПОДГОТОВКА');
  uiHTML('battleActions','<button type="button" class="subtle" data-ui="skip-battle">'+(p.replay?'Закрыть повтор':p.done?'Показ завершён':'Пропустить анимацию')+'</button>');
  let events=p.logs.filter(e=>e.text&&!['attack','cast'].includes(e.type));
  if(!events.length)events=p.logs.filter(e=>e.text);
  const last=events.slice(-16).reverse();
  const score=p.b.wins;
  uiHTML('combatLog',(p.outcome&&Array.isArray(score)?'<li class="battle-score">Выигранные линии: '+number(score[state.seat])+' : '+number(score[1-state.seat])+(p.b.damage?(p.siegeHit?' · '+p.b.damage+' урона ':' · Готовится выстрел: '+p.b.damage+' урона ')+(p.b.winner===state.seat?'сопернику':'твоему трону'):' · Без урона трону')+'</li>':'')+
    (last.length?last.map(e=>'<li><span class="muted">'+(e.tick===0?'До боя':'Шаг '+e.tick)+'</span> · '+esc(e.text)+'</li>').join(''):'<li class="muted">Отряды готовятся к столкновению.</li>'));
}
function renderResult(){
  setHidden('resultPanel',state.phase!=='ended');
  if(state.phase!=='ended')return;
  const title=state.winner==null?'Ничья':state.winner===state.seat?'Победа':'Поражение';
  const cause=state.reason==='forfeit'?'Противник покинул матч.':state.reason==='abandoned'?'Матч завершён из-за отключения.':'Матч завершён.';
  uiHTML('resultPanel','<span class="eyebrow">ОСАДА ЗАВЕРШЕНА</span><h2>'+title+'</h2><p>'+esc(cause)+' '+(state.opponent?.rematch?'Соперник предлагает реванш.':'')+'</p><div class="inline-actions">'+actionButton(state.you.rematch?'Ждём ответ':'Реванш','rematch',pending||state.you.rematch,'class="gold-action"')+actionButton('Освободить место','leave',pending)+(latestBattle?'<button type="button" data-ui="replay">Повтор боя</button>':'')+'</div>');
}
function renderLobby(){
  const occ=number(state?.occupied);
  const mine=hasSeat(), waiting=state?.phase==='waiting'&&mine;
  setText('occupancy',state?occ+' / 2':'– / 2');
  uiHTML('roomSeats',Array.from({length:2},(_,i)=>{
    const occupied=(occ===2)||(occ===1&&(mine?i===state.seat:i===0));
    return '<span class="'+(occupied?'occupied ':'')+(mine&&i===state.seat?'own':'')+'">'+(mine&&i===state.seat?'Твоё место':occupied?'Место занято':'Место '+(i+1))+'</span>';
  }).join(''));
  let msg='', label='';
  if(!state){msg='Проверяем комнату…';label='Участвовать'}
  else if(waiting){msg='Ждём второго игрока. Отправь ему ссылку на эту страницу.';label='Освободить место'}
  else if(occ>=2){msg='Оба места заняты. Можно подождать здесь, пока освободится место.';label='Комната занята'}
  else if(occ===1){msg='Уже есть один игрок. Можно присоединиться.';label='Участвовать'}
  else{msg='Оба места свободны.';label='Участвовать'}
  setText('lobbyState',msg);setText('joinBtn',label);$('joinBtn').disabled=!state||pending||(occ>=2&&!waiting);
}
function renderClock(){
  const el=$('timerLabel');
  if(!state||!hasSeat())return;
  if(!state.deadline||state.phase==='ended'){el.textContent=state.phase==='ended'?'Финальный счёт':'—';el.classList.remove('urgent');return}
  const s=Math.max(0,Math.ceil((state.deadline-Date.now()-offset)/1000));
  const text=Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
  if(el.textContent!==text)el.textContent=text;
  el.classList.toggle('urgent',s<10&&state.phase!=='battle');
  if($('dockTime').textContent!==text)setText('dockTime',text);
  $('dockTimer').classList.toggle('urgent',s<10);
}
function render(){
  const show=!!(state&&hasSeat()&&state.you&&!['empty','waiting'].includes(state.phase));
  setHidden('lobby',show);setHidden('game',!show);
  const dock=show&&state.phase==='shop'&&!playback?.replay;
  setHidden('recruitDock',!dock);document.body.classList.toggle('with-recruit-dock',dock);
  if(!show){renderLobby();return}
  const index=state.seat;
  const playing=playback&&(state.phase==='battle'||playback.replay)?playback:null;
  let prior=playing?.b.before;
  if(playing&&!prior&&playing.replay&&playing.b.after){prior=[...playing.b.after];if(hasSiege(playing.b))prior[1-playing.b.winner]=Math.min(24,prior[1-playing.b.winner]+playing.b.damage);}
  const shownHp=playing?(playing.siegeHit?playing.b.after:prior)??state.hp:state.hp;
  const mine=number(shownHp?.[0],24), foe=number(shownHp?.[1],24);
  setText('lightLabel',index===0?'СВЕТ · ТЫ':'СВЕТ · СОПЕРНИК');
  setText('darkLabel',index===1?'ТЬМА · ТЫ':'ТЬМА · СОПЕРНИК');
  setText('healthMine',mine);setText('healthFoe',foe);
  $('healthMineTrack').style.setProperty('--hp',clamp(mine/24,0,1)*100+'%');$('healthFoeTrack').style.setProperty('--hp',clamp(foe/24,0,1)*100+'%');
  setText('phaseTag',playback?.replay?'ПОВТОР':matchPhases[state.phase]??'ДУЭЛЬ');
  setText('roundLabel','Раунд '+number(state.round,1));renderClock();
  validSelection();renderField();renderRunes();renderBattle();renderResult();
  setHidden('tavernPanel',!['shop','battle'].includes(state.phase));
  if(['shop','battle'].includes(state.phase))renderShop();
}
function tileClick(el,event){
  const target={zone:el.dataset.zone,slot:Number(el.dataset.slot)},seat=Number(el.dataset.seat);
  const liveBoard=playback?.board;
  const u=(state.phase==='battle'||playback?.replay)&&target.zone==='board'?liveBoard?.[seat]?.[target.slot]:(seat===state.seat?pickFrom(target):null);
  if(!canEdit()||playback?.replay||seat!==state.seat){if(u)cardDetail(u);return}
  if(runeMode){
    if(u&&!isCreep(u)&&target.zone==='board')act('equipRune',{uid:u.uid});
    else notice('Руну можно назначить только герою на линии.');
    return;
  }
  if(selected?.kind==='shop'){
    if(state.you.gold<HERO_COST){notice('Не хватает золота для покупки.');return}
    if(!canBuyInto(selected.cardId,u,target)){notice('Выбери свободное место героя или такую же обычную карту.');return}
    act('buy',{shopSlot:selected.slot,to:target});return;
  }
  if(selected?.kind==='owned'){
    if(selected.zone===target.zone&&selected.slot===target.slot){if(u)cardDetail(u);return}
    if(!spotFits(pickFrom(selected),target)||!spotFits(u,selected)){notice('Для крипа выбери свободный боевой слот или место подмоги.');return;}
    act('move',{from:{zone:selected.zone,slot:selected.slot},to:target});return;
  }
  if(u){
    select({kind:'owned',zone:target.zone,slot:target.slot,uid:u.uid});
    if(event?.shiftKey)cardDetail(u);
  }
}
function copyInvite(){
  const link=location.origin+location.pathname;
  if(navigator.clipboard?.writeText)navigator.clipboard.writeText(link).then(()=>notice('Ссылка скопирована')).catch(()=>dialog('Ссылка на комнату','<p><a href="'+esc(link)+'">'+esc(link)+'</a></p>'));
  else dialog('Ссылка на комнату','<p><a href="'+esc(link)+'">'+esc(link)+'</a></p>');
}
function confirmLeave(){
  if(state?.phase==='waiting'||state?.phase==='ended'){act('leave');return}
  dialog('Выйти из партии?','<p>Это завершит матч в пользу соперника.</p><div class="detail-actions"><button type="button" class="danger" data-ui="confirm-leave">Выйти</button></div>');
}
$('joinBtn').addEventListener('click',()=>state?.phase==='waiting'&&hasSeat()?confirmLeave():join());
$('rulesBtn').addEventListener('click',showRules);
$('cardbookBtn').addEventListener('click',showCardbook);
$('settingsBtn').addEventListener('click',showSettings);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('dialog').open){clearSelection();render()}});
document.addEventListener('click',e=>{
  const el=e.target.closest('button');
  if(!el||el.disabled)return;
  if(prefs.sound)unlockSound();
  if(el.dataset.rune){act('rune',{runeId:el.dataset.rune});return}
  if(el.dataset.action){const type=el.dataset.action;act(type,type==='ready'?{ready:!state.you.ready}:{});return}
  if(el.dataset.kind==='tile'&&hasSeat()){tileClick(el,e);return}
  if(el.dataset.kind==='shop'){
    const slot=+el.dataset.slot, id=state.you.shop[slot];
    if(!canEdit()||playback?.replay){cardDetail(id);return}
    if(selectedEqual({kind:'shop',slot})||e.shiftKey){cardDetail(id,{slot,shelf:state.you.shopId});return}
    select({kind:'shop',slot,cardId:id});return
  }
  switch(el.dataset.ui){
    case 'rules':showRules();break;
    case 'shop-odds':dialog('Шансы таверны',renderOdds({currentTier:state?.you?.tier,nextShopGuaranteed:state?.you?.nextShopGuaranteed}),'guide');break;
    case 'cardbook':showCardbook();break;
    case 'book-reset':{for(const id of ['bookSearch','bookTier','bookRole'])$(id).value='';$('bookSearch').focus();refreshCardbook();break;}
    case 'invite':copyInvite();break;
    case 'leave':confirmLeave();break;
    case 'confirm-leave':$('dialog').close();act('leave');break;
    case 'skip-battle':skipBattle();break;
    case 'replay':if(latestBattle)startPlayback(latestBattle,true);break;
    case 'clear-selection':clearSelection();render();break;
    case 'unequip':act('equipRune',{uid:null});break;
    case 'equip-mode':selected=null;runeMode=!runeMode;render();break;
    case 'synergy':{const s=SYNERGIES[el.dataset.role];if(s)dialog(s.name,describeSynergy(el.dataset.role,{heading:false}));break;}
    case 'detail':if(selected)cardDetail(selected.kind==='shop'?selected.cardId:pickFrom(selected),selected.kind==='shop'?{slot:selected.slot,shelf:state.you.shopId}:null);break;
    case 'offer-detail':{const slot=Number(el.dataset.slot),id=state?.you?.shop?.[slot];if(id)cardDetail(id,{slot,shelf:state.you.shopId});break;}
    case 'offer-buy':{const slot=Number(el.dataset.slot);if(!canEdit()||state.you.shopId!==el.dataset.shelf||state.you.shop?.[slot]!==el.dataset.offer){$('dialog').close();notice('Полка или фаза изменилась. Выбери карту заново.');break;}$('dialog').close();act('buy',{shopSlot:slot});break;}
    case 'buy-auto':if(selected?.kind==='shop'){if($('dialog').open)$('dialog').close();act('buy',{shopSlot:selected.slot});}break;
    case 'sell':if(selected?.kind==='owned')act('sell',{from:{zone:selected.zone,slot:selected.slot}});break;
  }
});
let drag=null;
document.addEventListener('dragstart',e=>{
  const el=e.target.closest('[data-kind]');
  if(!el||!canEdit())return;
  const slot=+el.dataset.slot;
  drag=el.dataset.kind==='shop'?{kind:'shop',slot,cardId:state.you.shop[slot],shopId:state.you.shopId}:el.dataset.seat===String(state.seat)?{kind:'owned',zone:el.dataset.zone,slot}:null;
  if(drag){e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','three-lines-card')}
});
document.addEventListener('dragover',e=>{const el=e.target.closest('[data-kind=tile]');if(drag&&el?.dataset.seat===String(state?.seat)){e.preventDefault();e.dataTransfer.dropEffect='move'}});
document.addEventListener('drop',e=>{
  const el=e.target.closest('[data-kind=tile]');if(!drag||el?.dataset.seat!==String(state?.seat)||!canEdit())return;
  e.preventDefault();const to={zone:el.dataset.zone,slot:+el.dataset.slot},move=drag;drag=null;
  if(move.kind==='shop'){if(move.shopId!==state.you.shopId||move.cardId!==state.you.shop[move.slot]){notice('Полка изменилась. Выбери карту заново.');return}if(!canBuyInto(move.cardId,pickFrom(to),to)){notice('Выбери свободное место героя или такую же обычную карту.');return}act('buy',{shopSlot:move.slot,to})}
  else if(move.zone!==to.zone||move.slot!==to.slot)act('move',{from:{zone:move.zone,slot:move.slot},to});
});
document.addEventListener('dragend',()=>{drag=null});
window.addEventListener('online',poll);
window.addEventListener('offline',()=>connection('offline'));
document.addEventListener('visibilitychange',()=>{if(!document.hidden){poll();if(playback&&!playback.done){clearTimeout(playback.timer);updatePlayback()}}});
setInterval(poll,900);
setInterval(renderClock,190);
poll();
