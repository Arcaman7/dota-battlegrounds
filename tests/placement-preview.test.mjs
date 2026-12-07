import test from 'node:test';
import assert from 'node:assert/strict';
import {canPlace,previewPlacement,positionEffect,tavernUpgradeHint} from '../dist/client/placement.mjs';
import {CARDS} from '../dist/client/cards.mjs';
import {act,emptyRoom,join,snapshot} from '../dist/server/room.mjs';
const u=(id,upgraded=false)=>({id,uid:id,upgraded});
const slot=slot=>({zone:'board',slot});
const board=(a=null,b=null,...rest)=>[a,b,...rest,...Array(4-rest.length).fill(null)];
const player=(field=board(),bench=Array(6).fill(null),gold=6)=>({board:field,bench,gold});
const offer=cardId=>({kind:'shop',cardId,slot:0});
test('new positions show Drow’s exact bonus and the guard pair without using opponent state',()=>{
 const own=player(board(u('axe')));
 assert.match(previewPlacement(own,offer('drow'),slot(1)).text,/\+1 урон.*Axe/);
 assert.equal(previewPlacement(own,offer('treant'),slot(1)).tone,'pair');
 assert.match(previewPlacement(own,offer('treant'),slot(1)).text,/Прикрытие/);
 assert.equal(previewPlacement(own,offer('drow'),slot(0)),null);
 assert.match(positionEffect(u('drow',true),board(u('axe')),1),/\+2 урон/);
 assert.match(positionEffect(u('drow'),board(),1),/бонуса к выстрелу нет/);
});
test('moving an owned hero previews broken pairs and checks actual reserve rules',()=>{
 const own=player(board(u('axe'),u('treant'),u('creep-melee')));
 const move={kind:'owned',zone:'board',slot:0};
 assert.match(previewPlacement(own,move,slot(3)).text,/В прежней линии пропадёт «Прикрытие»/);
 assert.equal(canPlace(own,move,{zone:'bench',slot:4}),false);
 assert.equal(canPlace(own,{...move,slot:2},{zone:'bench',slot:4}),true);
 assert.equal(canPlace(own,move,slot(0)),false);
 assert.equal(canPlace(player(board(),undefined,2),offer('drow'),slot(0)),false);
});
test('golden preview leaves deployed Riki in the existing position even if another empty tile is clicked',()=>{
 const own=player(board(u('riki')));
 const tip=previewPlacement(own,offer('riki'),slot(3));
 assert.equal(tip.tone,'gold');assert.deepEqual(tip.actual,slot(0));
 assert.match(tip.text,/останется в прежнем/);
 assert.match(previewPlacement(own,offer('riki'),slot(0)).text,/Станет золотой/);
 assert.match(previewPlacement(player(board(),[u('riki')]),offer('riki'),slot(1)).text,/Станет золотой/);
});
test('tavern renders the actual unlock reason and amount from the server state',()=>{
 const r=emptyRoom();join(r,'a','A',0);join(r,'b','B',0);
 const tiers=['','I','II','III','IV','V'];
 const s=()=>snapshot(r,'a',1,1).you;
 const p=r.seats[0];p.tier=2;p.gold=5;
 assert.match(tavernUpgradeHint(s(),r.round,tiers),/с раунда 4/);
 r.round=4;
 assert.equal(tavernUpgradeHint(s(),r.round,tiers),'Тир III · не хватает 2 зол.');
 p.gold=7;assert.equal(tavernUpgradeHint(s(),r.round,tiers),'Тир III · 7 зол.');
 act(r,'a',{type:'upgrade',matchId:r.matchId,round:r.round},1);
 assert.match(tavernUpgradeHint(s(),r.round,tiers),/не в этот раунд/);
});
test('all hero names have valid position hints in the front and back rows',()=>{
 for(const card of CARDS)for(const pos of [0,1])assert.ok(positionEffect(u(card.id),board(u('axe'),u('treant')),pos).length>=8,card.id);
});
