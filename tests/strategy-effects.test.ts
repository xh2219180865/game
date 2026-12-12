import test from 'node:test';
import assert from 'node:assert/strict';
import {createBattle,factionOf} from '../src/core/battle.ts';
import {CURRENT_RULES,emptyPassives,volleyDamage} from '../src/core/config.ts';
import {defendedDamage,defenseMultiplier} from '../src/core/city-abilities.ts';
import {rewardCapture} from '../src/core/tactics.ts';
import type {BattleEvent} from '../src/core/types.ts';
import {passiveRewardPreview,strategyDetail} from '../src/render/strategy-pages.ts';

const current={...CURRENT_RULES,strategyVersion:1 as const};
function match(spoils:number,legacy=false){
  const b=createBattle('A01',{id:'strategy-effects',...(legacy?CURRENT_RULES:current),
    passives:{...emptyPassives(),spoils},strategyLoadout:['march','supply','mobilize','feint','rampart','recall']});
  return {b,p:factionOf(b,'P')!,home:b.camps.find(c=>c.owner==='P')!};
}

test('spoils applies from the first layer after the common refund, ignoring ready cards and following slot order',()=>{
  for(const [layers,extra] of [[0,0],[1,1000],[2,1500],[3,2000],[20,2000]] as const){
    const {b,p}=match(layers),ready=p.orders!.readyAt;
    Object.assign(ready,{march:3500,supply:7000,mobilize:7000,recall:10000});
    const refunds:BattleEvent['orderRefunds']={};
    assert.equal(rewardCapture(b,p,true,refunds),4000+extra);
    assert.deepEqual(refunds,{march:3500,supply:4000+extra,mobilize:4000,recall:4000});
    assert.equal(ready.supply,3000-extra);
    assert.equal(ready.mobilize,3000);
    const old=match(layers,true);
    old.p.orders!.readyAt.supply=7000;
    assert.equal(rewardCapture(old.b,old.p,true),layers>=3?6000:4000);
    assert.equal(volleyDamage(100,p),volleyDamage(100,old.p));
  }
});

test('spoils skips neutral captures, cannot spill an unused refund and never affects computers',()=>{
  const {b,p}=match(2),ready=p.orders!.readyAt;
  p.passives.stratagem=3;
  Object.assign(ready,{supply:10750,march:12000});
  assert.equal(rewardCapture(b,p,false),5000);
  assert.equal(rewardCapture(b,p,true),5750);
  assert.equal(ready.supply,0);assert.equal(ready.march,2000);
  assert.equal(rewardCapture(b,p,true),2000);
  assert.equal(rewardCapture(b,p,true),0);
  const enemy=factionOf(b,'E1')!;
  enemy.passives.spoils=3;enemy.orders!.readyAt.supply=7000;
  assert.equal(rewardCapture(b,enemy,true),4000);
});

test('recall guard needs a garrison, combines with innate defence and picks the stronger active protection',()=>{
  const {b,home,p}=match(0);
  home.recallUntil=3000;
  assert.equal(defenseMultiplier(b,home,false,0),10000);
  assert.equal(defenseMultiplier(b,home,false),8000);
  assert.equal(defenseMultiplier(b,home,false,home.garrison,true,false),10000);
  assert.equal(defenseMultiplier(b,home,true),5500);
  home.ability='wood';
  assert.equal(defenseMultiplier(b,home,false),6400);
  assert.equal(defenseMultiplier(b,home,true),4500);
  p.passives.bulwark=1;
  assert.equal(defenseMultiplier(b,home,false),6144);
  home.feintUntil=5000;
  assert.equal(defenseMultiplier(b,home,true),6720);
  assert.equal(defenseMultiplier(b,home,false),7680);
  p.passives.bulwark=0;
  assert.equal(defendedDamage(b,home,5),4);
  b.gameMs=3000;
  assert.equal(defenseMultiplier(b,home,false),10000);
  const old=match(0,true);old.home.recallUntil=3000;
  assert.equal(defenseMultiplier(old.b,old.home,false),10000);
});

test('card descriptions and reward deltas match the selected rule generation',()=>{
  const legacy={ruleRevision:'1.8' as const};
  assert.match(strategyDetail('recall',current).description,/回到己城.*20%.*3 秒.*与铁壁取较高值/);
  assert.doesNotMatch(strategyDetail('recall',CURRENT_RULES).description,/减伤/);
  assert.match(strategyDetail('recall',legacy).description,/原速/);
  for(const id of ['mobilize','feint'] as const){
    assert.match(strategyDetail(id,current).description,/火攻结束后继续/);
    assert.match(strategyDetail(id,CURRENT_RULES).description,/倒计时继续/);
  }
  assert.match(strategyDetail('spoils',current).description,/首层减 1 秒.*第二层减 1.5 秒.*满 3 层减 2 秒/);
  assert.match(strategyDetail('spoils',CURRENT_RULES).description,/满 3 层后/);
  assert.match(strategyDetail('spoils',legacy).summary,/不生效/);
  for(const [before,transition] of [[0,'0 → 1 秒'],[1,'1 → 1.5 秒'],[2,'1.5 → 2 秒']] as const){
    const preview=passiveRewardPreview('spoils',before,before+1);
    assert.ok(preview.milestone.includes(transition));
    assert.match(preview.bonus,/齐射伤害/);
  }
  assert.match(passiveRewardPreview('spoils',3,4).milestone,/已激活.*2 秒/);
});
