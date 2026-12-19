import test from 'node:test';
import assert from 'node:assert/strict';
import { applyBattleAction, battleStats, createBattle, factionOf } from '../src/core/battle.ts';
import { weaponInterval } from '../src/core/city-abilities.ts';
import { DEPOT_PERCENT, depotBonus, depotSources, movementSpeed } from '../src/core/config.ts';
import { travelTime } from '../src/core/geometry.ts';
import { roadId } from '../src/core/maneuvers.ts';
import type { BattleAction, BattleEvent, FactionId } from '../src/core/types.ts';
import { act, advance, preview, raid, RAID, trial, warnings, type Trial } from './chencang.ts';

const maps={
  gate:['A06','P1','E3','N1','P'],
  ford:['A02','E3','N8','N3','E3'],
  depot:['A04','N4','N5','N2','P'],
} as const;
type MapCase=keyof typeof maps;
function setup(key:MapCase='gate',count=48){
  const [map,from,via,to,faction]=maps[key];
  const b=createBattle(map,{id:'cp03',pace:{version:1,durationMs:180000},
    ...(key==='ford'?{topology:{template:'pass',version:7,seed:202}}:{})});
  for(const f of b.factions)f.orders!.equipped=['ambush','recall','rampart','supply','march','feint'];
  const camp=(id:string)=>b.camps.find(c=>c.id===map+'-'+id)!;
  const home=camp(from),target=camp(to);
  home.owner=faction;home.garrison=count;
  target.owner='E1';target.garrison=1;
  const order={kind:'dispatch',faction,sequence:1,sourceId:home.id,targetId:target.id} as const;
  return {t:trial(b),b,home,via:camp(via),target,camp,order};
}
function card(t:Trial,cardId:'ambush'|'rampart'|'supply'|'recall',targetId:string,faction:FactionId='E1'){
  const sequence=factionOf(t.battle,faction)!.lastActionSequence+1;
  return act(t,{kind:'card',cardId,faction,sequence,targetId});
}
function ok(result:ReturnType<typeof raid>){
  assert.ok(result.ok,result.reason);
  return result.events;
}
function reject(t:Trial,order:Extract<BattleAction,{kind:'dispatch'}>,reason:RegExp){
  const before=structuredClone(t),result=raid(t,order);
  assert.equal(result.ok,false);assert.match(result.reason,reason);assert.deepEqual(t,before);
}
const crossing=(t:Trial)=>t.battle.armies[0]!.maneuver!.segments.at(-1)!.untilMs;
const reload=(t:Trial):Trial=>JSON.parse(JSON.stringify(t));

test('formal dispatch stays adjacent, trial requires one real intermediate node and a valid attack',()=>{
  const {t,b,order,home,target,camp}=setup();
  assert.throws(()=>trial(createBattle('L01',{id:'lesson'})),RangeError);
  assert.throws(()=>advance(t,0.5),RangeError);
  assert.equal(applyBattleAction(b,order).ok,false);
  reject(t,{...order,march:true},/急行/);
  reject(t,{...order,relayTargetId:target.id},/续派/);
  reject(t,{...order,sequence:0},/指令/);
  reject(t,{...order,sourceId:camp('E1').id},/己城/);
  reject(t,{...order,targetId:home.id},/己城/);
  reject(t,{...order,targetId:'missing'},/据点/);
  reject(t,{...order,targetId:camp('N4').id},/相邻/);
  reject(t,{...order,targetId:camp('E2').id},/跨过/);
  target.owner='P';reject(t,order,/己方/);target.owner='E1';
  for(const type of ['archery','fort'] as const){home.type=type;reject(t,order,/步兵营/);}
  home.type='barracks';home.garrison=2;reject(t,order,/兵力/);
  home.garrison=3;
  b.camps=b.camps.filter(c=>c.id!=='A06-E3');
  reject(t,order,/跨过/);
});

test('preview is pure, charges a third once and only the final stop resolves combat',()=>{
  const {t,b,home,order,target,via}=setup('gate',50);
  const before=structuredClone(t),plan=preview(t,order);
  assert.deepEqual(t,before);assert.ok(typeof plan!=='string');
  target.owner=null;target.garrison=8;
  const sent=ok(raid(t,order));
  assert.equal(sent[0]!.amount,16);assert.equal(home.garrison,34);
  assert.equal(battleStats(b).find(s=>s.faction==='P')!.troops,50);
  const w=warnings(t)[0]!;
  assert.equal(w.viaId,via.id);assert.equal(w.atMs,plan.atMs);assert.equal(w.targetId,target.id);
  const first=advance(t,w.atMs-1);
  assert.ok(!first.some(e=>e.type==='arrival'));assert.equal(via.owner,'E3');
  assert.equal(warnings(t)[0]!.passed,true);assert.equal(target.owner,null);
  const result=advance(t,w.atMs);
  assert.equal(result.find(e=>e.type==='arrival')!.atMs,w.atMs);
  assert.equal(target.owner,'P');assert.equal(target.garrison,8);assert.deepEqual(warnings(t),[]);
  advance(t,RAID.cooldownMs-1);
  const again={...order,targetId:'A06-N2',sequence:2};
  reject(t,again,/冷却/);advance(t,RAID.cooldownMs);ok(raid(t,again));
});

test('earliest ETA, then stable waypoint ID, with no rerouting after departure',()=>{
  const {t,b,order,home,via,target,camp}=setup('depot');
  b.camps.reverse();
  const initial=preview(t,order);
  assert.ok(typeof initial!=='string');assert.equal(initial.viaId,via.id);
  ok(card(t,'ambush',roadId(home.id,via.id)));
  const detour=preview(t,order);
  assert.ok(typeof detour!=='string');assert.equal(detour.viaId,camp('P1').id);
  assert.equal(detour.atMs,initial.atMs);
  ok(raid(t,order));
  ok(card(t,'ambush',roadId(camp('P1').id,target.id),'E2'));
  assert.equal(warnings(t)[0]!.viaId,detour.viaId);
  assert.ok(warnings(t)[0]!.atMs>detour.atMs);
});

test('ambushes on both roads cost real troops, update ETA and preserve the original unit',()=>{
  const {t,order,home,via,target}=setup('ford');
  ok(raid(t,order));
  const first=warnings(t)[0]!;
  advance(t,500);
  ok(card(t,'ambush',roadId(home.id,via.id)));
  const slowed=warnings(t)[0]!;
  assert.ok(slowed.atMs>first.atMs);
  const events=advance(t,crossing(t));
  assert.equal(warnings(t)[0]!.count,12);
  ok(card(t,'ambush',roadId(via.id,target.id),'E2'));
  const last=warnings(t)[0]!;
  assert.ok(last.atMs>slowed.atMs);
  events.push(...advance(t,last.atMs));
  assert.deepEqual(events.filter(e=>e.reason==='ambush').map(e=>e.amount),[4,3]);
  const arrival=events.find(e=>e.type==='arrival')!;
  assert.equal(arrival.atMs,last.atMs);assert.equal(arrival.amount,9);
});

test('recall returns to the original home only before the crossing, with no second departure',()=>{
  const {t,b,order,home}=setup();
  ok(raid(t,order));const id=warnings(t)[0]!.armyId;
  advance(t,crossing(t)-1);
  home.owner='E2';assert.equal(card(t,'recall',id,'P').ok,false);home.owner='P';
  const late=reload(t);advance(late,crossing(late));
  assert.equal(card(late,'recall',id,'P').ok,false);
  assert.equal(warnings(late).length,1);
  ok(card(t,'recall',id,'P'));assert.deepEqual(warnings(t),[]);
  assert.equal(b.armies[0]!.targetId,home.id);
  const arrivals=advance(t,20000).filter(e=>e.type==='arrival');
  assert.deepEqual(arrivals.map(e=>e.targetId),[home.id]);
  assert.equal(t.readyAt.P,RAID.cooldownMs);
});

test('a live tower fires on both roads, dead columns never reappear or alert',()=>{
  for(const count of [3,48]){
    const {t,via,order,b}=setup('depot',count);
    via.owner='E1';via.nextShotAtMs=weaponInterval('tower',via.tier);
    ok(raid(t,order));const step=crossing(t);
    const events=advance(t,step);
    assert.ok(events.some(e=>e.type==='army-loss'&&e.reason==='tower-shot'));
    if(count===3){
      assert.deepEqual(warnings(t),[]);assert.equal(b.armies.length,0);
      assert.ok(!advance(t,16000).some(e=>e.type==='arrival'));
    }else{
      const a=b.armies[0]!;
      assert.equal(a.troopType,'cavalry');assert.equal(a.inspired,true);assert.ok(!a.charging);
      const end=advance(t,a.arrivalAtMs);
      assert.ok(end.some(e=>e.type==='army-loss'&&e.reason==='tower-shot'));
      assert.ok(end.find(e=>e.type==='arrival')!.amount!<a.initialCount);
    }
  }
});

test('deadline includes the exact arrival tick, and late ambush can push a raid beyond it',()=>{
  for(const delay of [-1,0,1]){
    const {t,b,order,home,via}=setup();
    delete b.pace;b.deadlineMs=12600+delay;
    if(delay<0){reject(t,order,/截止/);continue;}
    ok(raid(t,order));
    if(delay===1)ok(card(t,'ambush',roadId(home.id,via.id)));
    assert.equal(warnings(t)[0]!.late,delay===1);
    const events=advance(t,15000);
    assert.equal(events.some(e=>e.type==='arrival'),delay===0);
    assert.equal(b.status,'finished');assert.deepEqual(warnings(t),[]);
    reject(t,{...order,sequence:2},/行动/);
  }
});

test('crossing into decisive time locks speed per road and ignores changes of waypoint owner',()=>{
  const {t,b,order,via,home,target}=setup('ford');
  advance(t,133000);ok(raid(t,order));
  const eta=warnings(t)[0]!.atMs;
  assert.equal(crossing(t),137600);
  via.owner='E2';advance(t,137600);
  const speed=movementSpeed(b,{...home,id:via.id},factionOf(b,order.faction)!,false,target.id);
  assert.equal(eta,b.gameMs+travelTime(via,target,speed));
  assert.equal(b.armies[0]!.speed,speed);
  assert.equal(advance(t,eta).find(e=>e.type==='arrival')!.atMs,eta);
});

const responses=['idle','ambush','rampart','supply','combined'] as const;
type Response=typeof responses[number];
function compare(key:MapCase,count:number,response:Response,sliced=false,drum=true){
  const start=setup(key,count),events:BattleEvent[]=[];
  if(!drum)delete start.home.ability;
  let t=start.t;
  const {order,via,target}=start;
  function until(ms:number){
    while(t.battle.gameMs<ms){
      events.push(...advance(t,sliced?Math.min(ms,t.battle.gameMs+333):ms));
      if(sliced)t=reload(t);
    }
  }
  events.push(...ok(raid(t,order)));
  const initial=warnings(t)[0]!;
  assert.equal(initial.viaId,via.id);
  until(crossing(t));
  if(response==='ambush')events.push(...ok(card(t,'ambush',roadId(via.id,target.id))));
  if(response==='rampart'||response==='combined')events.push(...ok(card(t,'rampart',target.id)));
  if(response==='supply'||response==='combined')events.push(...ok(card(t,'supply',target.id)));
  const warning=warnings(t)[0]!;
  until(warning.atMs-1);
  assert.equal(events.some(e=>e.type==='arrival'),false);
  until(warning.atMs);
  const arrivals=events.filter(e=>e.type==='arrival');
  assert.deepEqual(arrivals.map(e=>[e.atMs,e.targetId]),[[warning.atMs,target.id]]);
  const end=t.battle.camps.find(c=>c.id===target.id)!;
  if(key==='depot'){
    for(const id of ['A04-P1','A04-E1']){
      const base=t.battle.camps.find(c=>c.id===id)!;
      assert.equal(depotBonus(depotSources(t.battle,base,t.battle.gameMs)),end.owner===base.owner?DEPOT_PERCENT:0);
    }
  }
  return {events,t,net:end.owner===order.faction?end.garrison:-end.garrison,atMs:warning.atMs};
}
// Signed garrison at first impact. Positive means captured, -0 means held empty.
// Rows are increasing departure garrisons, columns follow responses above.
const matrix={
  gate:{eta:12600,delayed:14564,rows:[[-9,-14,-12,-19,-22],[-3,-9,-9,-13,-19],[1,-6,-7,-9,-17]]},
  ford:{eta:11534,delayed:14153,rows:[[-8,-13,-11,-18,-21],[-2,-8,-8,-12,-18],[2,-5,-6,-8,-16]]},
  depot:{eta:8001,delayed:9366,rows:[[-1,-4,-5,-11,-15],[5,1,-0,-3,-10],[9,4,4,1,-7]]},
};
for(const key of Object.keys(maps) as MapCase[]){
  test(key+' defence matrix: same commands, warnings, losses, captures and reloads',()=>{
    const {eta,delayed,rows}=matrix[key];
    for(const [index,count] of [20,36,48].entries()){
      const row=responses.map(response=>{
        const direct=compare(key,count,response);
        assert.deepEqual(compare(key,count,response,true),direct);
        assert.equal(direct.atMs,response==='ambush'?delayed:eta);
        return direct.net;
      });
      assert.deepEqual(row,rows[index]);
    }
  });
}

test('control: ordinary dispatch must take the waypoint before sending onward',()=>{
  for(const key of Object.keys(maps) as MapCase[]){
    const {t,order,via,home,target,b}=setup(key);
    ok(act(t,{...order,targetId:via.id}));
    const first=b.armies[0]!.arrivalAtMs;
    advance(t,first);
    if(via.owner===order.faction){
      ok(act(t,{...order,sourceId:via.id,sequence:2}));
      const last=b.armies[0]!.arrivalAtMs;
      advance(t,last);
    }
    const expected={
      gate:[6300,31,'E3',19,'E1',8],ford:[11534,37,'E3',16,'E1',6],depot:[9167,29,'P',9,'E1',2],
    };
    assert.deepEqual([b.gameMs,home.garrison,via.owner,via.garrison,target.owner,target.garrison],expected[key]);
  }
});

test('depot counterfactual: remove only the source drum bonus',()=>{
  const row=responses.map(r=>compare('depot',48,r,false,false).net);
  assert.deepEqual(row,[8,3,-0,-2,-10]);
});

test('a defender can use the public warning to reinforce on the exact millisecond',()=>{
  for(const late of [0,1]){
    const {t,b,order,target,camp}=setup();
    ok(raid(t,order));
    const {atMs,targetId}=warnings(t)[0]!;
    const base=camp('E1'),defender=factionOf(b,'E1')!;
    const duration=travelTime(base,target,movementSpeed(b,base,defender,false,targetId));
    advance(t,atMs-duration+late);
    ok(act(t,{kind:'dispatch',faction:'E1',sequence:1,sourceId:base.id,targetId}));
    const group=advance(t,atMs).filter(e=>e.type==='arrival');
    assert.equal(group.length,2-late);
    assert.equal(target.owner,late?'P':'E1');
  }
});
