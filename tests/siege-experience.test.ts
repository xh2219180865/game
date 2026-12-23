import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {advanceBattle,applyBattleAction,createBattle} from '../src/core/battle.ts';
import {roadId} from '../src/core/maneuvers.ts';
import {freshProfile} from '../src/core/progress.ts';
import {forecastSiege} from '../src/core/siege-preview.ts';
import {GameView} from '../src/render/game.ts';
import {siegeCaption} from '../src/render/combat-feedback.ts';
import {canvasRecorder} from './canvas-recorder.ts';
import {loadPaintedFixture} from './painted-fixture.ts';

await loadPaintedFixture();
function scene(reduced=false,width=390){
  const b=createBattle('A02',{id:'siege',topology:{version:12,template:'pass',seed:100},strategyLoadout:['mobilize','rampart','surrender']});
  const source=b.camps.find(c=>c.id==='A02-P1')!,target=b.camps.find(c=>c.id==='A02-N3')!;
  b.gameMs=120000;source.garrison=16;target.owner='E1';target.garrison=6;
  const s=new GameSession({storage:{async read(){return null;},async write(){assert.fail();},async remove(){assert.fail();}},
    now:()=>0,random:()=>.32,notify(){},events(){}});
  s.profile=freshProfile(0,'test');s.profile.settings.reducedMotion=reduced;
  s.profile.activeMatch={battle:b,firstBattle:false};s.page='battle';
  const d=canvasRecorder(),v=new GameView(d.ctx,s);
  v.viewport={width,height:width<360?568:844,top:48,bottom:24,rightInset:width>=360?104:0};
  function draw(){
    d.texts.length=0;v.draw(b.gameMs);assert.equal(d.depth(),0);
    return d.texts.filter(t=>t.visible).map(t=>t.text);
  }
  const predict=()=>forecastSiege(b,[source.id],target.id,false,{directOnly:false})!;
  function attack(){
    assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId:source.id,targetId:target.id,faction:source.owner!,sequence:1}).ok);
    return advanceBattle(b,b.armies[0]!.arrivalAtMs);
  }
  return {b,source,target,d,v,draw,predict,attack};
}

for(const reduced of [false,true]){
  test('siege steps pulse once, freeze, cap and stay silent on resume, reduced='+reduced,()=>{
    const {b,draw,d}=scene(reduced);
    b.gameMs=89999;draw();
    for(const [at,label] of [[90000,'攻城提升至 +30%'],[105000,'攻城提升至 +40%'],[120000,'总攻达到顶峰 · 攻城+50%']] as const){
      b.gameMs=at;assert.ok(draw().includes(label));
      b.gameMs+=250;const shown=draw();assert.deepEqual(draw(),shown);
      const badge=d.texts.find(t=>/^\+\d+%$/.test(t.text))!;
      assert.equal(badge.size,reduced?11:13);
      assert.ok(badge.left>=108&&badge.right<=148);
      b.gameMs=at+1000;assert.ok(!draw().includes(label));
    }
    b.gameMs+=15000;assert.ok(!draw().some(t=>t.includes('顶峰')));
    assert.ok(!scene(reduced).draw().some(t=>t.includes('顶峰')));
  });
  for(const [guard,outcome,verdict] of [[6,'奇袭破城 +1 城','优势'],[8,'守军耗尽','相抵'],[10,null,'不足']] as const){
    test('drag and resolved siege agree at guard '+guard+', reduced='+reduced,()=>{
      const {b,source,target,draw,v,d,attack}=scene(reduced,reduced?320:390);
      target.garrison=guard;draw();
      const before=structuredClone(b),a=(v as any).point(source),z=(v as any).point(target);
      v.down(1,a.x,a.y);v.move(1,z.x,z.y);
      const label='预计伤害 12  ·  守军 '+(guard+4)+'  ·  '+verdict;
      assert.ok(draw().includes(label));
      const row=d.texts.find(t=>t.text===label)!;
      assert.ok(row.left>0&&row.right<v.viewport.width);
      v.cancel(1);assert.deepEqual(b,before);
      const events=attack();v.events(events);v.events(events);
      const hits=draw().filter(t=>/奇袭破城|守军耗尽|坚守成功/.test(t));
      assert.deepEqual(hits,outcome?[outcome]:[]);
      b.gameMs+=901;assert.ok(!draw().some(t=>/奇袭破城|守军耗尽|坚守成功/.test(t)));
    });
  }
}

test('only a real outnumbered hold produces the defensive receipt',()=>{
  const {source,target,b,v,draw,attack}=scene();
  source.owner='E1';target.owner='P';source.garrison=30;
  target.type='fort';target.ability='wood';target.garrison=10;b.gameMs=0;
  draw();const events=attack();v.events(events);
  assert.ok(draw().includes('坚守成功'));assert.equal(target.owner,'P');
  const hit=events.find(e=>e.siege)!;
  assert.ok(hit.siege!.defenders<hit.siege!.attackers);
  assert.equal(siegeCaption({...hit,siege:{...hit.siege!,owner:'E2'}}),null);
});

test('preview uses arrival phase, cavalry counter, armour and known reinforcements without revealing hidden ambushes',()=>{
  const {b,source,target,predict}=scene();
  b.gameMs=119999;source.type='relay';source.garrison=40;target.type='fort';target.ability='wood';
  const first=predict();assert.equal(first.hit!.damage,17);
  b.ambushes=[{roadId:roadId(source.id,target.id),faction:'E1',untilMs:200000,triggered:false}];
  assert.deepEqual(predict(),first);
  b.ambushes=[];
  const ally=b.camps.find(c=>c.id==='A02-N5')!;
  ally.owner='E1';ally.garrison=20;
  assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId:ally.id,targetId:target.id,faction:'E1',sequence:1}).ok);
  b.armies[0]!.arrivalAtMs=b.gameMs+300;
  const before=structuredClone(b),reinforced=predict();assert.deepEqual(b,before);
  assert.ok(reinforced.hit!.defenders>first.hit!.defenders);
  const arrival=b.armies[0]!.arrivalAtMs;
  assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId:source.id,targetId:target.id,faction:'P',sequence:1}).ok);
  const at=b.armies[1]!.arrivalAtMs;
  assert.ok(at>arrival);assert.deepEqual(advanceBattle(b,at).find(e=>e.siege)?.siege,reinforced.hit);
});

test('joint attack previews the final wave after the first wave weakens the city',()=>{
  const {b,source,target}=scene(),ally=b.camps.find(c=>c.id==='A02-N5')!;
  ally.owner='P';ally.garrison=10;target.garrison=20;
  const sources=[source.id,ally.id],before=structuredClone(b);
  const estimate=forecastSiege(b,sources,target.id,false,{directOnly:true})!;
  assert.deepEqual(b,before);
  for(const [i,sourceId] of sources.entries()){
    assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId,targetId:target.id,faction:'P',sequence:i+1,directOnly:true}).ok);
  }
  const hits=advanceBattle(b,Math.max(...b.armies.map(a=>a.arrivalAtMs))).filter(e=>e.siege);
  assert.equal(hits.length,2);assert.equal(estimate.waves,hits.length);
  assert.deepEqual(estimate.hit,hits[1]!.siege);
  assert.ok(estimate.hit!.defenders<hits[0]!.siege!.defenders);
});

test('preview excludes neutral cities from siege bonuses and skips friendly targets',()=>{
  const {target,predict,attack}=scene();
  target.owner='P';assert.equal(predict(),null);
  target.owner=null;const estimate=predict();
  assert.equal(estimate.hit!.damage,8);
  assert.deepEqual(estimate.hit,attack().find(e=>e.siege)?.siege);
});
