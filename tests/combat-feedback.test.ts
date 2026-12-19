import {newBattleReview} from '../src/core/battle-review.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { armyScale, combatCaption, hitScale, drawArmyScale, drawBanner } from '../src/render/combat-feedback.ts';
import { factionColor } from '../src/render/faction-palette.ts';
import { createBattle } from '../src/core/battle.ts';
import { canvasRecorder } from './canvas-recorder.ts';
import { drawFieldHeader } from '../src/render/battlefield-ui.ts';

test('scale thresholds track remaining strength; cues never mutate battle and reject invalid particles',()=>{
  assert.deepEqual([1,14,15,44,45,100].map(armyScale),[0,0,1,1,2,2]);
  const b=createBattle('A01',{id:'feedback',ruleRevision:'1.8'}),before=JSON.stringify(b),d=canvasRecorder();
  for(const age of [-1,0,75,150,360,NaN])for(const reduced of [true,false]){
    drawArmyScale(d.ctx,{x:50,y:50},45,'P',true,true,100,reduced);
    assert.equal(hitScale(age,reduced),!reduced&&age===75?.9:1);
  }
  assert.equal(d.depth(),0);assert.equal(JSON.stringify(b),before);assert.equal(hitScale(NaN,false),1);
});
test('plain marching standards identify the four factions by colour and stitching and restore paint state',()=>{
  const marks=new Set<string>();
  for(const faction of ['P','E1','E2','E3'] as const){
    const d=canvasRecorder(),stitches:number[][]=[];
    d.ctx.fillStyle='#123456';d.ctx.fill=()=>assert.equal(d.ctx.fillStyle,factionColor(faction));
    d.ctx.lineTo=(x,y)=>stitches.push([x,y]);
    drawBanner(d.ctx,faction,'plain',1,0);
    assert.equal(d.depth(),0);assert.equal(d.ctx.fillStyle,'#123456');marks.add(JSON.stringify(stitches));
  }
  assert.equal(marks.size,4);
});
test('captions use real loss rather than raw volley; no fabricated blocked quantity or routine production',()=>{
  const b=createBattle('A01',{id:'feedback',ruleRevision:'1.8'}),base={id:1,atMs:0,targetId:b.camps[0]!.id};
  assert.equal(combatCaption({...base,type:'volley',amount:20},b,[]),null);
  assert.equal(combatCaption({...base,type:'garrison-loss',reason:'volley',amount:3},b,[]),'齐射 -3');
  for(const reason of ['supply','feint','rampart'])assert.equal(combatCaption({...base,type:'card',reason,amount:2},b,[]),null);
  assert.equal(combatCaption({...base,type:'card',reason:'supply',amount:NaN},b,[]),null);
  assert.equal(combatCaption({...base,type:'production',amount:1},b,[]),null);
  assert.equal(combatCaption({...base,type:'arrival',ability:'wood',defenderLoss:0},b,[]),'拒马木垒格挡');
});
test('closing leadership prioritizes cities, then troops, and reports exact ties',()=>{
  const d=canvasRecorder(),draw=(camps:number,troops:number)=>{d.texts.length=0;drawFieldHeader(d.ctx,280,44,'00:30','','',false,[{faction:'P',camps:1,troops:100},{faction:'E1',camps,troops}],true);return d.texts.map(t=>t.text);};
  assert.ok(draw(2,1).includes('蓝 2城·1'));assert.ok(draw(1,99).includes('蓝 1城·99'));assert.ok(draw(1,100).includes('蓝 1城·100'));assert.ok(draw(2,1).includes('城数优先'));
});

import { GameSession } from '../src/app/session.ts';
import { GameView } from '../src/render/game.ts';
import { freshProfile } from '../src/core/progress.ts';
import { applyBattleAction } from '../src/core/battle.ts';
test('committed supply floats once, repeated rendering is pure, and restored feedback clears',()=>{
  const d=canvasRecorder(),s=new GameSession({storage:{async read(){return null;},async write(){},async remove(){}},now:()=>0,random:()=>.3,notify:()=>{},events:()=>{}});
  s.profile=freshProfile(0,'caption');const b=createBattle('A01',{id:'caption',ruleRevision:'1.8',firstDragCompleted:true});s.profile.activeMatch={battle:b,modeId:'arena-four',review:newBattleReview(b),rankedCommitment:true,realStartedAt:0,startWeekId:s.profile.weekId};s.page='battle';
  const v=new GameView(d.ctx,s);v.viewport={width:375,height:812,top:44,bottom:24};v.draw(0);
  const target=b.camps.find(c=>c.owner==='P')!;
  const r=applyBattleAction(b,{kind:'card',cardId:'supply',targetId:target.id,faction:'P',sequence:1});assert.ok(r.ok);v.events(r.events);v.events(r.events);
  const before=JSON.stringify(b);d.texts.length=0;v.draw(100);assert.ok(!d.texts.some(t=>t.text.includes('驰援 +')||t.text==='【奇兵驰援】'));assert.equal(d.texts.filter(t=>t.text==='+10').length,1);assert.equal(JSON.stringify(b),before);
  s.profile.settings.reducedMotion=true;v.draw(10000);assert.equal(JSON.stringify(b),before);
  s.restorationVersion++;d.texts.length=0;v.draw(10001);assert.ok(!d.texts.some(t=>t.text==='+10'));
});
