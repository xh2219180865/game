import {BASE_ACTIVE_IDS} from '../src/core/config.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {scenario as createBattle} from './combat-fixture.ts';
import { applyBattleAction,  factionOf, advanceBattle } from '../src/core/battle.ts';
import { fraction } from '../src/core/fraction.ts';
import { battleAccentCost, cardTargetPreview, dispatchPreview, isMarching, LastCampAlerts, placeArmyLabels, selectBattleAccents } from '../src/render/battle-presentation.ts';
import { VFX_LIMITS } from '../src/render/vfx-budget.ts';

test('H11 H16: one transient accent per camp favors capture, with a bounded decoration budget',()=>{
  const events=[{id:1,atMs:0,type:'card' as const,targetId:'camp'},{id:2,atMs:0,type:'upgrade' as const,targetId:'camp'},{id:3,atMs:0,type:'capture' as const,targetId:'camp'},
    ...Array.from({length:100},(_,i)=>({id:i+4,atMs:0,type:'volley' as const,targetId:`target-${i}`}))];
  const before=JSON.stringify(events),selected=selectBattleAccents(events);assert.ok(selected.has(3));assert.ok(!selected.has(1)&&!selected.has(2));
  const cost=events.filter(e=>selected.has(e.id)).reduce((n,e)=>n+battleAccentCost(e),0);assert.ok(cost<=VFX_LIMITS.field);assert.equal(JSON.stringify(events),before);
  const cards=Array.from({length:100},(_,i)=>({id:i+1,atMs:0,type:'card' as const,targetId:`card-${i}`,reason:'supply'}));
  assert.equal(selectBattleAccents(cards).size,Math.floor(VFX_LIMITS.field/3),'three decorative figures per supply stay within the field budget');
});

test('F02 H16: two departure dust particles consume the field budget and yield to a source capture',()=>{
  const events=Array.from({length:100},(_,i)=>({id:i+1,atMs:0,type:'dispatch' as const,sourceId:`source-${i}`,targetId:'shared-target',faction:'P' as const}));
  const before=structuredClone(events);assert.equal(selectBattleAccents(events).size,Math.floor(VFX_LIMITS.field/2));
  const capture={id:101,atMs:0,type:'capture' as const,targetId:'source-99',faction:'E1' as const};
  const selected=selectBattleAccents([...events,capture]);assert.ok(selected.has(capture.id));assert.ok(!selected.has(100));
  assert.ok([...selected].reduce((cost,id)=>cost+(id===101?11:2),0)<=VFX_LIMITS.field);assert.deepEqual(events,before);
});

test('F05 H16: enemy arrival sparks and dust shares the field budget and yields to capture',()=>{
  const events=Array.from({length:100},(_,i)=>({id:i+1,atMs:0,type:'arrival' as const,targetId:`camp-${i}`,reason:'enemy'}));
  assert.equal(selectBattleAccents(events).size,Math.floor(VFX_LIMITS.field/8));
  const capture={id:101,atMs:0,type:'capture' as const,targetId:'camp-99'};
  const selected=selectBattleAccents([...events,capture]);assert.ok(selected.has(101)&&!selected.has(100));assert.ok([...selected].reduce((n,id)=>n+(id===101?11:8),0)<=VFX_LIMITS.field);
});

test('U11 H15: last-camp alerts track new threats, rate-limit and do not replay restored warnings',()=>{
  const b=createBattle('duel',{strategyLoadout:BASE_ACTIVE_IDS,id:'threat',ruleRevision:'1.8'}),alerts=new LastCampAlerts();assert.equal(alerts.update(b).campId,null);
  Object.assign(b.camps.find(c=>c.id==='duel-N1')!,{owner:'E',garrison:10});  applyBattleAction(b,{kind:'dispatch',faction:'E',sequence:1,sourceId:'duel-N1',targetId:'duel-P1'});
  const army=b.armies[0]!;assert.equal(alerts.update(b).fresh,true);assert.equal(alerts.update(b).fresh,false);
  assert.equal(alerts.update(b).emphasized,true);b.gameMs=1200;assert.equal(alerts.update(b).emphasized,false);
  b.armies=[];alerts.update(b);b.armies=[army];assert.equal(alerts.update(b).fresh,false);
  b.gameMs=3000;b.armies=[];alerts.update(b);b.armies=[army];assert.equal(alerts.update(b).fresh,true);
  const restored=new LastCampAlerts();assert.deepEqual(restored.update(b),{campId:'duel-P1',fresh:false,emphasized:false});
  b.camps.find(c=>c.id==='duel-N1')!.owner='P';assert.equal(alerts.update(b).campId,null);
});

test('N68: previews report conversion and independent volley rounding without mutating state',()=>{
  const b=createBattle('front',{strategyLoadout:BASE_ACTIVE_IDS,id:'preview',ruleRevision:'1.8'}),s=b.camps.find(c=>c.id==='front-P2')!,t=b.camps.find(c=>c.id==='front-N2')!;t.type='fort';
  s.garrison=21;const before=JSON.stringify(b),p=dispatchPreview(b,s,t,false);
  assert.equal(p.sent,10);assert.equal(p.retained,11);assert.equal(p.volleyDamage,3);assert.equal(p.valid,true);assert.match(p.conversion,/弓兵 → 铁卫兵（占领后）/);assert.equal(JSON.stringify(b),before);
  t.owner='P';assert.match(dispatchPreview(b,s,t,false).conversion,/到达后/);
});
test('K04 K05: preview and accepted march agree at the integer-ms minimum',()=>{
  const b=createBattle('A01',{strategyLoadout:BASE_ACTIVE_IDS,id:'march',ruleRevision:'1.8'}),s=b.camps[0]!,t=b.camps[7]!;
  t.x=s.x+50;t.y=s.y;const short=dispatchPreview(b,s,t,true);assert.equal(short.normalMs,1000);assert.equal(short.travelMs,1000);assert.equal(short.valid,false);
  const before=JSON.stringify(b);assert.equal(applyBattleAction(b,{kind:'dispatch',sourceId:s.id,targetId:t.id,march:true,faction:'P',sequence:1}).ok,false);assert.equal(JSON.stringify(b),before);
  t.x=s.x+236;const long=dispatchPreview(b,s,t,true);assert.equal(long.valid,true);assert.ok(long.travelMs<long.normalMs);
  assert.equal(applyBattleAction(b,{kind:'dispatch',sourceId:s.id,targetId:t.id,march:true,faction:'P',sequence:2}).ok,true);assert.equal(b.armies[0]!.arrivalAtMs,long.travelMs);assert.equal(isMarching(b,b.armies[0]!),true);
});
test('Q18 Q19: march eligibility uses exact integer travel times including one millisecond differences',()=>{
  for(const [route,normal,fast]of [[14,1000,1000],[20,1000,1000],[25,1250,1000],[40,2000,1250],[20.001,1001,1000]]){
    const b=createBattle('A01',{strategyLoadout:BASE_ACTIVE_IDS,id:'exact-march',ruleRevision:'1.8'}),s=b.camps[0]!,t=b.camps[7]!,f=factionOf(b,'P')!;s.garrison=20;t.x=s.x+route!+36;t.y=s.y;
    const before=JSON.stringify(b),preview=dispatchPreview(b,s,t,true);assert.equal(preview.normalMs,normal);assert.equal(preview.travelMs,fast);assert.equal(preview.valid,normal!>fast!);assert.equal(JSON.stringify(b),before);
    if(route===20.001)assert.equal((normal!/1000).toFixed(2),(fast!/1000).toFixed(2),'the same displayed seconds still represent different integer travel times');
    const result=applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:s.id,targetId:t.id,march:true});assert.equal(result.ok,normal!>fast!);
    if(normal===fast){assert.equal(JSON.stringify(b),before);assert.deepEqual(result.events,[]);}else{assert.equal(f.orders!.readyAt.march,24000);assert.equal(s.garrison,10);assert.equal(b.armies.length,1);assert.equal(b.armies[0]!.arrivalAtMs,fast);}
  }
});
test('F01: tower risk uses the actual route segment and excludes neutral or friendly towers',()=>{
  const b=createBattle('front',{strategyLoadout:BASE_ACTIVE_IDS,id:'tower'}),s=b.camps[0]!,t=b.camps[1]!,tower=b.camps.find(c=>c.type==='fort')!;
  s.x=0;s.y=0;t.x=300;t.y=0;tower.x=150;tower.y=120;tower.owner='E';
  assert.ok(dispatchPreview(b,s,t,false).towerIds.includes(tower.id));tower.y=120.001;assert.ok(!dispatchPreview(b,s,t,false).towerIds.includes(tower.id));
  tower.y=0;for(const owner of ['P',null] as const){tower.owner=owner;assert.ok(!dispatchPreview(b,s,t,false).towerIds.includes(tower.id));}
});
test('K07 K11 K13 K15: previews show actual capacity, duration and remaining budget',()=>{
  const b=createBattle('A01',{strategyLoadout:BASE_ACTIVE_IDS,id:'cards'}),c=b.camps.find(c=>c.owner==='P')!,enemy=b.camps.find(c=>c.owner==='E1')!;
  c.garrison=41;assert.match(cardTargetPreview(b,'supply',c).message,/\+9 兵/);
  c.mobilizeUntil=5000;c.bonusBudget=fraction(2);assert.match(cardTargetPreview(b,'mobilize',c).message,/增援 10秒 · \+17兵/);
  enemy.feintUntil=2000;assert.match(cardTargetPreview(b,'feint',enemy).message,/停产 9秒 · 烧兵/);
  assert.match(cardTargetPreview(b,'supply',c).message,/\+15 兵（56\/60）/);
  c.feintUntil=1000;assert.equal(cardTargetPreview(b,'mobilize',c).valid,false);assert.equal(cardTargetPreview(b,'feint',c).valid,false);
  c.garrison=59;assert.match(cardTargetPreview(b,'supply',c).message,/\+1 兵（60\/60）/);
  c.garrison=60;assert.equal(cardTargetPreview(b,'supply',c).valid,false);
  c.garrison=50;b.gameMs=c.mobilizeUntil;assert.equal(cardTargetPreview(b,'supply',c).valid,false);
});
test('P04 U05: crowd labels stay inside the board and never cover camps or each other',()=>{
  const bounds={x:8,y:80,w:304,h:320},camp={x:130,y:160,w:60,h:60};
  const items=Array.from({length:256},(_,i)=>({id:String(i),point:{x:160+(i%5)*2,y:150+Math.floor(i/5)},width:60}));
  const overlaps=(a:typeof camp,z:typeof camp)=>a.x<z.x+z.w&&a.x+a.w>z.x&&a.y<z.y+z.h&&a.y+a.h>z.y;
  for(const searchBoard of [false,true]){
  const result=placeArmyLabels(items,bounds,[camp],searchBoard);assert.ok(result.size>0);assert.ok(result.size<256);
  const values=[...result.values()];for(const [i,r]of values.entries()){assert.ok(r.x>=8&&r.x+r.w<=312&&r.y>=80&&r.y+r.h<=400);assert.equal(overlaps(r,camp),false);for(const z of values.slice(i+1))assert.equal(overlaps(r,z),false);}
  }
});
test('F09: several towers killing a one-soldier army emit one actual loss',()=>{
  const b=createBattle('front',{strategyLoadout:BASE_ACTIVE_IDS,id:'clipped',ruleRevision:'1.8'});for(const c of b.camps){c.feintUntil=10000;c.nextShotAtMs=null;}
  const s=b.camps.find(c=>c.owner==='P')!,t=b.camps.find(c=>c.id==='front-N1')!;s.garrison=2;
  applyBattleAction(b,{kind:'dispatch',sourceId:s.id,targetId:t.id,faction:'P',sequence:1});const army=b.armies[0]!;
  const towers=b.camps.filter(c=>c.owner==='E');for(const c of towers){c.type='fort';c.ability='tower';c.x=s.x+30;c.y=s.y;c.nextShotAtMs=100;c.feintUntil=0;}
  const events=advanceBattle(b,100);assert.equal(events.filter(e=>e.type==='tower-shot').length,2);assert.deepEqual(events.filter(e=>e.type==='army-loss').map(e=>e.amount),[1]);assert.ok(!b.armies.includes(army));
});

test('major city alerts use aggregate nearby enemy strength, reject distant/weak/friendly armies and silence restored threats',()=>{
  const b=createBattle('A01',{strategyLoadout:BASE_ACTIVE_IDS,id:'major',ruleRevision:'1.8'}),alerts=new LastCampAlerts(),home=b.camps.find(c=>c.owner==='P')!;
  b.camps.find(c=>c.owner===null)!.owner='P';home.tier=2;home.garrison=40;
  b.camps.find(c=>c.id==='A01-N4')!.owner='E1';  assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'E1',sequence:1,sourceId:'A01-N4',targetId:home.id}).ok);
  const army=b.armies[0]!;army.remainingCount=24;army.arrivalAtMs=b.gameMs+5001;assert.equal(alerts.update(b).campId,null);
  army.arrivalAtMs=b.gameMs+5000;assert.equal(alerts.update(b).fresh,true);assert.equal(alerts.update(b).fresh,false);
  assert.equal(new LastCampAlerts().update(b).fresh,false);
  b.status='paused';const before=JSON.stringify(b);assert.equal(alerts.update(b).fresh,false);assert.equal(JSON.stringify(b),before);
  army.remainingCount=23;assert.equal(alerts.update(b).campId,null);
  army.remainingCount=24;army.faction='P';assert.equal(alerts.update(b).campId,null);
});
