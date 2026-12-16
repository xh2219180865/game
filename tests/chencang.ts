// CP-03 only. The trial owns the itinerary, never the profile or formal card deck.
import { advanceBattle, applyBattleAction, factionOf, planDeparture } from '../src/core/battle.ts';
import { movementSpeed } from '../src/core/config.ts';
import { armyPosition, travelTime } from '../src/core/geometry.ts';
import { connected, neighbors } from '../src/core/maps.ts';
import { planMovement } from '../src/core/maneuvers.ts';
import type { ActionResult, Army, Battle, BattleAction, BattleEvent, Camp, FactionId } from '../src/core/types.ts';

export const RAID={divisor:3,cooldownMs:45000} as const;
type Order=Extract<BattleAction,{kind:'dispatch'}>;
interface Route {
  armyId:string;
  homeId:string;
  viaId:string;
  targetId:string;
}
export interface Trial {
  battle:Battle;
  routes:Route[];
  readyAt:Partial<Record<FactionId,number>>;
}
export function trial(battle:Battle):Trial{
  if(battle.maneuverVersion!==1)throw new RangeError('只支持正式地图的隔离副本');
  return {battle,routes:[],readyAt:{}};
}
const site=(b:Battle,id:string)=>b.camps.find(c=>c.id===id);
const column=(b:Battle,r:Route)=>b.armies.find(a=>a.id===r.armyId);
const crossing=(a:Army)=>a.maneuver!.segments.at(-1)!.untilMs;

// Borrow only the waypoint's coordinates and road ID. The original unit keeps
// its troop type and drum bonus even if another faction holds the waypoint.
function secondLeg(b:Battle,a:Army,target:Camp){
  const via=site(b,a.targetId)!;
  const origin={...via,type:site(b,a.sourceId)!.type};
  const actor=factionOf(b,a.faction)!;
  const clock={...b,gameMs:crossing(a)};
  const speed=movementSpeed(clock,origin,actor,false,target.id);
  const leg=planDeparture(clock,origin,target,actor,a.remainingCount,speed,travelTime(origin,target,speed),false);
  return {...leg,id:a.id,inspired:a.inspired,initialCount:a.initialCount};
}

export function preview(t:Trial,order:Order){
  const b=t.battle,actor=factionOf(b,order.faction);
  const home=site(b,order.sourceId),target=site(b,order.targetId);
  if(b.status!=='running'||!actor||actor.eliminated)return '当前不能行动';
  if(!Number.isSafeInteger(order.sequence)||order.sequence<=actor.lastActionSequence)return '无效指令';
  if((t.readyAt[actor.id]??0)>b.gameMs)return '陈仓尚在冷却';
  if(order.kind!=='dispatch'||order.march||order.relayTargetId!==undefined)return '不能叠加急行或续派';
  if(!home||home.owner!==actor.id||!target||target.owner===actor.id)return '只能从己城进攻非己方据点';
  if(home.type!=='barracks'&&home.type!=='relay')return '仅步兵营或骑兵营可出发';
  const count=Math.floor(home.garrison/RAID.divisor);
  if(count<1)return '兵力不足';
  if(connected(b,home.id,target.id))return '相邻目标请直接出兵';

  // Earliest visible ETA wins. Resolve ties by stable ID, never map array order.
  const paths=neighbors(b,home.id).flatMap(id=>{
    const via=site(b,id);
    if(!via||!connected(b,id,target.id))return [];
    const speed=movementSpeed(b,home,actor,false,id);
    const first=planDeparture(b,home,via,actor,count,speed,travelTime(home,via,speed),false);
    if(!first.maneuver)planMovement(b,first,armyPosition(first,b.gameMs));
    const atMs=secondLeg(b,first,target).arrivalAtMs;
    // Use the segments for position. Only the final stop is a combat arrival.
    first.arrivalAtMs=atMs;
    return [{first,viaId:id,atMs}];
  });
  paths.sort((a,z)=>a.atMs-z.atMs||(a.viaId===z.viaId?0:a.viaId<z.viaId?-1:1));
  const best=paths[0];
  if(!best)return '须恰好跨过一个据点';
  if(b.deadlineMs!==null&&best.atMs>b.deadlineMs)return '无法在截止前抵达';
  return best;
}

export function raid(t:Trial,order:Order):ActionResult{
  const plan=preview(t,order);
  if(typeof plan==='string')return {ok:false,reason:plan,events:[]};
  const {first,viaId}=plan,b=t.battle,actor=factionOf(b,order.faction)!;
  const {sourceId:homeId,targetId,faction}=order;
  site(b,homeId)!.garrison-=first.initialCount;
  for(const a of b.armies)if(a.faction===faction&&(a.sourceId===homeId||a.targetId===homeId))delete a.relayTargetId;
  actor.lastActionSequence=order.sequence;
  t.readyAt[faction]=b.gameMs+RAID.cooldownMs;
  b.nextEntityId++;
  b.armies.push(first);
  t.routes.push({armyId:first.id,homeId,viaId,targetId});
  if(faction==='P')b.hasPlayerDispatch=true;
  return {ok:true,events:[{id:b.nextEventId++,type:'dispatch',atMs:b.gameMs,sourceId:homeId,
    targetId,faction,amount:first.initialCount,reason:'chencang'}]};
}

// One public warning per column. Observe actual losses, cancellation and ETA
// changes without leaking the itinerary into the production save format.
export function warnings(t:Trial){
  const b=t.battle;
  if(b.status!=='running')return [];
  return t.routes.flatMap(r=>{
    const a=column(b,r);
    if(!a||a.maneuver?.returning)return [];
    return [{...r,faction:a.faction,count:a.remainingCount,atMs:a.arrivalAtMs,
      passed:a.sourceId===r.viaId,late:b.deadlineMs!==null&&a.arrivalAtMs>b.deadlineMs}];
  });
}

export function act(t:Trial,action:BattleAction):ActionResult{
  const b=t.battle;
  if(action.kind==='card'&&action.cardId==='recall'){
    const route=t.routes.find(r=>r.armyId===action.targetId);
    if(route&&column(b,route)?.sourceId===route.viaId)return {ok:false,reason:'过境后不能收兵',events:[]};
  }
  const result=applyBattleAction(b,action);
  if(!result.ok)return result;
  // A newly laid ambush may change the current road or the future one.
  t.routes=t.routes.filter(r=>{
    const a=column(b,r);
    if(!a||a.maneuver?.returning)return false;
    if(a.sourceId===r.homeId)a.arrivalAtMs=secondLeg(b,a,site(b,r.targetId)!).arrivalAtMs;
    return true;
  });
  return result;
}

export function advance(t:Trial,toMs:number):BattleEvent[]{
  const b=t.battle,events:BattleEvent[]=[];
  if(!Number.isSafeInteger(toMs)||toMs<b.gameMs)throw new RangeError('时间无效');
  while(b.status==='running'&&!b.awaitingFirstDispatch&&b.gameMs<toMs){
    let next=toMs;
    for(const r of t.routes){
      const a=column(b,r);
      if(a?.sourceId===r.homeId)next=Math.min(next,crossing(a));
    }
    events.push(...advanceBattle(b,next));
    // Towers and ambushes act on the incoming road through the crossing tick.
    // Never recreate a dead column, or fight/collect troops at the waypoint.
    t.routes=t.routes.filter(r=>{
      const a=column(b,r);
      if(!a||b.status!=='running')return false;
      if(a.sourceId===r.homeId&&crossing(a)===b.gameMs){
        const leg=secondLeg(b,a,site(b,r.targetId)!);
        b.armies[b.armies.indexOf(a)]=leg;
      }
      return true;
    });
  }
  return events;
}
