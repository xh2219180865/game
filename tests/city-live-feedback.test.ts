import test from 'node:test';
import assert from 'node:assert/strict';
import {scenario as createBattle} from './combat-fixture.ts';
import {  advanceBattle, applyBattleAction } from '../src/core/battle.ts';
import { CURRENT_RULES, VOLLEY_PREPARATION_MS, VOLLEY_RANGE } from '../src/core/config.ts';
import { armyPosition, distance } from '../src/core/geometry.ts';
import { CITY_ABILITIES, CITY_ABILITY_IDS, weaponOf, weaponInterval } from '../src/core/city-abilities.ts';
import { freshProfile } from '../src/core/progress.ts';
import { GameSession } from '../src/app/session.ts';
import { GameView } from '../src/render/game.ts';
import { cityBadgeLayout, upgradeArrowRect } from '../src/render/city-identity.ts';
import { CITY_FITTINGS } from '../src/render/camp-architecture.ts';
import { CAMP_LABELS } from '../src/render/scheme-a-buildings.ts';
import { CAMP_RADIUS } from '../src/render/plaque-material.ts';
import { CityAbilityFeedback } from '../src/render/city-abilities.ts';
import { BattleParticles } from '../src/render/battle-atmosphere.ts';
import { CITY_FLIGHT_MS } from '../src/render/vfx-budget.ts';
import { combatCaption } from '../src/render/combat-feedback.ts';
import { dispatchPreview, selectBattleAccents } from '../src/render/battle-presentation.ts';
import { canvasRecorder } from './canvas-recorder.ts';

function field(){
  const b=createBattle('A01',{id:'live',...CURRENT_RULES,topology:{version:1,template:'radial',seed:101}});
  const source=b.camps[0]!,target=b.camps.find(c=>c.id==='A01-N4')!;
  source.garrison=40;target.owner='E1';target.garrison=40;target.ability='wood';
  const send=(sequence=1)=>{
    const result=applyBattleAction(b,{kind:'dispatch',sourceId:source.id,targetId:target.id,faction:'P',sequence});
    assert.ok(result.ok);
    return b.armies.at(-1)!;
  };
  return {b,source,target,send};
}

test('current troops use the dispatched type and volley once at range with actual survivors',()=>{
  const infantry=field(),cavalry=field(),bow=field();
  cavalry.source.type='relay';bow.source.type='archery';
  assert.equal(cavalry.send().speed,infantry.send().speed*1.35);
  assert.equal(dispatchPreview(bow.b,bow.source,bow.target,false).volleyDamage,6);
  const a=bow.send(),at=a.volleyCheckAtMs!;
  assert.ok(at>=VOLLEY_PREPARATION_MS&&distance(armyPosition(a,at),bow.target)<=VOLLEY_RANGE);
  assert.ok(!advanceBattle(bow.b,at-1).some(e=>e.type==='volley'));
  a.remainingCount=17;
  const shots=advanceBattle(bow.b,a.arrivalAtMs).filter(e=>e.type==='volley');
  assert.deepEqual(shots.map(e=>[e.atMs,e.amount,e.protection]),[[at,5,'wood']]);
});

test('fire suppression switches a staffed wood fort to innate guard protection only',()=>{
  for(const suppressed of [false,true]){
    const {b,target,send}=field();target.type='fort';
    if(suppressed)assert.ok(applyBattleAction(b,{kind:'card',cardId:'feint',faction:'P',targetId:target.id,sequence:1}).ok);
    const events=advanceBattle(b,send(2).arrivalAtMs),arrival=events.find(e=>e.type==='arrival')!;
    assert.equal(arrival.defenderLoss,suppressed?16:12);
    const feedback=new CityAbilityFeedback();feedback.consume(b,events);
    assert.equal(feedback.frame(target,b.gameMs)?.kind,suppressed?'guard':'wood');
    assert.equal(feedback.frame(target,b.gameMs+900),undefined);
  }
});

test('a fully absorbed arrow flashes armour at impact without inventing a loss or replaying on restore',()=>{
  const {b,source,target}=field();
  source.ability='tower';source.nextShotAtMs=1;
  target.type='fort';target.x=source.x+85;target.feintUntil=6000;
  const events=advanceBattle(b,1),hit=events.find(e=>e.type==='tower-shot')!;
  assert.equal(hit.protection,'guard');assert.equal(target.defenseCredit,8000);
  assert.ok(!events.some(e=>e.type==='garrison-loss'));
  const f=new CityAbilityFeedback(),at=hit.atMs+CITY_FLIGHT_MS.tower;
  f.consume(b,events);assert.equal(f.frame(target,at-1),undefined);
  assert.equal(f.frame(target,at)?.kind,'guard');
  f.reset();assert.equal(f.frame(target,at),undefined);
  f.consume(b,[{...hit,atMs:NaN},{...hit,atMs:2}],true);assert.equal(f.frame(target,2),undefined);
  f.consume(b,events,true);assert.equal(f.frame(target,1)?.kind,'guard');
});

test('empty captures and mutually cancelled attacks do not announce a block',()=>{
  for(const empty of [true,false]){
    const {b,target,send}=field(),a=send();
    a.arrivalAtMs=1;
    if(empty)target.garrison=0;
    else b.armies.push({...a,id:'rival',faction:'E2'});
    const events=advanceBattle(b,a.arrivalAtMs),arrivals=events.filter(e=>e.type==='arrival');
    assert.equal(arrivals.length,empty?1:2);
    for(const e of arrivals){
      assert.equal(e.protection,undefined);assert.equal(e.ability,undefined);
      assert.equal(combatCaption(e,b,events),null);
    }
    assert.equal(target.owner,empty?'P':'E1');
  }
});

test('all weapons skip suppressed ticks, and can fire on the exact expiry boundary',()=>{
  for(const kind of ['tower','stone','fire'] as const)for(const active of [false,true]){
    const {b,target,send}=field();send();
    target.ability=kind;target.feintUntil=3000;target.nextShotAtMs=active?3000:2999;
    const shots=advanceBattle(b,3000).filter(e=>e.type==='tower-shot');
    if(kind==='fire'){
      assert.deepEqual(shots,[]); // approaching, outside the oil radius at expiry
      assert.equal(target.nextShotAtMs,active?3000:2999);
      const hit=advanceBattle(b,b.armies[0]!.arrivalAtMs).find(e=>e.type==='tower-shot');
      assert.ok(hit&&hit.atMs>3000);assert.equal(target.nextShotAtMs,hit.atMs+weaponInterval(kind,target.tier));
      continue;
    }
    assert.deepEqual(shots.map(e=>e.ability),active?[kind]:[]);
    assert.equal(target.nextShotAtMs,(active?3000:2999)+weaponInterval(kind,target.tier));
  }
});

test('drum snapshots survive later suppression; the grain bonus resumes only after expiry',()=>{
  for(const suppressed of [true,false]){
    const {b,source,target,send}=field();
    source.ability='drum';target.ability='grain';
    if(suppressed)source.feintUntil=6000;
    const army=send();source.feintUntil=6000;target.feintUntil=2000;
    assert.equal(army.inspired,!suppressed);
    assert.ok(!advanceBattle(b,2000).some(e=>e.targetId===target.id&&e.type==='production'));
    const events=advanceBattle(b,army.arrivalAtMs);
    assert.ok(events.some(e=>e.targetId===target.id&&e.ability==='grain'));
    assert.equal(events.find(e=>e.type==='arrival')?.defenderLoss,suppressed?20:25);
  }
});

test('bypassing the rampart and recruitment above natural capacity never signal a city ability',()=>{
  const {b,source,target}=field();target.rampartUntil=6000;source.garrison=50;
  const hit=applyBattleAction(b,{kind:'card',cardId:'barrage',faction:'P',targetId:target.id,sequence:1});
  assert.ok(hit.ok);
  const loss=hit.events.find(e=>e.type==='garrison-loss')!;
  assert.equal(combatCaption(loss,b,hit.events),null);
  assert.ok(applyBattleAction(b,{kind:'card',cardId:'mobilize',faction:'P',targetId:source.id,sequence:2}).ok);
  const gains=advanceBattle(b,1000).filter(e=>e.targetId===source.id&&e.type==='production');
  assert.ok(gains.length>0&&gains.every(e=>!e.ability));
});

test('each city switches sides before a simultaneous shot and starts a fresh interval',()=>{
  for(const ability of CITY_ABILITY_IDS){
    const {b,target,send}=field(),at=send().arrivalAtMs;
    target.ability=ability;target.garrison=1;target.defenseCredit=5000;target.feintUntil=at+1000;
    const kind=weaponOf(b,target);
    target.nextShotAtMs=kind?at:null;
    const events=advanceBattle(b,at);
    assert.equal(target.owner,'P');assert.equal(target.ability,ability);
    assert.equal(target.feintUntil,0);assert.equal(target.defenseCredit,0);
    assert.equal(target.nextShotAtMs,kind==='fire'?at:kind?at+weaponInterval(kind,target.tier):null);
    assert.ok(!events.some(e=>e.type==='tower-shot'));
  }
});

test('oil settles three losses but draws just one impact, with no particles in reduced motion',()=>{
  const {b,target,send}=field(),a=send();
  target.ability='fire';target.nextShotAtMs=a.arrivalAtMs-100;
  for(let i=0;i<3;i++)b.armies.push({...a,id:'column-'+i});
  const events=advanceBattle(b,target.nextShotAtMs),hits=events.filter(e=>e.type==='tower-shot');
  assert.equal(hits.length,3);assert.equal(events.filter(e=>e.type==='army-loss').length,3);
  assert.deepEqual([...selectBattleAccents(events)],[hits[0]!.id]);
  const one=new BattleParticles(),many=new BattleParticles(),quiet=new BattleParticles();
  one.consume(b,[hits[0]!],false);many.consume(b,events,false);quiet.consume(b,events,true);
  assert.ok(one.active(b.gameMs)>0);assert.equal(many.active(b.gameMs),one.active(b.gameMs));
  assert.equal(quiet.active(b.gameMs),0);assert.equal(selectBattleAccents(events,0).size,0);
});

test('the adjacent upgrade never covers another camp’s count on the compact random layout',()=>{
  const b=createBattle('A03',{id:'adjacent',...CURRENT_RULES,topology:{template:'poisson',seed:16,version:1}});
  const {ctx}=canvasRecorder(),k=.51;
  const badges=b.camps.map(c=>cityBadgeLayout(ctx,c,{x:140+(c.x-180)*k,y:c.y*k},k,280));
  for(const badge of badges){
    for(const other of badges){
      if(badge===other)continue;
      const arrow=upgradeArrowRect(other);
      const dx=Math.max(arrow.x-badge.x,0,badge.x-arrow.x-arrow.w);
      const dy=Math.max(arrow.y-badge.y,0,badge.y-arrow.y-arrow.h);
      assert.ok(Math.hypot(dx,dy)>=CAMP_RADIUS*badge.scale);
    }
  }
});

for(const [width,height] of [[390,844],[280,508]] as const)test(`live cities at ${width}×${height} keep counts and a single troop badge per site and show gains over the granary`,()=>{
  const {b,source,target}=field();target.ability='stone';source.garrison=37;
  const center=b.camps.find(c=>c.type==='fort')!;center.garrison=140;
  const {ctx,texts,depth}=canvasRecorder();
  const s=new GameSession({storage:{async read(){return null},async write(){},async remove(){}},now:()=>0,random:()=>.23,events:()=>{},notify:()=>{}});
  s.profile=freshProfile(0,'live');s.profile.settings.reducedMotion=true;
  s.profile.activeMatch={battle:b,firstBattle:false};s.page='battle';
  const view=new GameView(ctx,s);view.viewport={width,height,top:44,bottom:28};
  view.draw(0);
  const renderer=view as unknown as {point(c:typeof source):{x:number};campVisual(c:typeof source):{scale:number;fit:number;feet:number};campBadge(c:typeof source):ReturnType<typeof cityBadgeLayout>};
  const sideLabels=new Set([...Object.values(CAMP_LABELS).map(name=>name[0]),...CITY_ABILITY_IDS.map(id=>CITY_ABILITIES[id].label)]);
  sideLabels.add('卫');
  const marks=texts.filter(t=>sideLabels.has(t.text));
  assert.equal(marks.length,b.camps.length);
  for(const camp of b.camps){
    const badge=renderer.campBadge(camp),arrow=upgradeArrowRect(badge);
    const mark=camp.type==='fort'?'卫':CAMP_LABELS[camp.type];
    assert.ok(marks.some(t=>t.text===mark&&t.visible&&Math.abs(t.y-badge.y)<1&&Math.abs(t.x-badge.x)>15&&Math.abs(t.x-badge.x)<35));
    assert.ok(texts.some(t=>t.text===String(camp.garrison)&&t.visible&&Math.abs(t.x-badge.x)<1&&Math.abs(t.y-badge.y)<1));
    assert.ok(arrow.x>=0&&arrow.x+arrow.w<=width&&arrow.y+arrow.h<badge.y-9*badge.scale);
    assert.ok(view.regions.some(r=>r.id==='ability-'+camp.id));
  }
  view.events(advanceBattle(b,1000));
  const plus=()=>{texts.length=0;view.draw(30000);assert.equal(depth(),0);return texts.filter(t=>t.text==='+');};
  const shown=plus();assert.ok(shown.length>0);assert.deepEqual(plus(),shown);
  const prop=CITY_FITTINGS[source.tier].grain,{scale,fit,feet}=renderer.campVisual(source);
  const gx=renderer.point(source).x+prop.x*scale*fit,gy=feet+(prop.y-22)*scale*fit;
  assert.ok(shown.some(t=>Math.abs(t.x-gx)<1&&t.y<gy));
  s.restorationVersion++;assert.deepEqual(plus(),[]);
});
