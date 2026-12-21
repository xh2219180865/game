import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceBattle, applyBattleAction, createBattle, factionOf } from '../src/core/battle.ts';
import { movementSpeed } from '../src/core/config.ts';
import { preset } from '../src/core/conquest.ts';
import { weaponInterval, weaponOf } from '../src/core/city-abilities.ts';
import { travelTime } from '../src/core/geometry.ts';
import { roadId } from '../src/core/maneuvers.ts';
import { validateBattle } from '../src/app/validation.ts';
import { dispatchPreview, incomingSummary } from '../src/render/battle-presentation.ts';
import type { Battle } from '../src/core/types.ts';

const camp=(b:Battle,id:string)=>b.camps.find(c=>c.id===b.mapId+'-'+id)!;
function own(b:Battle,id:string){
  const c=camp(b,id);c.owner='P';
  const weapon=weaponOf(b,c);c.nextShotAtMs=weapon?weaponInterval(weapon,c.tier):null;
  return c;
}
function fixture(){
  const b=createBattle('A01',{id:'through',topology:preset('radial'),strategyLoadout:['march','recall']});
  for(const f of b.factions)f.nextAiAtMs=300000;
  camp(b,'P1').garrison=48;
  own(b,'N2');own(b,'N5');
  return b;
}
function send(b:Battle,to:string,march=false,from='P1'){
  const source=camp(b,from),target=camp(b,to);
  const before=structuredClone(b),preview=dispatchPreview(b,source,target,march);
  assert.deepEqual(b,before);
  const r=applyBattleAction(b,{kind:'dispatch',sourceId:source.id,targetId:target.id,faction:'P',sequence:1,march});
  assert.ok(r.ok,r.reason);assert.ok(preview.valid);
  assert.equal(r.events.filter(e=>e.type==='dispatch').length,1);
  assert.deepEqual(b.armies[0]!.route?.ids,preview.stops.map(c=>c.id));
  return preview;
}

for(const end of ['friendly','neutral','enemy'])test('two friendly waypoints, one column and one arrival at '+end,()=>{
  const b=fixture(),target=camp(b,'N1');
  if(end==='friendly')own(b,'N1');
  if(end==='enemy'){target.owner='E1';target.garrison=1;target.feintUntil=60000;}
  const control=structuredClone(b),preview=send(b,'N1');
  assert.equal(preview.stops.length,4);
  const first=b.armies[0]!,id=first.id;
  assert.equal(camp(b,'P1').garrison,24);
  assert.equal(incomingSummary(b,camp(b,'N2')),null);
  first.remainingCount-=3;
  const whole=structuredClone(b);
  const events=[];
  for(const via of ['N2','N5']){
    const time=b.armies[0]!.arrivalAtMs;
    events.push(...advanceBattle(b,time));advanceBattle(control,time);
    const a=b.armies[0]!;
    assert.equal(a.sourceId,camp(b,via).id);assert.equal(a.id,id);
    assert.equal(a.troopType,first.troopType);assert.equal(a.remainingCount,21);
    assert.equal(camp(b,via).garrison,camp(control,via).garrison);
    assert.equal(a.initialCount,24);validateBattle(b);
  }
  assert.equal(b.armies[0]!.arrivalAtMs,preview.travelMs);
  events.push(...advanceBattle(b,preview.travelMs));
  assert.deepEqual(advanceBattle(whole,preview.travelMs),events);assert.deepEqual(whole,b);
  assert.deepEqual(events.filter(e=>e.type==='arrival').map(e=>e.targetId),[target.id]);
  assert.equal(target.owner,'P');assert.equal(b.armies.length,0);
  assert.equal(b.nextEntityId,2);assert.equal(factionOf(b,'P')!.lastActionSequence,1);
});

test('shortest total time wins and hidden ambushes do not reveal a different path',()=>{
  const b=fixture();own(b,'N4');
  const source=camp(b,'P1'),end=camp(b,'N5'),actor=factionOf(b,'P')!;
  const time=(id:string)=>{
    const via=camp(b,id);
    return travelTime(source,via,movementSpeed(b,source,actor,false,via.id))+
      travelTime(via,end,movementSpeed(b,source,actor,false,end.id,via.id));
  };
  const preview=dispatchPreview(b,source,end,false);
  assert.equal(preview.travelMs,Math.min(time('N2'),time('N4')));
  const fastest=preview.stops[1]!;
  b.ambushes=[{roadId:roadId(source.id,fastest.id),untilMs:30000,faction:'E1'}];
  assert.deepEqual(dispatchPreview(b,source,end,false),preview);
  b.ambushes[0]!.triggered=true;
  const alternate=send(b,'N5');
  assert.notEqual(alternate.stops[1],fastest);
});

for(const owner of [null,'E1'] as const)test('cannot cross a blocked waypoint, owner='+owner,()=>{
  const b=fixture();camp(b,'N5').owner=owner;
  const before=structuredClone(b);
  assert.equal(dispatchPreview(b,camp(b,'P1'),camp(b,'N1'),true).valid,false);
  assert.equal(applyBattleAction(b,{kind:'dispatch',sequence:1,faction:'P',sourceId:'A01-P1',targetId:'A01-N1',march:true}).ok,false);
  assert.deepEqual(b,before);
});

for(const simultaneous of [false,true])test('lost waypoint ends the order even when retaken, same tick='+simultaneous,()=>{
  const b=fixture();send(b,'N1');
  const via=camp(b,'N2'),enemy=camp(b,'E2'),at=b.armies[0]!.arrivalAtMs;
  via.garrison=0;via.feintUntil=at+1000;enemy.garrison=12;
  assert.ok(applyBattleAction(b,{kind:'dispatch',sequence:1,faction:'E2',sourceId:enemy.id,targetId:via.id}).ok);
  b.armies[1]!.arrivalAtMs=simultaneous?at:at-1;
  const events=advanceBattle(b,at);
  // A captured fire tower can slow the approaching column on the last millisecond.
  if(b.armies.length)events.push(...advanceBattle(b,b.armies[0]!.arrivalAtMs));
  assert.deepEqual(events.filter(e=>e.type==='capture').map(e=>e.faction),['E2','P']);
  assert.equal(b.armies.length,0);assert.equal(via.owner,'P');assert.equal(camp(b,'N1').owner,null);
});

test('march locks the original archer, fires on the enemy leg and spends only one order',()=>{
  const b=fixture();own(b,'N1');camp(b,'N2').garrison=40;
  const preview=send(b,'E3',true,'N2');
  const events=advanceBattle(b,preview.travelMs);
  assert.deepEqual(events.filter(e=>e.type==='volley').map(e=>e.targetId),['A01-E3']);
  assert.equal(b.maneuverUses?.march,1);
  assert.equal(b.strategyStats!.marchMs,preview.normalMs-preview.travelMs);
});

test('recall reverses the current road, terminates the trip and survives save validation',()=>{
  const b=fixture();send(b,'N1',true);
  advanceBattle(b,b.armies[0]!.arrivalAtMs+500);
  const a=b.armies[0]!;
  assert.ok(applyBattleAction(b,{kind:'card',faction:'P',cardId:'recall',targetId:a.id,sequence:2}).ok);
  const restored=JSON.parse(JSON.stringify(b));validateBattle(restored);
  assert.equal(a.targetId,'A01-N2');
  advanceBattle(restored,a.arrivalAtMs);assert.equal(restored.armies.length,0);
  assert.ok(camp(restored,'N2').recallUntil!>a.arrivalAtMs);
});

test('invalid saved routes cannot jump roads, repeat a city or change the current leg',()=>{
  const b=fixture();send(b,'N1');validateBattle(b);
  for(const patch of [{ids:['A01-P1','A01-N2','A01-E1']},{ids:['A01-P1','A01-N2','A01-P1']},{index:1},{startedAtMs:2}]){
    const copy=structuredClone(b);Object.assign(copy.armies[0]!.route!,patch);
    assert.throws(()=>validateBattle(copy),/跨城路线/);
  }
});

test('later roads keep the departure phase and troop type but use their own terrain and visible slowdown',()=>{
  const b=createBattle('A02',{id:'terrain',topology:{version:6,template:'pass',seed:202},strategyLoadout:['march']});
  for(const f of b.factions)f.nextAiAtMs=300000;
  const via=own(b,'N2'),target=camp(b,'N5');
  advanceBattle(b,119000);
  b.ambushes=[{roadId:roadId(via.id,target.id),untilMs:b.gameMs+18000,faction:'E1',triggered:true}];
  const start=b.gameMs,preview=send(b,'N5',true);
  assert.equal(preview.ambushed,true);
  const first=b.armies[0]!;
  advanceBattle(b,first.arrivalAtMs);
  const next=b.armies[0]!;
  assert.equal(next.id,first.id);assert.notEqual(next.speed,first.speed);
  assert.equal(next.speed,movementSpeed({...b,gameMs:start},camp(b,'P1'),factionOf(b,'P')!,true,target.id,via.id));
  assert.equal(next.arrivalAtMs,start+preview.travelMs);
  validateBattle(b);
});
