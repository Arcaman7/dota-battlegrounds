import test from 'node:test';
import assert from 'node:assert/strict';
import {CARDS,CREEPS} from '../dist/client/cards.mjs';
import {listCards,renderBook,renderGuide,renderCardList} from '../dist/client/cardbook.mjs';
import {CAST_MANA,GOLDEN_BONUS,HERO_COST} from '../dist/client/game-values.mjs';
import {resolveBattle} from '../dist/server/battle.mjs';
import {existsSync} from 'node:fs';

test('card book includes each portrait, tier, effect, and golden comparison plus two free creeps',()=>{
  const roster=listCards();
  assert.equal(roster.length,32);
  assert.equal(new Set(roster.map(c=>c.id)).size,32);
  const html=renderBook();
  assert.equal((html.match(/<h3>Золотая<\/h3>/g)??[]).length,30);
  for(const c of roster){
    assert.ok(existsSync(new URL('../dist/client/art/'+c.id+'.webp',import.meta.url)));
    const single=renderCardList({query:c.name}).html;
    assert.ok(single.includes('/art/'+c.id+'.webp'));
    assert.ok(single.includes(c.description));
    if(c.temporary){assert.match(single,/Бесплатно/);assert.doesNotMatch(single,/<h3>Золотая/);continue}
    assert.ok(single.includes(c.upgradeText));
    assert.ok(single.includes('◈ '+HERO_COST));
    assert.ok(single.includes(c.active?CAST_MANA+' маны':'Пассивная'));
    const snapshot=resolveBattle([[{id:c.id,upgraded:true}],[]]).initial[0][0];
    assert.equal(snapshot.atk,c.atk+GOLDEN_BONUS);
    assert.equal(snapshot.hp,c.hp+GOLDEN_BONUS);
    assert.ok(single.includes('Атака <b>'+snapshot.atk+'</b>'));
    assert.ok(single.includes('Здоровье <b>'+snapshot.hp+'</b>'));
  }
});
test('filters compose including Russian aliases, exact tier and no results',()=>{
  assert.deepEqual(listCards({query:'  ЛИНА ',tier:'2',role:'mage'}).map(c=>c.id),['lina']);
  assert.deepEqual(listCards({query:'crystal maiden'}).map(c=>c.id),['maiden']);
  assert.deepEqual(listCards({tier:'0',role:'creep'}),CREEPS);
  assert.equal(listCards({tier:'5'}).length,CARDS.filter(c=>c.tier===5).length);
  assert.equal(renderCardList({query:'<img onerror=alert(1)>'}).count,0);
  assert.match(renderCardList({query:'Zeus',tier:'5'}).html,/Таких карт нет/);
});
test('guide links to the book and covers purchases, mana, merges and victory',()=>{
  assert.match(renderGuide(),/data-ui="cardbook"/);
  assert.match(renderBook(),/data-ui="rules"/);
  for(const word of ['Купи героя','Расставь отряд','Готов','Выиграй больше линий','объединяются автоматически','руны','крипов']) assert.ok(renderGuide().includes(word),word);
});

test('all cards distinguish their own ability from the role-pair effect, without unexplained takt jargon',()=>{
  for(const c of CARDS){
    const html=renderCardList({query:c.name}).html;
    assert.ok(html.includes('Связка роли «'+c.roleName+'»:'),c.id);
    assert.ok(html.includes('Нужны два разных героя этой роли на одной линии: один спереди, другой сзади.'),c.id);
    assert.doesNotMatch(c.description+' '+c.upgradeText,/\bкаст|такт/iu,c.id);
  }
  for(const c of CREEPS)assert.match(renderCardList({query:c.name}).html,/Связки роли нет/);
  assert.match(renderBook(),/Шаг боя<\/b> — один обмен действиями/);
});

test('all five role examples are rendered from the same reference on cards, battlefield and guide',async()=>{
  const {SYNERGIES}=await import('../dist/client/cards.mjs');
  const {describeSynergy}=await import('../dist/client/cardbook.mjs');
  for(const [role,pair] of Object.entries(SYNERGIES)){
    const c=CARDS.find(c=>c.role===role);
    const detail=describeSynergy(role,{heading:false});
    for(const html of [detail,renderGuide(),renderCardList({query:c.name}).html]){
      assert.ok(html.includes(pair.example),role);
      assert.ok(html.includes(pair.text),role);
    }
  }
});
