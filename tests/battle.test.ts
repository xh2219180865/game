import {BASE_ACTIVE_IDS} from '../src/core/config.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {scenario as createBattle} from './combat-fixture.ts';
import { advanceBattle, applyBattleAction} from '../src/core/battle.ts';
import { campCapacity} from '../src/core/config.ts';
import { fraction, add, floor, isFraction, ZERO } from '../src/core/fraction.ts';
import { distance} from '../src/core/geometry.ts';
import type { Army, Battle, Camp, FactionId } from '../src/core/types.ts';

function fixture(): Battle {
  const b = createBattle('front', {strategyLoadout:BASE_ACTIVE_IDS, id: 'test' });
  for (const c of b.camps) { c.feintUntil = 1_000_000; c.nextShotAtMs = null; }
  return b;
}
function camp(b: Battle, id: string): Camp { return b.camps.find(c => c.id.endsWith(id))!; }

test('arrival impact reports actual simultaneous defending losses once without changing capture or tie rules',()=>{
  for(const [garrison,friendly,attackers,loss,owner,remaining]of [
    [25,0,[['P',10]],10,'E1',15],[25,0,[['P',25]],25,'E1',0],
    [8,0,[['P',25]],8,'P',17],[0,0,[['P',25]],0,'P',25],
    [25,5,[['P',10]],10,'E1',20],[25,0,[['P',10],['E2',10]],0,'E1',25],
    [25,0,[['P',30],['E2',10]],20,'E1',5],
  ] as const){
    const b=createBattle('A01',{strategyLoadout:BASE_ACTIVE_IDS,id:'impact-loss'});for(const c of b.camps){delete c.ability;c.nextShotAtMs=null;}
    const target=b.camps.find(c=>c.id==='A01-N4')!;target.owner='E1';target.garrison=garrison;
    if(friendly)incoming(b,target,'E1',friendly);for(const [faction,count]of attackers)incoming(b,target,faction,count);
    const events=advanceBattle(b,1000),reports=events.filter(e=>e.defenderLoss!==undefined);
    assert.equal(reports.length,1);assert.equal(reports[0]!.defenderLoss,loss);assert.equal(reports[0]!.reason,'enemy');
    assert.equal(target.owner,owner);assert.equal(target.garrison,remaining);assert.equal(events.filter(e=>e.type==='arrival').length,attackers.length+(friendly?1:0));
    assert.equal(events.some(e=>e.type==='capture'),owner==='P');assert.equal(JSON.stringify(b).includes('defenderLoss'),false,'feedback metadata never enters the save state');
  }
});
function dispatch(b: Battle, source: Camp, target: Camp, sequence = 1): Army {
  const r = applyBattleAction(b, { kind: 'dispatch', faction: source.owner!, sequence, sourceId: source.id, targetId: target.id });
  assert.equal(r.ok, true);
  return b.armies.at(-1)!;
}
function incoming(b: Battle, target: Camp, faction: FactionId, n: number, at = 1000): Army {
  const a: Army = { id: `incoming-${b.nextEntityId++}`, sourceId: b.camps.find(c => c.owner === faction)!.id, targetId: target.id, faction,
    initialCount: n, remainingCount: n, troopType: 'infantry', from: { x: 10, y: 10 }, to: { x: target.x, y: target.y },
    departedAtMs: 0, arrivalAtMs: at, speed: 80, volleyCheckAtMs: null, volleyState: null, volleySkipReason: null };
  b.armies.push(a); return a;
}

test('T11 T14: formal layouts mirror both map axes and A03 starts with thirty soldiers in each ninety-capacity tower',()=>{
  const horizontal={P:'E1',E1:'P',E2:'E3',E3:'E2'},vertical={P:'E2',E2:'P',E1:'E3',E3:'E1'};
  for(const id of ['A01','A02','A03','A04','A05'] as const){const b=createBattle(id,{strategyLoadout:BASE_ACTIVE_IDS,id:'mirror'});
    const aligned=b.camps.map(c=>{
      if(id!=='A01')return c;
      const cos=Math.cos(Math.PI/20),sin=Math.sin(Math.PI/20),scale=1-Number.EPSILON;
      return {...c,x:180+((c.x-180)*cos+(c.y-270)*sin)/scale,y:270+(-(c.x-180)*sin+(c.y-270)*cos)/scale};
    });
    const equal=(a:number,z:number)=>id==='A01'?Math.abs(a-z)<1e-9:a===z;
    for(const c of aligned)for(const axis of ['x','y'] as const){const mirror=aligned.find(z=>equal(z.x,axis==='x'?360-c.x:c.x)&&equal(z.y,axis==='y'?540-c.y:c.y));assert.ok(mirror,`${id}:${c.id}:${axis}`);
      assert.equal(mirror.type,c.type);assert.equal(mirror.tier,c.tier);if(id!=='A05'||!c.owner)assert.equal(mirror.garrison,c.garrison);assert.equal(mirror.owner,c.owner?(axis==='x'?horizontal:vertical)[c.owner as keyof typeof horizontal]:null);}
    if(id==='A03')for(const c of b.camps.filter(c=>c.owner)){assert.equal(c.type,'fort');assert.equal(c.tier,2);assert.equal(c.garrison,30);assert.equal(campCapacity(c),90);for(const enemy of b.camps.filter(z=>z.owner&&z.owner!==c.owner))assert.ok(distance(c,enemy)>120);}
  }
});
test('fraction normalization, negative floor and serialization preserve exact values', () => {
  assert.deepEqual(add(fraction(1,3),fraction(1,6)),fraction(1,2));
  assert.equal(floor(fraction(-1,3)),-1);
  assert.ok(isFraction(JSON.parse(JSON.stringify(fraction(123456789123456789n,7n)))));
  assert.equal(isFraction({numerator:'2',denominator:'4'}),false);
  assert.throws(()=>fraction(1,0));
});
test('production is invariant under frame partitioning and JSON restore', () => {
  const a=createBattle('front',{strategyLoadout:BASE_ACTIVE_IDS,id:'exact'}), z=structuredClone(a);
  advanceBattle(a,10000);
  for(let t=17;t<10000;t+=17) advanceBattle(z,t);
  const restored=JSON.parse(JSON.stringify(z)); advanceBattle(restored,10000);
  assert.deepEqual(restored,a);
  assert.equal(camp(a,'P1').garrison,39); assert.deepEqual(camp(a,'P1').credit,fraction(7,10));
});
test('full camp discards production credit and starts fresh after dispatch', () => {
  const b=createBattle('duel',{strategyLoadout:BASE_ACTIVE_IDS,id:'cap'}), c=camp(b,'P1'); c.garrison=49;
  advanceBattle(b,10000); assert.equal(c.garrison,50); assert.deepEqual(c.credit,ZERO);
  advanceBattle(b,20000);assert.equal(c.garrison,50);assert.deepEqual(c.credit,ZERO);
  dispatch(b,c,camp(b,'N1')); advanceBattle(b,21111); assert.equal(c.garrison,25);
  advanceBattle(b,21112); assert.equal(c.garrison,26);
});
test('half dispatch and action deduplication never subtract twice', () => {
  const b=fixture(), c=camp(b,'P1');c.garrison=21;
  dispatch(b,c,camp(b,'N1')); assert.equal(c.garrison,11);
  const before=JSON.stringify(b);
  assert.equal(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:c.id,targetId:camp(b,'N2').id}).ok,false);
  assert.equal(JSON.stringify(b),before);
  c.garrison=1; assert.equal(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:2,sourceId:c.id,targetId:camp(b,'N2').id}).ok,false);
});
test('archer shoots once for floor(30%) then captures with the actual survivors', () => {
  const b=fixture(), source=camp(b,'P2'), target=camp(b,'N2'); source.garrison=20;target.garrison=12;
  const a=dispatch(b,source,target); advanceBattle(b,a.volleyCheckAtMs!);
  assert.equal(target.garrison,9); assert.equal(target.owner,null); assert.equal(a.remainingCount,10); assert.equal(a.volleyState,'fired');
  advanceBattle(b,a.arrivalAtMs);assert.equal(target.owner,'P');assert.equal(target.garrison,1);
  const next=applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:2,sourceId:target.id,targetId:source.id});assert.equal(next.ok,false);
  target.garrison=2;const converted=dispatch(b,target,source,3);assert.equal(converted.troopType,'cavalry');assert.equal(converted.volleyState,null);
});
test('volley clearing the garrison does not capture before arrival', () => {
  const b=fixture(), source=camp(b,'P2'), target=camp(b,'N2');source.garrison=20;target.garrison=2;
  const a=dispatch(b,source,target);advanceBattle(b,a.volleyCheckAtMs!);
  assert.equal(target.garrison,0);assert.equal(target.owner,null);assert.equal(b.status,'running');
  advanceBattle(b,a.arrivalAtMs);assert.equal(target.owner,'P');assert.equal(target.garrison,10);
});
for (const reason of ['friendly','empty','zeroDamage'] as const) test(`volley ${reason} consumes opportunity across save and target changes`, () => {
  const b=fixture(), source=camp(b,'P2'), target=camp(b,'N2');source.garrison=reason==='zeroDamage'?6:20;
  if(reason==='friendly')target.owner='P'; if(reason==='empty')target.garrison=0;
  const a=dispatch(b,source,target);advanceBattle(b,a.volleyCheckAtMs!);assert.equal(a.volleySkipReason,reason);
  target.owner='E';target.garrison=20;
  const restored=JSON.parse(JSON.stringify(b));const later=advanceBattle(restored,a.arrivalAtMs-1);
  assert.equal(later.filter(e=>e.type==='volley').length,0);assert.equal(camp(restored,'N2').garrison,20);
  const arrival=advanceBattle(restored,a.arrivalAtMs);assert.equal(arrival.some(e=>e.type==='volley'),false);assert.equal(camp(restored,'N2').owner,'E');assert.equal(camp(restored,'N2').garrison,20-a.remainingCount);
});
test('tower damage precedes simultaneous volley and uses the reduced count', () => {
  const b=fixture(), source=camp(b,'P2'), target=camp(b,'N2');source.garrison=20;target.garrison=12;target.owner='E';target.type='fort';target.ability='tower';target.feintUntil=0;
  target.x=source.x-100;target.y=source.y;
  const a=dispatch(b,source,target);target.nextShotAtMs=a.volleyCheckAtMs;
  const before={troop:a.troopType,speed:a.speed,arrival:a.arrivalAtMs,check:a.volleyCheckAtMs};const events=advanceBattle(b,a.volleyCheckAtMs!);
  assert.equal(a.remainingCount,9);assert.equal(target.garrison,10);assert.equal(events.find(e=>e.type==='volley')!.amount,2);
  assert.ok(events.findIndex(e=>e.type==='tower-shot')<events.findIndex(e=>e.type==='volley'));
  assert.deepEqual({troop:a.troopType,speed:a.speed,arrival:a.arrivalAtMs,check:a.volleyCheckAtMs},before);
});
test('tower killing the last archer cancels both volley and arrival', () => {
  const b=fixture(), source=camp(b,'P2'), target=camp(b,'N2');source.garrison=2;target.owner='E';target.type='fort';target.ability='tower';target.feintUntil=0;
  const a=dispatch(b,source,target);target.nextShotAtMs=a.volleyCheckAtMs;
  const events=advanceBattle(b,a.arrivalAtMs);assert.equal(b.armies.length,0);assert.equal(events.some(e=>e.type==='volley'||e.type==='arrival'),false);
});
test('simultaneous archer hits are independently rounded and clipped after aggregation', () => {
  const b=fixture(), target=camp(b,'N1');target.garrison=5;
  for(const f of ['P','E'] as const){const a=incoming(b,target,f,10,2000);a.troopType='archer';a.volleyState='pending';a.volleyCheckAtMs=1000;}
  const reversed=structuredClone(b);reversed.armies.reverse();
  const ev=advanceBattle(b,1000), rz=advanceBattle(reversed,1000);
  assert.equal(target.garrison,0);assert.equal(camp(reversed,'N1').garrison,0);assert.equal(ev.filter(e=>e.type==='volley').length,2);assert.equal(rz.filter(e=>e.type==='volley').length,2);
});
test('simultaneous arrivals combine defenders before final capacity clipping', () => {
  const b=fixture(),target=camp(b,'P2');target.garrison=45;
  incoming(b,target,'P',20);incoming(b,target,'E',10);advanceBattle(b,1000);
  assert.equal(target.owner,'P');assert.equal(target.garrison,50);
});
test('multi-faction majority rule and equality preserve the old owner', () => {
  const b=createBattle('A01',{strategyLoadout:BASE_ACTIVE_IDS,id:'multi'});
  const target=camp(b,'N1');target.garrison=4;
  incoming(b,target,'P',12);incoming(b,target,'E1',5);incoming(b,target,'E2',3);advanceBattle(b,1000);
  assert.equal(target.owner,null);assert.equal(target.garrison,0);
});
test('same-time last-camp exchange survives, one millisecond later does not', () => {
  for(const delay of [0,1]){
    const b=createBattle('duel',{strategyLoadout:BASE_ACTIVE_IDS,id:'exchange'}),p=camp(b,'P1'),e=camp(b,'E1');
    p.garrison=0;e.garrison=0;p.feintUntil=10000;e.feintUntil=10000;
    incoming(b,p,'E',10,5000);incoming(b,e,'P',10,5000+delay);advanceBattle(b,5001);
    if(delay===0){assert.equal(b.status,'running');assert.equal(p.owner,'E');assert.equal(e.owner,'P');}
    else{assert.equal(b.status,'finished');assert.equal(b.result!.independentWinner,'E');assert.equal(b.result!.reason,'eliminated');assert.equal(b.gameMs,5000);assert.equal(b.armies.length,0);assert.equal(e.owner,'E');}
  }
});
test('upgrade preserves credit, active effects and already scheduled tower shot', () => {
  const b=createBattle('A03',{strategyLoadout:BASE_ACTIVE_IDS,id:'upgrade'}),c=camp(b,'P1');c.ability='tower';c.nextShotAtMs=1700;c.garrison=70;c.credit=fraction(1,3);c.mobilizeUntil=6000;c.bonusBudget=fraction(8);
  assert.equal(applyBattleAction(b,{kind:'upgrade',sequence:1,faction:'P',targetId:c.id}).ok,true);
  assert.equal(c.tier,3);assert.equal(c.garrison,45);assert.equal(c.nextShotAtMs,1700);assert.deepEqual(c.credit,fraction(1,3));assert.equal(c.mobilizeUntil,6000);
  advanceBattle(b,1700);assert.equal(c.nextShotAtMs,3200);
});
test('march cannot consume a card when the one-second minimum negates it', () => {
  const b=fixture(),source=camp(b,'P1'),target=camp(b,'N1');target.x=source.x+56;target.y=source.y;
  const before=JSON.stringify(b);const r=applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:source.id,targetId:target.id,march:true});
  assert.equal(r.ok,false);assert.equal(JSON.stringify(b),before);
});
test('independent cooldowns, recruitment budget and suppression follow common rules', () => {
  const b=createBattle('A01',{strategyLoadout:BASE_ACTIVE_IDS,id:'cards'}),c=camp(b,'P1');
  for(const sequence of [1,2])assert.equal(applyBattleAction(b,{kind:'card',cardId:'mobilize',targetId:c.id,faction:'P',sequence}).ok,sequence===1);
  assert.equal(c.mobilizeUntil,5000);assert.deepEqual(c.bonusBudget,fraction(15));
  advanceBattle(b,10000);assert.equal(c.garrison,46);assert.deepEqual(c.bonusBudget,fraction(0));
  const enemy=camp(b,'E1');const n=enemy.garrison;
  assert.equal(applyBattleAction(b,{kind:'card',cardId:'feint',targetId:enemy.id,faction:'P',sequence:3}).ok,true);
  advanceBattle(b,14000);assert.equal(enemy.garrison,n-4);
});
test('paused battle freezes events and rejects mutations', () => {
  const b=fixture();dispatch(b,camp(b,'P2'),camp(b,'N2'));b.status='paused';const before=JSON.stringify(b);
  advanceBattle(b,10000);assert.equal(JSON.stringify(b),before);assert.throws(()=>advanceBattle(b,-1));assert.throws(()=>advanceBattle(b,1.5));
});
