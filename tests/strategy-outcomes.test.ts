import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceBattle,applyBattleAction,createBattle,factionOf} from '../src/core/battle.ts';
import {advanceSimulation} from '../src/core/ai.ts';
import {emptyStrategyStats,validReview} from '../src/core/battle-review.ts';
import {CURRENT_RULES,FEINT,RECALL} from '../src/core/config.ts';
import {roadId} from '../src/core/maneuvers.ts';
import {syncUnlocks} from '../src/core/progress.ts';
import {GameSession} from '../src/app/session.ts';
import {validateBattle,validateProfile} from '../src/app/validation.ts';
import {ambushHint,recallHint,strategyOutcomes} from '../src/render/strategy-outcomes.ts';
import {combatCaption} from '../src/render/combat-feedback.ts';
import {StrategyFeedback} from '../src/render/strategy-feedback.ts';
import {GameView} from '../src/render/game.ts';
import {canvasRecorder} from './canvas-recorder.ts';
import type {Battle,ActiveCardId,FactionId} from '../src/core/types.ts';

const home='A01-P1',front='A01-N4',other='A01-E1';
function setup(legacy=false,slot:ActiveCardId='recall'){
  const b=createBattle('A01',{id:'stats',...CURRENT_RULES,...(legacy?{}:{strategyVersion:1}),
    topology:{version:4,template:'radial',seed:101},strategyLoadout:['march','supply','mobilize','feint','rampart',slot]});
  for(const f of b.factions)f.nextAiAtMs=300000;
  return b;
}
function cast(b:Battle,cardId:Exclude<ActiveCardId,'march'>,targetId:string,faction:FactionId='P'){
  const r=applyBattleAction(b,{kind:'card',cardId,faction,targetId,sequence:factionOf(b,faction)!.lastActionSequence+1});
  assert.ok(r.ok,JSON.stringify(r));
}
function send(b:Battle,sourceId:string,targetId:string,march=false){
  const faction=b.camps.find(c=>c.id===sourceId)!.owner!;
  assert.ok(applyBattleAction(b,{kind:'dispatch',faction,sourceId,targetId,march,sequence:factionOf(b,faction)!.lastActionSequence+1}).ok);
  return b.armies.at(-1)!;
}
const city=(b:Battle,id:string)=>b.camps.find(c=>c.id===id)!;

test('fire freezes only new recruitment, including chained casts, split ticks and saved games',()=>{
  for(const legacy of [false,true]){
    const b=setup(legacy),c=city(b,home);
    cast(b,'mobilize',home);advanceBattle(b,500);cast(b,'feint',home,'E1');
    advanceBattle(b,1100);cast(b,'feint',home,'E2');
    assert.equal(c.mobilizeUntil,legacy?6000:18000);
    const clone=JSON.parse(JSON.stringify(b));validateBattle(clone);
    advanceBattle(b,18000);
    for(let t=1200;t<=18000;t+=100)advanceBattle(clone,t);
    assert.deepEqual(clone,b);
    assert.equal(c.garrison,legacy?16:33);
    assert.equal(b.strategyStats?.recruits,legacy?undefined:18);
    assert.equal(b.strategyStats?.burned,legacy?undefined:0);
    validateBattle(b);
  }
});

test('fire only counts the player segment and excludes burns after a capture',()=>{
  const b=setup();
  cast(b,'feint',other,'E2');advanceBattle(b,1111);cast(b,'feint',other);validateBattle(b);
  const bad=structuredClone(b);city(bad,other).playerFire=[100];assert.throws(()=>validateBattle(bad),/火攻/);
  advanceBattle(b,6000);assert.equal(b.strategyStats!.burned,0);
  advanceBattle(b,7350);assert.equal(b.strategyStats!.fireMs,1350);assert.equal(b.strategyStats!.burned,1);
  advanceBattle(b,12000);assert.equal(b.strategyStats!.fireMs,FEINT.durationMs);assert.equal(b.strategyStats!.burned,6);
  assert.equal(city(b,other).playerFire,undefined);
  const early=setup(),target=city(early,front);target.owner='E1';target.garrison=1;
  cast(early,'feint',front);const a=send(early,home,front,true);
  advanceBattle(early,7000);assert.equal(target.owner,'P');assert.equal(early.strategyStats!.burned,1);
  assert.equal(early.strategyStats!.fireMs,a.arrivalAtMs);assert.equal(target.playerFire,undefined);
  assert.equal(early.strategyStats!.charge,0);
});

test('return activates protection on landing only, excludes overflow and rejects a forged deadline',()=>{
  const b=setup(),c=city(b,home),a=send(b,home,front,true);
  advanceBattle(b,600);c.garrison=47;
  const before=structuredClone(b);
  assert.match(recallHint(b,a.id),/溢出 7 兵/);assert.deepEqual(b,before);
  cast(b,'recall',a.id);advanceBattle(b,a.arrivalAtMs-1);assert.equal(c.recallUntil,undefined);
  const room=50-c.garrison;advanceBattle(b,a.arrivalAtMs);
  assert.equal(c.recallUntil,b.gameMs+RECALL.guardMs);assert.equal(b.strategyStats!.returned,room);
  assert.equal(b.strategyStats!.marchMs,0);validateBattle(b);
  const broken=structuredClone(b);city(broken,home).recallUntil!++;assert.throws(()=>validateBattle(broken),/收兵/);
  advanceBattle(b,c.recallUntil!);assert.equal(c.recallUntil,undefined);validateBattle(b);
  const old=setup(true),army=send(old,home,front);advanceBattle(old,600);
  cast(old,'recall',army.id);advanceBattle(old,army.arrivalAtMs);assert.equal(city(old,home).recallUntil,undefined);
});

test('wall and recalled guard block real losses only, never double-count protection',()=>{
  for(const wall of [false,true]){
    const b=setup(),c=city(b,home),enemy=city(b,front);
    enemy.owner='E1';enemy.garrison=20;enemy.ability='grain';
    const raid=send(b,front,home,true),retreat=send(b,home,front);
    advanceBattle(b,300);cast(b,'recall',retreat.id);
    if(wall)cast(b,'rampart',home);
    advanceBattle(b,raid.arrivalAtMs);
    assert.equal(c.owner,'P');assert.equal(b.strategyStats!.returned,10);
    assert.equal(b.strategyStats!.guarded,wall?0:3);
    // 11 incoming, 6 lost to wall or 8 to return guard. Attribute all five saves to the wall.
    assert.equal(b.strategyStats!.blocked,wall?5:0);
    assert.equal(b.highlights?.blocked??0,wall?5:0);
  }
});

test('ambush counts actual hit and delay on arrival and warns when the first column has passed',()=>{
  const b=setup(false,'ambush'),a=send(b,other,front),road=roadId(other,front),original=a.arrivalAtMs;
  advanceBattle(b,original-50);assert.match(ambushHint(b,road)!,/已通过/);
  cast(b,'ambush',road);advanceBattle(b,original);assert.equal(b.strategyStats!.ambush,0);
  const next=send(b,other,front),plain=next.arrivalAtMs;
  advanceBattle(b,plain-1);assert.match(ambushHint(b,road)!,/首击已用/);assert.equal(b.strategyStats!.delayMs,0);
  advanceBattle(b,plain);assert.equal(b.strategyStats!.ambush,2);
  assert.equal(b.strategyStats!.delayMs,plain-original*2);
});

test('supply, barrage and charge count clipped outcomes and ignore invalid targets',()=>{
  const b=setup(false,'barrage'),c=city(b,home),t=city(b,front);
  const bad=applyBattleAction(b,{kind:'card',cardId:'supply',faction:'P',targetId:other,sequence:1});
  assert.equal(bad.ok,false);assert.deepEqual(b.strategyStats,emptyStrategyStats());
  c.garrison=49;cast(b,'supply',home);assert.equal(b.strategyStats!.supplied,1);
  t.owner='E1';t.garrison=32;t.ability='grain';
  cast(b,'barrage',front);assert.equal(b.strategyStats!.barrage,7);
  const a=send(b,home,front,true);advanceBattle(b,a.arrivalAtMs);
  assert.equal(b.strategyStats!.marchMs,1566);assert.equal(b.strategyStats!.charge,3);
  const invalid=structuredClone(b);invalid.strategyStats!.supplied=-1;assert.throws(()=>validateBattle(invalid),/贡献/);
  assert.throws(()=>createBattle('A01',{id:'bad',strategyVersion:1}),/strategy/);
});

test('a real session settles a saved contribution exactly once; old reviews remain readable',async()=>{
  const data=new Map<string,string>();
  const make=()=>new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,v){data.set(k,v);},async remove(k){data.delete(k);}},
    now:()=>1796263200000,random:()=>.2,notify(){},events(){}});
  const s=make();await s.load();
  const p=s.profile!;p.firstDragCompleted=true;p.tutorialFirstWins=['L01'];p.tutorialLessons=['L01'];syncUnlocks(p);
  assert.ok(await s.startFormal());assert.equal(s.match!.battle.strategyVersion,1);
  assert.ok(await s.action({kind:'card',cardId:'supply',targetId:home}));
  assert.ok(await s.action({kind:'card',cardId:'feint',targetId:other}));
  s.tick(250);await s.pause();
  const resumed=make();await resumed.load();await resumed.resume();
  assert.equal(resumed.match!.battle.strategyStats!.fireMs,250);
  const b=resumed.match!.battle;advanceSimulation(b,b.deadlineMs!);await resumed.forfeit();
  const result=make();await result.load();const review=result.profile!.latestResult!.review!;
  assert.equal(review.strategyStats!.supplied,10);assert.equal(review.strategyStats!.burned,6);
  assert.equal(strategyOutcomes(review).length,2);validateProfile(result.profile!);
  const old={...review};delete old.strategyStats;assert.ok(validReview(old));assert.deepEqual(strategyOutcomes(old),[]);
  assert.equal(validReview({...review,strategyStats:{burned:0}}),false);
  for(const width of [280,390]){
    const d=canvasRecorder(),v=new GameView(d.ctx,result);result.page='result';
    v.viewport={width,height:width===390?844:568,top:16,bottom:12};
    v.draw(0);v.regions.find(r=>r.id==='result-details')!.run();v.draw(10);
    d.texts.length=0;v.wheel(10000);v.draw(20);
    for(const {name,detail} of strategyOutcomes(review)){
      const label=d.texts.find(t=>t.text===name);
      assert.ok(label);
      const value=d.texts.find(t=>t.y===label.y&&t.x>label.x&&detail.startsWith(t.text));
      assert.ok(value&&value.left>label.right&&value.right<=width);
    }
    assert.equal(d.depth(),0);
  }
});

test('capture captions distinguish a partial refund from an equal refund on each cooling card',()=>{
  const b=setup(),e={id:1,atMs:0,type:'capture' as const,cooldownRefundMs:4000};
  assert.equal(combatCaption({...e,orderRefunds:{march:4000,supply:4000}},b,[]),'破城 · 2 张各减 4 秒');
  assert.equal(combatCaption({...e,orderRefunds:{march:4000,supply:900}},b,[]),'破城 · 2 张最多减 4 秒');
  assert.equal(combatCaption({...e,orderRefunds:{march:4000}},b,[]),'破城 · 1 张减 4 秒');
});

test('the last production event after fire still carries the recruitment effect',()=>{
  const b=createBattle('A01',{...CURRENT_RULES,id:'fx',strategyVersion:1}),fx=new StrategyFeedback();
  // This initial production fraction puts the last soldier exactly at the extended deadline.
  advanceBattle(b,838);
  for(const [cardId,faction] of [['mobilize','P'],['feint','E1']] as const){
    const r=applyBattleAction(b,{kind:'card',cardId,faction,targetId:home,sequence:1});
    assert.ok(r.ok);for(const e of r.events)fx.consume(b,e,true);
  }
  const until=city(b,home).mobilizeUntil;
  advanceBattle(b,until-1);
  const last=advanceBattle(b,until).find(e=>e.type==='production'&&e.targetId===home);
  assert.ok(last&&fx.boosted(b,last));
  assert.ok(!fx.boosted(b,{...last,atMs:until+1}));
});
