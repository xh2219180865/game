// CP-04. Only the real dispatch enters the simulation. The second track lives
// in the exercise and the defender's disposable forecast, never in a save.
import { chooseAiAction, cloneBattle } from '../src/core/ai.ts';
import { advanceBattle, applyBattleAction, createBattle, factionOf, planDeparture } from '../src/core/battle.ts';
import { weaponInterval, weaponOf } from '../src/core/city-abilities.ts';
import { movementSpeed } from '../src/core/config.ts';
import { travelTime } from '../src/core/geometry.ts';
import { connected } from '../src/core/maps.ts';
import type { ActionResult, Army, Battle, BattleAction, FactionId } from '../src/core/types.ts';

export const COOLDOWN_MS=40000;
type Order=Extract<BattleAction,{kind:'dispatch'}>;
export interface Trial {
  battle:Battle;
  shadows:Army[];
  readyAt:Partial<Record<FactionId,number>>;
}
export function trial(battle:Battle):Trial{
  if(battle.maneuverVersion!==1)throw new RangeError('试验仅支持正式地图副本');
  return {battle,shadows:[],readyAt:{}};
}

export function divert(t:Trial,order:Order,otherId:string):ActionResult{
  const fail=(reason:string):ActionResult=>({ok:false,events:[],reason});
  const b=t.battle,actor=factionOf(b,order.faction);
  if(!actor||actor.eliminated||b.status!=='running')return fail('当前不能行动');
  if((t.readyAt[actor.id]??0)>b.gameMs)return fail('声东击西尚在冷却');
  if(order.kind!=='dispatch'||order.march||order.relayTargetId!==undefined)return fail('不能叠加急行或续派');
  const home=b.camps.find(c=>c.id===order.sourceId);
  const target=b.camps.find(c=>c.id===order.targetId);
  const other=b.camps.find(c=>c.id===otherId);
  if(!home||home.owner!==actor.id||!target||target.owner===actor.id)return fail('请从己城进攻其他据点');
  if(!other||other===target||other.owner===actor.id||!connected(b,home.id,other.id))return fail('需要另一条通往非己方据点的道路');

  const result=applyBattleAction(b,order);
  if(!result.ok)return result;
  const army=b.armies.at(-1)!;
  const speed=movementSpeed(b,home,actor,false,other.id);
  // No physical contact with an ambush, including its slow zone.
  const shadow=planDeparture({...b,ambushes:[]},home,other,actor,army.initialCount,speed,travelTime(home,other,speed),false);
  shadow.id='shadow:'+army.id;
  t.shadows.push(shadow);
  t.readyAt[actor.id]=b.gameMs+COOLDOWN_MS;
  return result;
}

export function advance(t:Trial,toMs:number){
  const b=t.battle,events=advanceBattle(b,toMs);
  t.shadows=t.shadows.filter(a=>!b.result&&a.arrivalAtMs>b.gameMs&&!factionOf(b,a.faction)!.eliminated);
  return events;
}

// Both threats are treated as credible. Canonicalise order and identifiers
// before the AI sees the copy, so swapping the real road gives the same view.
export function observedBattle(t:Trial,viewer:FactionId):Battle{
  const tracks=t.shadows.filter(a=>a.faction!==viewer);
  const view=cloneBattle({...t.battle,armies:[...t.battle.armies,...tracks]});
  view.armies.sort((a,b)=>a.departedAtMs-b.departedAtMs||a.sourceId.localeCompare(b.sourceId)||a.targetId.localeCompare(b.targetId));
  view.armies.forEach((a,i)=>a.id='track:'+i);
  return view;
}

export const HOME='A04-P1',DEPOT='A04-N2',DRUM='A04-N4',RESERVE='A04-N5';
export function exercise(withShadow:boolean,delay=500,attack=DEPOT,difficulty:'normal'|'beginner'='normal'){
  const b=createBattle('A04',{id:'cp04',pace:{version:1,durationMs:180000},ai:{version:2,difficulty}});
  const t=trial(b),defender=factionOf(b,'E1')!;
  const decision=defender.nextAiAtMs;
  advance(t,decision-delay);
  // Freeze the same local position before the first decision. Reserve the
  // defensive card slots for ambush and recall to isolate reinforcement.
  for(const f of b.factions)f.orders!.equipped=['mobilize','march','feint','barrage','ambush','recall'];
  for(const c of b.camps){
    if(c.id===HOME)c.garrison=40;
    if([DEPOT,DRUM,RESERVE].includes(c.id)){
      c.owner='E1';c.garrison=c.id===RESERVE?40:2;
      const weapon=weaponOf(b,c);
      if(weapon)c.nextShotAtMs=b.gameMs+weaponInterval(weapon,c.tier);
    }
  }
  const order:Order={kind:'dispatch',sourceId:HOME,targetId:attack,sequence:1,faction:'P'};
  const other=attack===DEPOT?DRUM:DEPOT;
  const sent=withShadow?divert(t,order,other):applyBattleAction(b,order);
  if(!sent.ok)throw new Error(sent.reason);
  const start=b.gameMs,arrival=b.armies[0]!.arrivalAtMs,fade=t.shadows[0]?.arrivalAtMs;
  advance(t,decision);
  const action=chooseAiAction(observedBattle(t,'E1'),'E1');
  if(action){
    const result=applyBattleAction(b,action);
    if(!result.ok)throw new Error(result.reason);
  }
  return {t,start,decision,arrival,fade,action};
}
