import { dispatchRoute, nextRoad, passesThrough, planDeparture } from './dispatch.ts';
export { planDeparture } from './dispatch.ts';
import { armyRoadSpeed, defectionReason, recallReason, recallArmy, recalledFromMarch, placeAmbush, roadEndpoints, roadId, planMovement, ambushEntry, nextAmbush } from './maneuvers.ts';
import { DECISIVE_START_MS, decisiveSiegePercent, isDecisive } from './pace.ts';
import {emptyStrategyStats} from './battle-review.ts';
import {captureCombo,COMBO_RULES,COMBO_WINDOW_MS,fireLoss,heldCity,markThreats,playerFireAt} from './strategy-combos.ts';
import { computerOrders, policyConfig } from './ai-config.ts';
import { cityAbilityLayout, defendedDamage, defenseMultiplier, drumBonus, arrowDamage, STONE, FIRE_OIL, garrisonProtection, weaponDamage, weaponOf, weaponInterval, weaponRange } from './city-abilities.ts';
import { add, ceil, compare, divide, floor, fraction, minimum, multiply, ONE, subtract, ZERO } from './fraction.ts';
import type { Fraction } from './fraction.ts';
import { VOLLEY_RANGE, ENGAGEMENT_V1, BARRAGE, RAMPART, RECALL, FEINT, SUPPLY_CAP, AMBUSH, DEFECTION, SURRENDER, barrageLoss, chargeDamage, MOBILIZE, RECRUITMENT_RATE, campCapacity, mobilizeCapacity, depotSources, productionRate, movementSpeed, upgradeRule, volleyDamage } from './config.ts';
import { armyPosition, distance, travelTime } from './geometry.ts';
import { battleMap, connected } from './maps.ts';
import {CHIBI,liveLink,spreadTargets,SPREAD} from './chibi.ts';
import { copyTopology, GUANDU, HULAO } from './topology.ts';
import { consumeOrder, rewardCapture, orderReady, SELECTABLE_ACTIVE_IDS, validStrategyLoadout } from './tactics.ts';
import { dailyBuffBonus, normalizeDailyBuffs, type DailyBuffId } from './daily-buffs.ts';
import type { ActionResult, ActiveCardId, Army, Battle, BattleAction, BattleEvent, Camp, Faction, FactionId, MapId } from './types.ts';

export function createBattle(mapId: MapId, options: {
  id:string; strategyLoadout?:ActiveCardId[]; aiStage?:Battle['aiStage'];
  topology?:Battle['topology']; ruleRevision?:Battle['ruleRevision'];
  playerBuffs?:Partial<Record<DailyBuffId,number>>;
}): Battle {
  if('ai' in options||'difficulty' in options)throw new RangeError('Invalid battle options');
  if(mapId==='A06'&&options.topology===undefined)options={...options,topology:HULAO};
  if(mapId==='A05'&&options.topology===undefined)options={...options,topology:CHIBI};
  if(mapId==='A04'&&options.topology===undefined)options={...options,topology:GUANDU};
  const map = battleMap({mapId,topology:options.topology});
  if(map.id!==mapId)throw new RangeError('Incompatible topology');
  const ids = [...new Set(map.camps.flatMap(c => c.owner ? [c.owner] : []))];
  const ruleRevision='1.8';
  if(options.ruleRevision!==undefined&&options.ruleRevision!==ruleRevision)throw new RangeError('Invalid battle rules');
  if(options.strategyLoadout!==undefined&&(!validStrategyLoadout(options.strategyLoadout)))throw new RangeError('Invalid strategy loadout');
  const policy=policyConfig(ids.length,options.aiStage,options.topology?.pool),cpu=computerOrders(options.strategyLoadout?.length??0);
  const abilities=cityAbilityLayout(map,options.topology?.seed,options.topology?.version);
  const aiIds: FactionId[]=ids.filter(id=>id!=='P');
  const normalizedBuffs=normalizeDailyBuffs(options.playerBuffs);
  const hasPlayerBuffs=Object.keys(normalizedBuffs).length>0;
  const battle:Battle={
    id:options.id,mapId,rulesetId:'tc-v1',ruleRevision,gameMs:0,
    ...(options.aiStage===undefined?{}:{aiStage:options.aiStage}),
    tuningVersion:1,engagementVersion:1,maneuverVersion:1,ambushes:[],
    ...(hasPlayerBuffs?{playerBuffs:normalizedBuffs}:{}),
    strategyVersion:1,strategyStats:emptyStrategyStats(),
    ...(options.topology?{topology:copyTopology(options.topology)}:{}),
    status:'running',hasPlayerDispatch:false,
    camps: map.camps.map(c => ({ ...c, credit: ZERO, mobilizeUntil: 0, bonusBudget: ZERO, feintUntil: 0, ...(abilities.has(c.id)?{ability:abilities.get(c.id)!}:{}),defenseCredit:0,rampartUntil:0, nextShotAtMs: (()=>{const kind=weaponOf({ruleRevision},{...c,ability:abilities.get(c.id)} as Camp);return c.owner&&kind?kind==='fire'?0:weaponInterval(kind,c.tier,{playerBuffs:normalizedBuffs},c.owner):null;})() })),
    factions: ids.map(id => ({tuningVersion:1,id,eliminated:false,
      orders:{
        equipped:[...(id==='P'?(options.strategyLoadout??[]):cpu)],
        readyAt:Object.fromEntries(SELECTABLE_ACTIVE_IDS.map(k=>[k,0])) as Record<ActiveCardId,number>,
      },
      nextAiAtMs: policy.firstAt+Math.max(0,aiIds.indexOf(id))*policy.stagger, lastActionSequence: 0 })), armies: [], nextEntityId: 1, nextEventId: 1, result: null };
  return battle;
}

function triggerAmbushes(b:Battle,events:BattleEvent[]):void {
  if(b.tuningVersion!==1)return;
  for(const z of b.ambushes??[]){
    if(z.triggered||z.untilMs<=b.gameMs)continue;
    let victim:Army|undefined;
    for(const a of b.armies){
      if(a.faction===z.faction||roadId(a.sourceId,a.targetId)!==z.roadId||ambushEntry(a)!==b.gameMs)continue;
      if(!victim||a.remainingCount>victim.remainingCount||a.remainingCount===victim.remainingCount&&a.id<victim.id)victim=a;
    }
    if(!victim)continue;
    z.triggered=true;
    const amount=Math.min(AMBUSH.maximum,Math.ceil(victim.remainingCount*AMBUSH.burstPercent/100));
    victim.remainingCount-=amount;
    if(b.strategyStats&&z.faction==='P')b.strategyStats.ambush+=amount;
    emit(b,events,{type:'army-loss',targetId:victim.id,faction:z.faction,amount,position:armyPosition(victim,b.gameMs),reason:'ambush'});
    if(!victim.remainingCount)b.armies.splice(b.armies.indexOf(victim),1);
  }
}

export const factionOf = (battle: Battle, id: FactionId | null): Faction | undefined => battle.factions.find(f => f.id === id);
function emit(b: Battle, events: BattleEvent[], event: Omit<BattleEvent, 'id' | 'atMs'>): void {
  events.push({ ...event, id: b.nextEventId++, atMs: b.gameMs });
}
function cap(b: Battle, c: Camp, retained=0): void {
  const capacity = campCapacity(c, factionOf(b, c.owner), b);
  c.garrison = Math.min(Math.max(capacity,retained), c.garrison);
  if (c.garrison === capacity) c.credit = ZERO;
}

export function applyBattleAction(b: Battle, action: BattleAction): ActionResult {
  const result=performBattleAction(b,action,false);
  if(result.ok&&action.kind==='card'&&action.faction!=='P'&&action.faction!=='E'&&
     (action.cardId==='feint'||action.cardId==='barrage'||action.cardId==='ambush')){
    const targets=action.cardId==='ambush'?roadEndpoints(b,action.targetId):[action.targetId];
    for(const c of b.camps)if(c.owner&&c.owner!==action.faction&&targets?.includes(c.id)){
      (c.controlHits??={})[action.faction]=b.gameMs;
    }
  }
  return result;
}

/** Use the same targeting, tie-breaks and clipped losses for the preview and the hit. */
export function barrageVictims(b:Battle,target:Camp,faction:FactionId) {
  const victims=[];
  for(const army of b.armies){
    if(army.faction===faction||army.remainingCount<=0)continue;
    const range=distance(armyPosition(army,b.gameMs),target);
    if(range<=BARRAGE.radius)victims.push({army,range,loss:Math.min(BARRAGE.perArmy,army.remainingCount)});
  }
  return victims.sort((a,z)=>a.range-z.range||z.army.remainingCount-a.army.remainingCount||a.army.id.localeCompare(z.army.id)).slice(0,BARRAGE.armies);
}

export function recallGuardMs(b:Battle,a:Army,home:Camp):number{
  const rush=b.strategyVersion===1&&a.faction==='P'&&recalledFromMarch(b,a,home,factionOf(b,'P')!);
  return RECALL.guardMs+(rush?COMBO_RULES.return.extendMs:0);
}

/** Preview and commitment use the same capacity and immediate reinforcements. */
export function reinforcementPlan(b:Battle,actor:Faction,target:Camp,card:'mobilize'|'supply'){
  const capacity=campCapacity(target,actor,b),combos=actor.id==='P'&&b.strategyVersion===1;
  const musterCombo=combos&&(card==='supply'?target.mobilizeUntil>b.gameMs:
    target.comboTag?.card==='supply'&&b.gameMs-target.comboTag.atMs<COMBO_WINDOW_MS);
  const fortressCombo=combos&&card==='supply'&&(target.rampartUntil??0)>b.gameMs;
  const limit=card==='mobilize'||musterCombo?mobilizeCapacity(capacity):capacity;
  const extra=musterCombo?COMBO_RULES.muster.extraTroops:fortressCombo?COMBO_RULES.fortress.extraTroops:0;
  const added=Math.min(Math.max(0,limit-target.garrison),(card==='supply'?SUPPLY_CAP:0)+extra);
  const extensionMs=musterCombo?COMBO_RULES.muster.extendMs:0;
  return {limit,added,musterCombo,fortressCombo,extensionMs};
}

function performBattleAction(b:Battle,action:BattleAction,automaticRelay:boolean):ActionResult {
  const fail = (reason: string): ActionResult => ({ ok: false, reason, events: [] });
  const actor = factionOf(b, action.faction);
  if(!['dispatch','upgrade','card','cancel-relay'].includes(action.kind)||(action.kind==='card'&&!['mobilize','supply','feint','barrage','rampart','recall','ambush','defection','surrender','breach'].includes(action.cardId)))return fail('未知操作');
  if (b.status !== 'running' || !actor || actor.eliminated) return fail('当前不能行动');
  if (!Number.isSafeInteger(action.sequence) || action.sequence <= actor.lastActionSequence) return fail('重复或无效操作');
  if(action.kind==='card'&&(action.cardId==='recall'||action.cardId==='ambush'||action.cardId==='defection')){
    if(b.maneuverVersion!==1||!orderReady(b,actor,action.cardId))return fail('策略未上阵或尚在冷却');
    if(action.cardId==='recall'){
      const reason=recallReason(b,action.targetId,actor.id);if(reason)return fail(reason);
      const a=b.armies.find(a=>a.id===action.targetId)!;
      const rushRecall=actor.id==='P'&&!!a.charging;
      delete a.suppliedAgainst;delete a.rushedAgainst;delete a.targetChanged;
      recallArmy(b,a);
      consumeOrder(b,actor,action.cardId);
      if(rushRecall&&actor.orders){
        const refund=COMBO_RULES.return.refundMs;
        actor.orders.readyAt.recall=Math.max(b.gameMs,actor.orders.readyAt.recall-refund);
      }
      actor.lastActionSequence=action.sequence;const events:BattleEvent[]=[];
      emit(b,events,{type:'card',...(rushRecall?{sourceId:action.targetId,targetId:a.targetId,combo:'return' as const}:{targetId:action.targetId}),faction:actor.id,reason:action.cardId});
      triggerAmbushes(b,events);return {ok:true,events};
    }else if(action.cardId==='defection'){
      const reason=defectionReason(b,action.targetId,actor.id);if(reason)return fail(reason);
      const enemy=b.armies.find(a=>a.id===action.targetId)!;
      const pos=armyPosition(enemy,b.gameMs);
      const rId=roadId(enemy.sourceId,enemy.targetId);
      const mutinyCombo=actor.id==='P'&&b.strategyVersion===1&&(b.ambushes??[]).some(z=>z.faction==='P'&&z.roadId===rId&&z.untilMs>b.gameMs&&b.gameMs<=z.untilMs-AMBUSH.durationMs+COMBO_RULES.mutiny.windowMs);
      const pct=DEFECTION.percent+(mutinyCombo?COMBO_RULES.mutiny.extraPercent:0);
      const capMax=DEFECTION.maximum+(mutinyCombo?COMBO_RULES.mutiny.extraMax:0);
      const converted=Math.min(enemy.remainingCount,Math.max(1,Math.min(capMax,Math.ceil(enemy.remainingCount*pct/100))));
      enemy.remainingCount-=converted;
      const source=b.camps.find(c=>c.id===enemy.targetId)!;
      const dest=b.camps.find(c=>c.id===enemy.sourceId)!;
      const speed=movementSpeed(b,source,actor,false,dest.id);
      const rebel:Army={
        id:`A${b.nextEntityId++}`,faction:actor.id,sourceId:source.id,targetId:dest.id,troopType:enemy.troopType,
        initialCount:converted,remainingCount:converted,from:{x:source.x,y:source.y},to:{x:dest.x,y:dest.y},
        departedAtMs:b.gameMs,arrivalAtMs:b.gameMs+1,speed,inspired:false,defected:true,
        volleyCheckAtMs:null,volleyState:null,volleySkipReason:null,
      };
      planMovement(b,rebel,pos,false);
      if(enemy.remainingCount<=0)b.armies.splice(b.armies.indexOf(enemy),1);
      b.armies.push(rebel);
      consumeOrder(b,actor,action.cardId);actor.lastActionSequence=action.sequence;const events:BattleEvent[]=[];
      emit(b,events,{type:'army-loss',targetId:enemy.id,faction:actor.id,amount:converted,position:pos,reason:'defection'});
      emit(b,events,{type:'card',targetId:rebel.id,faction:actor.id,amount:converted,position:pos,reason:action.cardId,...(mutinyCombo?{combo:'mutiny' as const}:{})});
      triggerAmbushes(b,events);return {ok:true,events};
    }
    else {if(!roadEndpoints(b,action.targetId))return fail('请选择两城之间的道路');placeAmbush(b,action.targetId,actor.id);}
    consumeOrder(b,actor,action.cardId);actor.lastActionSequence=action.sequence;const events:BattleEvent[]=[];
    emit(b,events,{type:'card',targetId:action.targetId,faction:actor.id,reason:action.cardId});triggerAmbushes(b,events);return {ok:true,events};
  }
  const target = b.camps.find(c => c.id === action.targetId);
  if (!target) return fail('目标不存在');
  const events: BattleEvent[] = [];
  if(action.kind==='cancel-relay'){
    if(actor.id!=='P'||!b.armies.some(a=>a.faction==='P'&&a.relayTargetId&&(a.sourceId===target.id||a.targetId===target.id)))return fail('此城没有待执行续派');
    for(const a of b.armies)if(a.faction==='P'&&(a.sourceId===target.id||a.targetId===target.id))delete a.relayTargetId;
    actor.lastActionSequence=action.sequence;return {ok:true,events};
  }
  if (action.kind === 'dispatch') {
    const source = b.camps.find(c => c.id === action.sourceId);
    if (!source || source.owner !== actor.id || source === target) return fail('请选择另一座营地');
    const count = Math.floor(source.garrison / 2);
    if (count < 1) return fail('至少需要 2 兵');
    const forceDirect=automaticRelay||action.relayTargetId!==undefined||!!action.directOnly;
    const route=dispatchRoute(b,source,target,actor,!!action.march,forceDirect,action.viaId);
    if(!route)return fail('没有可通行的道路，请先占领沿途营地');
    if(action.march&&(!orderReady(b,actor,'march')||!route.canMarch))return fail('本次无法急行，请换条路线');
    if(action.relayTargetId!==undefined){
      const end=b.camps.find(c=>c.id===action.relayTargetId);
      if(actor.id!=='P'||target.owner!=='P'||!end||end===source||end===target||!connected(b,target.id,end.id))return fail('续派须经相邻己城，再到另一座相邻城');
      if(b.armies.some(a=>a.relayTargetId&&a.targetId===target.id))return fail('中转城已有续派，请先取消');
    }
    const first=route.stops[1]!;
    const speed=movementSpeed(b,source,actor,action.march,first.id);
    const army=planDeparture(b,source,first,actor,count,speed,travelTime(source,first,speed),!!action.march);
    if(route.stops.length>2)army.route={ids:route.stops.map(c=>c.id),index:0,startedAtMs:b.gameMs};
    b.nextEntityId++;
    // A successful manual departure supersedes queued orders involving this city.
    if(!automaticRelay)for(const a of b.armies)if(a.faction===actor.id&&(a.sourceId===source.id||a.targetId===source.id))delete a.relayTargetId;
    if(action.relayTargetId)army.relayTargetId=action.relayTargetId;
    source.garrison -= count;
    b.armies.push(army);
    if (action.march) consumeOrder(b,actor,'march');
    if (actor.id === 'P') { b.hasPlayerDispatch = true; }
    emit(b, events, { type: 'dispatch', sourceId: source.id, targetId: first.id, faction: actor.id, amount: count, reason:action.march?'march':'normal',...(army.inspired?{ability:'drum' as const}:{}) });
  } else if (action.kind === 'upgrade') {
    if (target.owner !== actor.id || target.tier === 3) return fail('该营地不能升级');
    const cost = upgradeRule(b,target,actor);
    if (target.garrison < cost.threshold) return fail(`驻军达到 ${cost.threshold} 才能升级`);
    target.garrison -= cost.cost;
    target.tier = target.tier === 1 ? 2 : 3;
    if(actor.id!=='P')actor.aiLastUpgradeAt=b.gameMs;
    emit(b, events, { type: 'upgrade', targetId: target.id, faction: actor.id, amount: cost.cost });
  } else {
    if (!orderReady(b,actor,action.cardId)) return fail('该策略正在冷却或未携带');
    const before=target.garrison;
    if(action.cardId==='barrage'){
      if(!target.owner||target.owner===actor.id)return fail('请选择敌方营地');
      const source=b.camps.filter(c=>c.owner===actor.id&&c.garrison>0&&c.feintUntil<=b.gameMs&&connected(b,c.id,target.id)).sort((a,z)=>distance(a,target)-distance(z,target)||a.id.localeCompare(z.id))[0];
      if(!source)return fail('需要一座有驻军、未受压制的相邻己城接应');
      const victims=barrageVictims(b,target,actor.id);
      if(!target.garrison&&!victims.length)return fail('此处已无敌兵');
      const burningCombo=actor.id==='P'&&b.strategyVersion===1&&playerFireAt(target,b.gameMs)&&target.feintUntil>b.gameMs;
      const ruinCombo=actor.id==='P'&&b.strategyVersion===1&&target.comboTag?.card==='breach'&&b.gameMs-target.comboTag.atMs<COMBO_WINDOW_MS;
      const ambushRoads=actor.id==='P'&&b.strategyVersion===1?(b.ambushes??[]).filter(z=>z.faction==='P'&&z.untilMs>b.gameMs&&(roadEndpoints(b,z.roadId)?.includes(target.id))):[];
      const ambushArmies=ambushRoads.length?b.armies.filter(a=>a.faction!==actor.id&&a.remainingCount>0&&ambushRoads.some(z=>z.roadId===roadId(a.sourceId,a.targetId))):[];
      const baseLoss=barrageLoss(b,target.garrison);
      const extraBurn=burningCombo?Math.min(target.garrison-baseLoss,COMBO_RULES.firestorm.extraDamage):0;
      const extraRuin=ruinCombo?Math.min(target.garrison-baseLoss-extraBurn,COMBO_RULES.ruin.extraDamage):0;
      const loss=baseLoss+extraBurn+extraRuin;target.garrison-=loss;
      if(burningCombo)target.feintUntil+=COMBO_RULES.firestorm.extendMs;
      if(ruinCombo)delete target.comboTag;
      if(actor.id==='P'&&b.strategyVersion===1)target.barrageUntil=b.gameMs+COMBO_WINDOW_MS;
      const ambushBonus=ambushArmies.length?COMBO_RULES.cutoff.extraDamage:0;
      if(b.strategyStats&&actor.id==='P')b.strategyStats.barrage+=loss+victims.reduce((sum,v)=>sum+v.loss,0);
      if(loss)emit(b,events,{type:'garrison-loss',targetId:target.id,amount:loss,reason:'barrage'});
      const hitIds=new Set<string>();
      for(const {army:a,loss:damage} of victims){
        const total=Math.min(a.remainingCount,damage+(ambushArmies.includes(a)?ambushBonus:0));
        a.remainingCount-=total;hitIds.add(a.id);
        emit(b,events,{type:'army-loss',targetId:a.id,amount:total,position:armyPosition(a,b.gameMs),reason:'barrage'});
      }
      for(const a of ambushArmies){
        if(hitIds.has(a.id)||a.remainingCount<=0)continue;
        const total=Math.min(a.remainingCount,ambushBonus);
        a.remainingCount-=total;
        emit(b,events,{type:'army-loss',targetId:a.id,amount:total,position:armyPosition(a,b.gameMs),reason:'barrage'});
      }
      b.armies=b.armies.filter(a=>a.remainingCount>0);consumeOrder(b,actor,action.cardId);
      const combo=burningCombo?'firestorm' as const:ruinCombo?'ruin' as const:ambushArmies.length?'cutoff' as const:undefined;
      emit(b,events,{type:'card',sourceId:source.id,targetId:target.id,faction:actor.id,reason:action.cardId,amount:loss,...(combo?{combo}:{})});
      if(actor.id==='P'&&!combo)fireLoss(target,events[events.length-1]!,'arrows');
      actor.lastActionSequence=action.sequence;return {ok:true,events};
    }else if(action.cardId==='surrender'){
      if(!target.owner||target.owner===actor.id)return fail('请选择敌方营地');
      if((target.surrenderUntil??0)>b.gameMs&&target.surrenderFaction===actor.id)return fail('该城已挂招降标记');
      target.surrenderUntil=b.gameMs+SURRENDER.durationMs;
      target.surrenderFaction=actor.id;
      const instant=target.garrison>0?Math.min(target.garrison,Math.min(SURRENDER.instantMax,Math.max(SURRENDER.instantMin,Math.ceil(target.garrison*SURRENDER.instantPercent/100)))):0;
      if(instant){target.garrison-=instant;emit(b,events,{type:'garrison-loss',targetId:target.id,amount:instant,reason:'surrender'});}
      consumeOrder(b,actor,action.cardId);
      emit(b,events,{type:'card',targetId:target.id,faction:actor.id,reason:action.cardId,amount:instant});
      actor.lastActionSequence=action.sequence;return {ok:true,events};
    }else if(action.cardId==='breach'){
      if(!target.owner||target.owner===actor.id)return fail('请选择敌方营地');
      if(target.tier<=1)return fail('仅可对2级或3级敌城施放');
      target.tier=target.tier===3?2:1;
      const newCap=campCapacity(target,factionOf(b,target.owner),b);
      const dispersed=Math.max(0,target.garrison-newCap);
      if(dispersed){target.garrison=newCap;target.credit=ZERO;emit(b,events,{type:'garrison-loss',targetId:target.id,amount:dispersed,reason:'breach'});}
      if(actor.id==='P'&&b.strategyVersion===1)target.comboTag={card:'breach',atMs:b.gameMs};
      consumeOrder(b,actor,action.cardId);
      emit(b,events,{type:'card',targetId:target.id,faction:actor.id,reason:action.cardId,amount:dispersed});
      actor.lastActionSequence=action.sequence;return {ok:true,events};
    }else if(action.cardId==='rampart'){
      if(target.owner!==actor.id)return fail('请选择己方营地');
      if(target.feintUntil>b.gameMs)return fail('受到火攻时，无法施放铁壁');
      if((target.rampartUntil??0)>b.gameMs)return fail('铁壁仍在生效');
      const fortressCombo=actor.id==='P'&&b.strategyVersion===1&&target.comboTag?.card==='supply'&&b.gameMs-target.comboTag.atMs<COMBO_WINDOW_MS;
      const bulwarkRecallCombo=!fortressCombo&&actor.id==='P'&&b.strategyVersion===1&&(target.recallUntil??0)>b.gameMs;
      target.rampartUntil=b.gameMs+RAMPART.durationMs+(fortressCombo?COMBO_RULES.fortress.extendMs:bulwarkRecallCombo?COMBO_RULES.bulwark.extendMs:0);
      if(fortressCombo||bulwarkRecallCombo){
        const capMax=campCapacity(target,actor,b);
        const extra=fortressCombo?COMBO_RULES.fortress.extraTroops:COMBO_RULES.bulwark.extraTroops;
        target.garrison=Math.min(capMax,target.garrison+extra);
        if(fortressCombo)delete target.comboTag;
        consumeOrder(b,actor,action.cardId);
        emit(b,events,{type:'card',targetId:target.id,faction:actor.id,reason:action.cardId,amount:target.garrison-before,combo:fortressCombo?'fortress':'bulwark'});
        actor.lastActionSequence=action.sequence;return {ok:true,events};
      }
    }else if (action.cardId === 'feint') {
      if (!target.owner || target.owner === actor.id) return fail('请选择敌方营地');
      if(b.mapId==='A05'){
        if(b.fireWarnings){
          b.fireWarnings=b.fireWarnings.filter(w=>w.targetId!==target.id);
          if(!b.fireWarnings.length)delete b.fireWarnings;
        }
        for(const ship of spreadTargets(b,target)){
          (b.fireWarnings??=[]).push({sourceId:target.id,targetId:ship.id,owner:target.owner,
            faction:actor.id,atMs:b.gameMs+SPREAD.delayMs});
        }
      }
      ignite(b,target,actor.id,FEINT.durationMs);
    } else if(action.cardId==='mobilize'||action.cardId==='supply'){
      if (target.owner !== actor.id) return fail('请选择己方营地');
      const {limit,added,musterCombo,fortressCombo,extensionMs}=reinforcementPlan(b,actor,target,action.cardId);
      if (target.garrison>=limit) return fail('该营地已满');
      if (action.cardId==='mobilize'&&target.feintUntil>b.gameMs) return fail('停产期间不能征兵');
      target.garrison+=added;
      if(target.garrison===limit)target.credit=ZERO;
      if (action.cardId === 'supply') {
        if(musterCombo)target.mobilizeUntil+=extensionMs;
        if(fortressCombo)target.rampartUntil=(target.rampartUntil??b.gameMs)+COMBO_RULES.fortress.extendMs;
        if(actor.id==='P'&&!musterCombo&&!fortressCombo)target.comboTag={card:'supply',atMs:b.gameMs};
        else delete target.comboTag;
        if(b.strategyStats&&actor.id==='P')b.strategyStats.supplied+=target.garrison-before;
      }
      else {
        const rule=MOBILIZE;
        target.mobilizeUntil = Math.max(b.gameMs, target.mobilizeUntil) + rule.durationMs + extensionMs;
        target.bonusBudget = add(target.bonusBudget, fraction(rule.budget));
        if(musterCombo)delete target.comboTag;
      }
      consumeOrder(b,actor,action.cardId);
      const combo=musterCombo?'muster' as const:fortressCombo?'fortress' as const:undefined;
      emit(b, events, { type: 'card', targetId: target.id, faction: actor.id, reason: action.cardId, amount:target.garrison-before,...(combo?{combo}:{}) });
      if(action.cardId==='supply'&&actor.id==='P'&&target.garrison>before)markThreats(b,target,'suppliedAgainst',events[events.length-1]!.id);
      actor.lastActionSequence=action.sequence;return {ok:true,events};
    }
    consumeOrder(b,actor,action.cardId);
    emit(b, events, { type: 'card', targetId: target.id, faction: actor.id, reason: action.cardId, amount:target.garrison-before });
  }
  actor.lastActionSequence = action.sequence;
  return { ok: true, events };
}

function ignite(b:Battle,c:Camp,faction:FactionId,duration:number){
  const from=Math.max(b.gameMs,c.feintUntil);
  c.feintUntil=from+duration;
  if(b.strategyVersion===1){
    if(c.mobilizeUntil>b.gameMs)c.mobilizeUntil+=duration;
    if(faction==='P')(c.playerFire??=[]).push(from);
  }
}

function resolveFire(b:Battle,events:BattleEvent[]){
  if(b.status==='finished'){delete b.fireWarnings;return;}
  // Cast order breaks ties. A second source can still take over if the first
  // lost its ship, but never extends a fire that already reached this target.
  b.fireWarnings=b.fireWarnings!.filter(w=>{
    if(!liveLink(b,w))return false;
    if(w.atMs>b.gameMs)return true;
    const c=b.camps.find(c=>c.id===w.targetId)!;
    ignite(b,c,w.faction,SPREAD.durationMs);
    c.spreadUntil=c.feintUntil;
    emit(b,events,{type:'fire-spread',sourceId:w.sourceId,targetId:c.id,faction:w.faction});
    return false;
  });
  if(!b.fireWarnings.length)delete b.fireWarnings;
}

interface ProductionProperties {rate:Fraction;capacity:number}
function nextProduction(b: Battle, c: Camp, properties:ProductionProperties): number {
  let {rate,capacity}=properties;
  if(compare(rate,ZERO)===0)return Infinity;
  if(c.garrison>=capacity)rate=ZERO;
  const bonusRate=c.mobilizeUntil>b.gameMs&&compare(c.bonusBudget,ZERO)>0?RECRUITMENT_RATE:ZERO;
  if(c.garrison>=mobilizeCapacity(capacity))return Infinity;
  const total=add(rate,bonusRate);
  if(compare(total,ZERO)===0)return Infinity;
  const missing=subtract(ONE,c.credit);
  const bonus=minimum(c.bonusBudget,multiply(divide(missing,total),bonusRate));
  if(compare(rate,ZERO)===0&&compare(bonus,missing)<0)return Infinity;
  const seconds=compare(rate,ZERO)===0?divide(missing,bonusRate):divide(subtract(missing,bonus),rate);
  return b.gameMs+Math.max(1,ceil(multiply(seconds,fraction(1000))));
}

function produce(b: Battle, toMs: number, events: BattleEvent[],properties:(c:Camp)=>ProductionProperties): void {
  const dt = fraction(toMs - b.gameMs, 1000);
  for (const c of b.camps) {
    // Burn ticks are aligned to whole seconds of each cast, even after chained fire.
    const fireStart=c.playerFire?.[0];
    if(b.strategyStats&&fireStart!==undefined&&toMs>fireStart)
      b.strategyStats.fireMs+=toMs-Math.max(fireStart,b.gameMs);
    const {rate,capacity}=properties(c);
    const limit=c.mobilizeUntil>b.gameMs?mobilizeCapacity(capacity):capacity;
    if(c.garrison>=limit){c.credit=ZERO;continue;}
    if(compare(rate,ZERO)===0)continue;
    const natural=c.garrison<capacity?multiply(rate,dt):ZERO;
    const bonus=c.mobilizeUntil>b.gameMs?minimum(multiply(RECRUITMENT_RATE,dt),c.bonusBudget):ZERO;
    const budget=c.bonusBudget;
    c.bonusBudget=subtract(budget,bonus);
    // A fractional bonus can span many frames. Count completed units, not production ticks.
    if(b.strategyStats&&c.owner==='P'&&bonus!==ZERO)b.strategyStats.recruits+=ceil(budget)-ceil(c.bonusBudget);
    c.credit=add(c.credit,add(natural,bonus));
    const count=Math.min(floor(c.credit),limit-c.garrison);
    c.credit=subtract(c.credit,fraction(count));c.garrison+=count;
    if(c.garrison>=limit)c.credit=ZERO;
    if(count)events.push({id:b.nextEventId++,atMs:toMs,type:'production',targetId:c.id,amount:count,...(c.ability==='grain'&&compare(natural,ZERO)>0?{ability:'grain' as const}:{})});
  }
  b.gameMs = toMs;
  for (const c of b.camps) {
    if (c.mobilizeUntil && c.mobilizeUntil <= toMs) { c.mobilizeUntil = 0; c.bonusBudget = ZERO; if(c.garrison>=campCapacity(c,factionOf(b,c.owner),b))c.credit=ZERO; }
    if(c.rampartUntil&&c.rampartUntil<=toMs||c.recallUntil&&c.recallUntil<=toMs){
      if(c.rampartUntil&&c.rampartUntil<=toMs)c.rampartUntil=0;
      if(c.recallUntil&&c.recallUntil<=toMs){delete c.recallUntil;delete c.returnEvent;}
      if(!c.rampartUntil&&!c.recallUntil&&c.ability!=='wood'&&!(b.engagementVersion===1&&c.type==='fort')&&!(c.owner==='P'&&dailyBuffBonus(b.playerBuffs,'guard')>0))c.defenseCredit=0;
    }
    if(c.surrenderUntil&&c.surrenderUntil<=toMs){delete c.surrenderUntil;delete c.surrenderFaction;}
    if(c.barrageUntil&&c.barrageUntil<=toMs){delete c.barrageUntil;}
    // Extensions add whole seconds. Counting back from expiry keeps the original cadence on reload.
    if(b.tuningVersion===1&&c.feintUntil>=toMs&&(c.feintUntil-toMs)%1000===0&&c.garrison>0){
      const amount=Math.min(FEINT.burnPerSecond,c.garrison);
      c.garrison-=amount;
      if(b.strategyStats&&c.playerFire?.[0]!==undefined&&c.playerFire[0]<toMs)b.strategyStats.burned+=amount;
      emit(b,events,{type:'garrison-loss',targetId:c.id,amount,reason:'feint'});
      fireLoss(c,events[events.length-1]!,'burn');
    }
    if(c.playerFire?.[0]!==undefined&&(c.playerFire[0]+FEINT.durationMs<=toMs||c.spreadUntil===toMs&&c.playerFire[0]<toMs)){
      delete c.fireHit;c.playerFire.shift();if(!c.playerFire.length)delete c.playerFire;
    }
    if(c.spreadUntil===toMs)delete c.spreadUntil;
    if (c.feintUntil <= toMs) c.feintUntil = 0;
  }
}

/** Count the actual losses prevented once per damage pool, before ownership changes. */
function resolveCampDamage(b:Battle,c:Camp,raw:number,defenders=c.garrison,pierceGuard=false,pierceWood=false){
  const credit=c.defenseCredit??0;
  const damage=defendedDamage(b,c,raw,defenders,pierceGuard,pierceWood);
  // Replay only the rounding calculation. Keep return protection, innate defence
  // in the comparison, even when the wall was weakened by fire.
  const wall=(c.rampartUntil??0)>b.gameMs;
  const blocked=wall&&defenders>damage
    ?Math.max(0,Math.min(defenders,Math.floor((raw*defenseMultiplier(b,c,false,defenders,true,true,pierceGuard,pierceWood)+credit)/10000))-damage):0;
  if(b.strategyStats&&c.owner==='P'&&defenders>0){
    if(wall||(c.recallUntil??0)>b.gameMs){
      // Wall supersedes return protection. Attribute their combined saving exactly once.
      const without=Math.floor((raw*defenseMultiplier(b,c,false,defenders,true,false,pierceGuard,pierceWood)+credit)/10000);
      b.strategyStats[wall?'blocked':'guarded']+=Math.max(0,Math.min(defenders,without)-damage);
    }
  }
  return {damage,blocked};
}

function arrivals(b: Battle, events: BattleEvent[]): Army[] {
  const due = b.armies.filter(a => a.arrivalAtMs === b.gameMs);
  if (!due.length) return [];
  b.armies = b.armies.filter(a => a.arrivalAtMs !== b.gameMs);
  for(const a of due)if(b.strategyStats&&a.faction==='P'&&a.charging){
    const ordinary=armyRoadSpeed(b,a,factionOf(b,'P')!,false);
    b.strategyStats.marchMs+=Math.max(0,travelTime(a.from,a.to,ordinary)-(a.arrivalAtMs-a.departedAtMs));
  }
  for (const c of b.camps) {
    const incoming = due.filter(a => a.targetId === c.id);
    if (!incoming.length) continue;
    const passing=incoming.filter(a=>passesThrough(a,c));
    if(!passing.length){settleArrivals(b,events,due,c,incoming);continue;}
    // Resolve a simultaneous assault before crossing. A newly lost city blocks the road.
    const stopping=incoming.filter(a=>!passing.includes(a));
    if(stopping.length)settleArrivals(b,events,due,c,stopping);
    if(c.owner!==passing[0]!.faction)settleArrivals(b,events,due,c,passing);
    else for(const a of passing)b.armies.push(nextRoad(b,a,c,factionOf(b,a.faction)!));
  }
  const live = b.factions.filter(f => !f.eliminated);
  const eliminated = live.filter(f => !b.camps.some(c => c.owner === f.id));
  for (const f of eliminated) {
    f.eliminated = true;
    emit(b, events, { type: 'eliminated', faction: f.id });
  }
  b.armies = b.armies.filter(a => !factionOf(b, a.faction)!.eliminated);
  return due;
}

function settleArrivals(b:Battle,events:BattleEvent[],due:Army[],c:Camp,incoming:Army[]):void {
  const oldOwner = c.owner, oldGarrison=c.garrison, attackers = new Map<FactionId, number>();
  let defenders = c.garrison;
  const inspired=new Map<FactionId,number>();
  let returned=0, bulwarkArmy:Army|undefined;
  for (const a of incoming) {
    if(b.strategyVersion===1&&a.faction===oldOwner&&a.maneuver?.returning){
      // Friendly return protects this arrival group too and regroups extra troops. A lost home gives no protection.
      const guard=recallGuardMs(b,a,c);
      c.recallUntil=Math.max(c.recallUntil??0,b.gameMs+guard);
      const regroup=Math.min(RECALL.regroupMax,Math.max(1,Math.ceil(a.remainingCount*RECALL.regroupPercent/100)));
      defenders+=regroup;
      if(a.faction==='P'){
        returned+=a.remainingCount+regroup;
        if(!bulwarkArmy&&(c.rampartUntil??0)>b.gameMs){
          bulwarkArmy=a;
          defenders+=COMBO_RULES.bulwark.extraTroops;
          c.rampartUntil=Math.min(b.gameMs+RAMPART.durationMs+COMBO_RULES.fortress.extendMs+COMBO_RULES.bulwark.extendMs,(c.rampartUntil??b.gameMs)+COMBO_RULES.bulwark.extendMs);
        }
      }
    }
    if(b.strategyStats){
      if(a.faction!=='P'&&a.maneuver&&!a.maneuver.returning&&b.ambushes?.some(z=>z.faction==='P'&&z.roadId===roadId(a.sourceId,a.targetId))){
        b.strategyStats.delayMs+=Math.max(0,a.arrivalAtMs-a.departedAtMs-travelTime(a.from,a.to,a.speed));
      }
    }
    if (a.faction === oldOwner) defenders += a.remainingCount;
    else {attackers.set(a.faction, (attackers.get(a.faction) ?? 0) + a.remainingCount);if(a.inspired)inspired.set(a.faction,(inspired.get(a.faction)??0)+a.remainingCount);}
  }
  const total = [...attackers.values()].reduce((s, n) => s + n, 0);
  const majority = [...attackers].find(([, n]) => n > total - n);
  const strength = majority ? 2 * majority[1] - total : 0;
  const inspiredSurvivors=majority?Math.floor((inspired.get(majority[0])??0)*strength/majority[1]):0;
  const drum=drumBonus(inspiredSurvivors);
  let chargeBonus=0,charged=false,raidCombo=false,flankCombo=false,pierceCombo=false;
  if(b.tuningVersion===1&&majority&&oldOwner){
    const charging=incoming.reduce((n,a)=>n+(a.faction===majority[0]&&a.charging&&!a.maneuver?.returning?a.remainingCount:0),0);
    const survivors=Math.floor(charging*strength/majority[1]);
    charged=survivors>0;
    chargeBonus=chargeDamage(survivors,strength,drum);
    if(charged&&majority[0]==='P'&&b.strategyVersion===1){
      if((playerFireAt(c,b.gameMs)&&c.feintUntil>b.gameMs)||incoming.some(a=>a.faction==='P'&&a.charging&&!a.maneuver?.returning&&playerFireAt(c,a.departedAtMs))){
        chargeBonus+=COMBO_RULES.raid.extraCharge;
        raidCombo=true;
      }
      if(incoming.some(a=>a.faction==='P'&&a.charging&&!a.maneuver?.returning&&(b.ambushes??[]).some(z=>z.faction==='P'&&z.untilMs>b.gameMs&&z.roadId===roadId(a.sourceId,a.targetId)))){
        chargeBonus+=COMBO_RULES.flank.extraCharge;
        flankCombo=true;
      }
      if((c.barrageUntil??0)>b.gameMs){
        chargeBonus+=COMBO_RULES.pierce.extraCharge;
        pierceCombo=true;
      }
    }
  }
  // Only cavalry surviving the simultaneous field clash modifies base impact.
  const cavalry=b.engagementVersion===1&&oldOwner&&majority&&defenders>0?incoming.reduce((n,a)=>
    n+(a.faction===majority[0]&&a.troopType==='cavalry'?a.remainingCount:0),0):0;
  const counterPercent=cavalry?(c.type==='archery'?1:c.type==='fort'?-1:0)*ENGAGEMENT_V1.cavalryPercent:0;
  const counter=majority?Math.trunc(cavalry*strength*counterPercent/(100*majority[1])):0;
  const strikePct=majority?.[0]==='P'&&strength>0?dailyBuffBonus(b.playerBuffs,'strike'):0;
  const strikeBonus=strikePct?Math.floor((strength*strikePct+50)/100):0;
  const decisivePct=oldOwner&&majority&&strength>0?decisiveSiegePercent(b):0;
  const decisiveBonus=Math.floor(strength*decisivePct/100);
  const impactPower=strength+drum+counter+strikeBonus+decisiveBonus;
  const beforeCharge=chargeBonus
    ?Math.floor((impactPower*defenseMultiplier(b,c,(c.rampartUntil??0)>b.gameMs,defenders,true,true,pierceCombo,pierceCombo)+(c.defenseCredit??0))/10000):null;
  const {damage,blocked}=resolveCampDamage(b,c,impactPower+chargeBonus,defenders,pierceCombo,pierceCombo);
  const chargeLoss=beforeCharge===null?0:Math.min(defenders,damage)-Math.min(defenders,beforeCharge);
  if(b.strategyStats&&majority?.[0]==='P')b.strategyStats.charge+=chargeLoss;
  const impact=(chargeBonus?incoming.find(a=>a.faction===majority![0]&&a.charging):null)??incoming.find(a=>majority?a.faction===majority[0]:a.faction!==oldOwner);
  const protection=strength>0&&defenders>0&&!pierceCombo?garrisonProtection(b,c,defenders):undefined;
  const attackCombo=raidCombo?'raid' as const:pierceCombo?'pierce' as const:flankCombo?'flank' as const:undefined;
  const firstArrival=events.length;
  for(const a of incoming)emit(b,events,{
    type:'arrival',arrivalArmyId:a.id,sourceId:a.sourceId,targetId:c.id,faction:a.faction,amount:a.remainingCount,reason:a.faction===oldOwner?'friendly':'enemy',
    ...(a===impact&&majority?{siege:{owner:oldOwner,attackers:strength,defenders,damage}}:{}),
    ...(a===bulwarkArmy?{combo:'bulwark' as const}:{}),
    ...(a===impact?{...(counter?{counterPercent}:{}),...(chargeBonus?{chargeBonus,...(raidCombo?{flaming:true as const}:{})}:{}),defenderLoss:Math.min(defenders,damage),
      ...(attackCombo&&!(majority&&damage>defenders)?{combo:attackCombo}:{}),
      ...(blocked?{rampartBlocked:blocked}:{}),
      ...(protection?{protection}:{}),...(protection==='wood'&&(c.rampartUntil??0)<=b.gameMs?{ability:'wood' as const}:{})}:{}),
  });
  if (majority && damage > defenders) {
    const surrenderActive=oldOwner!==null&&(c.surrenderUntil??0)>b.gameMs&&c.surrenderFaction===majority[0];
    const sweepingCombo=surrenderActive&&majority[0]==='P'&&b.strategyVersion===1&&charged;
    const baseCombo=majority[0]==='P'?captureCombo(b,c,charged):undefined;
    const combo=sweepingCombo?'sweeping' as const:baseCombo??attackCombo;
    const recruited=surrenderActive?Math.min(SURRENDER.maximum,Math.ceil(defenders*SURRENDER.percent/100))+(sweepingCombo?COMBO_RULES.sweeping.extraTroops:0):0;
    // A winning assault must leave a real survivor. Fractional loss never kills
    // the last soldier when the attack's effective damage exceeds the defence.
    delete c.controlHits;
    c.owner = majority[0];
    const spoilsBonus=c.owner==='P'?dailyBuffBonus(b.playerBuffs,'spoils'):0;
    c.garrison = Math.max(1,strength - Math.ceil(defenders*strength/damage))+recruited+spoilsBonus;
    c.credit = ZERO; c.mobilizeUntil = 0; c.bonusBudget = ZERO; c.feintUntil = 0;
    delete c.spreadUntil;delete c.playerFire;delete c.fireHit;delete c.recallUntil;delete c.returnEvent;delete c.comboTag;delete c.surrenderUntil;delete c.surrenderFaction;delete c.barrageUntil;
    if(b.strategyVersion)for(const a of b.armies)if(a.targetId===c.id){
      delete a.suppliedAgainst;delete a.rushedAgainst;
      a.targetChanged=true;
    }
    const weapon=weaponOf(b,c);c.nextShotAtMs=weapon?b.gameMs+(weapon==='fire'?0:weaponInterval(weapon,c.tier,b,c.owner)):null;
    if(weapon==='stone')c.nextSiegeAtMs=b.gameMs+STONE.siegeMs;
    c.defenseCredit=0;c.rampartUntil=0;
    for(const a of [...b.armies,...due])if(a.relayTargetId&&(a.sourceId===c.id||a.targetId===c.id))delete a.relayTargetId;
    const winner=factionOf(b,c.owner),orderRefunds:BattleEvent['orderRefunds']={};
    let refund=winner?rewardCapture(b,winner,oldOwner!==null,orderRefunds):0;
    if(sweepingCombo&&winner?.orders){
      const beforeReady=winner.orders.readyAt.march;
      winner.orders.readyAt.march=Math.max(b.gameMs,beforeReady-COMBO_RULES.sweeping.refundMs);
      const saved=beforeReady-winner.orders.readyAt.march;
      if(saved>0){orderRefunds.march=(orderRefunds.march??0)+saved;refund+=saved;}
    }
    emit(b, events, { type: 'capture', targetId: c.id, faction: c.owner, amount: c.garrison, ...(refund?{cooldownRefundMs:refund,orderRefunds}:{}) });
    if(combo){
      // A burn on this same tick can also complete firestorm. Prefer the capture.
      for(let i=firstArrival-1;i>=0&&events[i]!.atMs===b.gameMs;i--){
        const e=events[i]!;
        if(e.targetId===c.id&&e.combo==='firestorm')delete e.combo;
      }
      events[events.length-1]!.combo=combo;
    }
  } else c.garrison = defenders - damage;
  const beforeCap=c.garrison;cap(b, c, c.owner===oldOwner?oldGarrison:0);
  if(b.strategyVersion&&oldOwner==='P'&&c.owner==='P'){
    heldCity(b,c,incoming,majority?.[0],beforeCap-c.garrison,events);
  }
  if(b.strategyStats&&returned)b.strategyStats.returned+=Math.max(0,returned-(beforeCap-c.garrison));
  if(beforeCap>c.garrison)emit(b,events,{type:'overflow',targetId:c.id,amount:beforeCap-c.garrison});
  if(c.owner===oldOwner&&c.garrison!==oldGarrison)emit(b,events,{type:'garrison-change',targetId:c.id,amount:c.garrison-oldGarrison,reason:'arrival'});
}

// Intersect each immutable movement leg with the circle. Use the original
// endpoints even for partial ticks so frame rate never changes the hit time.
function rangeEntry(a:Army,c:Camp,radius:number,ready:number):number{
  function crossing(from:{x:number;y:number},to:{x:number;y:number},start:number,end:number){
    if(end<ready)return Infinity;
    const x=from.x-c.x,y=from.y-c.y,dx=to.x-from.x,dy=to.y-from.y;
    const len=dx*dx+dy*dy,dot=x*dx+y*dy,d=x*x+y*y-radius*radius;
    if(!len)return d<=0?Math.max(ready,start):Infinity;
    const disc=dot*dot-len*d;
    if(disc<0)return Infinity;
    const root=Math.sqrt(disc),ms=(end-start)/len;
    const at=Math.max(ready,start,Math.ceil(start+(-dot-root)*ms-1e-8));
    return at<=Math.min(end,start+(-dot+root)*ms+1e-8)?at:Infinity;
  }
  if(!a.maneuver)return crossing(armyPosition(a,a.departedAtMs),armyPosition(a,a.arrivalAtMs),a.departedAtMs,a.arrivalAtMs);
  for(const leg of a.maneuver.segments){
    const at=crossing(leg.from,leg.to,leg.atMs,leg.untilMs);
    if(at!==Infinity)return at;
  }
  return Infinity;
}

function nextWeaponEvent(b:Battle,c:Camp):number{
  if(!c.owner||c.nextShotAtMs===null||!weaponOf(b,c))return Infinity;
  if(c.ability==='stone'){
    c.nextSiegeAtMs??=b.gameMs+STONE.siegeMs;
    return Math.min(c.nextShotAtMs,c.nextSiegeAtMs);
  }
  if(c.ability!=='fire')return c.nextShotAtMs;
  if(!c.garrison)return Infinity;
  const ready=Math.max(c.feintUntil,c.nextShotAtMs,b.gameMs+1);
  let next=Infinity;
  for(const a of b.armies)if(a.faction!==c.owner&&a.arrivalAtMs>ready)
    next=Math.min(next,rangeEntry(a,c,FIRE_OIL.radius,ready));
  return next;
}

function canIntercept(b:Battle,c:Camp,a:Army){
  return b.engagementVersion===1&&c.type==='archery'&&c.owner&&c.owner!==a.faction&&c.garrison>0&&
    a.interceptedAt===undefined&&volleyDamage(c.garrison,factionOf(b,c.owner))>0;
}
function towerShots(b: Battle, events: BattleEvent[]): void {
  const armyDamage = new Map<string, number>(), campDamage = new Map<string, number>();
  // Commit the defending salvo alongside other ranged shots. Only the attacked
  // camp may intercept a column, exactly once, even if it is slowed or recalled.
  for(const a of b.armies){
    const c=b.camps.find(c=>c.id===a.targetId)!;
    if(!canIntercept(b,c,a)||c.feintUntil>b.gameMs)continue;
    const position=armyPosition(a,b.gameMs);
    if(distance(c,position)>VOLLEY_RANGE+1e-8)continue;
    const hit=arrowDamage(volleyDamage(c.garrison,factionOf(b,c.owner)),a.troopType==='guard');
    const amount=Math.min(a.remainingCount,hit);
    a.interceptedAt=b.gameMs;armyDamage.set(a.id,amount);
    emit(b,events,{type:'volley',reason:'intercept',amount,faction:c.owner!,sourceId:c.id,targetId:a.id,position});
  }
  const oiled=new Set<Army>(),siege=new Map<Camp,number>();
  for (const c of b.camps) {
    if (!c.owner||c.nextShotAtMs===null) continue;
    const kind=weaponOf(b,c);if(!kind)continue;
    const shot=c.nextShotAtMs<=b.gameMs,bombard=kind==='stone'&&c.nextSiegeAtMs===b.gameMs;
    if(!shot&&!bombard)continue;
    if(shot&&kind!=='fire')c.nextShotAtMs=b.gameMs+weaponInterval(kind,c.tier,b,c.owner);
    if(bombard)c.nextSiegeAtMs=b.gameMs+STONE.siegeMs;
    if (c.garrison < 1 || c.feintUntil > b.gameMs) continue;
    const range=weaponRange(kind);
    const armies = b.armies.filter(a => a.faction !== c.owner && distance(c, armyPosition(a, b.gameMs)) <= range+1e-8);
    armies.sort((a, z) => {
      const ap = a.targetId === c.id, zp = z.targetId === c.id;
      return Number(zp) - Number(ap) || (ap&&kind!=='fire' ? a.arrivalAtMs - z.arrivalAtMs : distance(c, armyPosition(a, b.gameMs)) - distance(c, armyPosition(z, b.gameMs))) || a.id.localeCompare(z.id);
    });
    const primary=armies[0];
    if(!primary){
      if(kind==='fire'||kind==='stone'&&!bombard)continue;
      const target=b.camps.filter(t=>t.owner&&t.owner!==c.owner&&t.garrison>0&&
        (kind==='stone'?connected(b,c.id,t.id):distance(c,t)<=range))
        .sort((a,z)=>distance(c,a)-distance(c,z)||a.id.localeCompare(z.id))[0];
      if(!target)continue;
      const power=kind==='stone'?Math.max(0,Math.min(STONE.siegeDamage,target.garrison-1-(siege.get(target)??0))):weaponDamage(kind,target.garrison);
      if(!power)continue;
      if(kind==='stone')siege.set(target,(siege.get(target)??0)+power);
      else campDamage.set(target.id,(campDamage.get(target.id)??0)+power);
      const protection=kind==='tower'?garrisonProtection(b,target):undefined;
      emit(b,events,{type:'tower-shot',sourceId:c.id,targetId:target.id,faction:c.owner,amount:power,ability:kind,
        position:{x:target.x,y:target.y},...(protection?{protection}:{})});
      continue;
    }
    if(!shot)continue;
    if(kind==='fire')c.nextShotAtMs=b.gameMs+weaponInterval('fire',c.tier,b,c.owner);
    const landing=armyPosition(primary,b.gameMs);
    const victims=kind==='fire'?armies.slice(0,FIRE_OIL.targets):kind==='stone'?
      [primary,...b.armies.filter(a=>a!==primary&&a.faction!==c.owner&&distance(armyPosition(a,b.gameMs),landing)<=STONE.radius)]:[primary];
    for(const victim of victims){
      let power=weaponDamage(kind,kind==='stone'?primary.remainingCount:victim.remainingCount,victim.charging);
      if(kind==='tower')power=arrowDamage(power,victim.troopType==='guard');
      if(kind==='stone'&&victim!==primary)power=Math.floor(power*STONE.splashPercent/100);
      if(kind==='fire')oiled.add(victim);
      armyDamage.set(victim.id,(armyDamage.get(victim.id)??0)+power);
      emit(b,events,{type:'tower-shot',sourceId:c.id,targetId:victim.id,faction:c.owner,amount:power,
        ability:kind,...(victim!==primary?{splash:true as const}:{}),position:armyPosition(victim,b.gameMs)});
    }
  }
  for(const [target,amount] of siege){
    target.garrison-=amount;
    emit(b,events,{type:'garrison-loss',targetId:target.id,amount,reason:'tower-shot',ability:'stone'});
  }
  for(const a of oiled){
    a.oilUntil=b.gameMs+FIRE_OIL.slowMs;
    planMovement(b,a,armyPosition(a,b.gameMs),!!a.maneuver?.returning);
  }
  for (const a of b.armies){const loss=Math.min(a.remainingCount,armyDamage.get(a.id)??0);a.remainingCount-=loss;if(loss)emit(b,events,{type:'army-loss',targetId:a.id,amount:loss,position:armyPosition(a,b.gameMs),reason:a.interceptedAt===b.gameMs?'volley':'tower-shot'});}
  b.armies = b.armies.filter(a => a.remainingCount > 0);
  applyRangedDamage(b,events,campDamage,'tower-shot');
}

function volleys(b: Battle, events: BattleEvent[]): void {
  const damages = new Map<string, number>();
  for (const a of b.armies) {
    if (a.volleyState !== 'pending' || a.volleyCheckAtMs !== b.gameMs) continue;
    const target = b.camps.find(c => c.id === a.targetId)!;
    const damage = volleyDamage(a.remainingCount,factionOf(b,a.faction));
    const reason = target.owner === a.faction ? 'friendly' : target.garrison === 0 ? 'empty' : damage === 0 ? 'zeroDamage' : null;
    a.volleyState = reason ? 'skipped' : 'fired'; a.volleySkipReason = reason;
    if (!reason) damages.set(target.id, (damages.get(target.id) ?? 0) + damage);
    const protection=!reason&&garrisonProtection(b,target)==='wood'?'wood' as const:undefined;
    emit(b, events, { type: reason ? 'volley-skipped' : 'volley', sourceId: a.id, targetId: target.id, faction: a.faction, amount: reason ? 0 : damage, position: armyPosition(a, b.gameMs), ...(reason ? { reason } : {}), ...(protection?{protection}:{}) });
  }
  applyRangedDamage(b,events,damages,'volley');
}

function applyRangedDamage(b:Battle,events:BattleEvent[],damages:Map<string,number>,reason:'tower-shot'|'volley'):void{
  for(const c of b.camps){
    const raw=damages.get(c.id);
    if(!raw)continue;
    const wood=c.garrison>0&&garrisonProtection(b,c)==='wood'&&(c.rampartUntil??0)<=b.gameMs;
    const {damage,blocked}=resolveCampDamage(b,c,raw,c.garrison,reason==='volley'),loss=Math.min(c.garrison,damage);
    c.garrison-=loss;
    if(loss||wood)emit(b,events,{type:'garrison-loss',targetId:c.id,amount:loss,reason,...(wood?{ability:'wood' as const}:{})});
    if(blocked){
      // A completely absorbed salvo has no loss event. Reuse its shot so the
      // event sequence (including IDs) stays identical.
      const receipt=loss?events[events.length-1]:events.find(e=>e.atMs===b.gameMs&&e.targetId===c.id&&e.type===reason);
      if(receipt)receipt.rampartBlocked=blocked;
    }
  }
}

export function battleStats(b: Battle): { faction: FactionId; camps: number; troops: number }[] {
  return b.factions.map(f => ({ faction: f.id, camps: b.camps.filter(c => c.owner === f.id).length,
    troops: b.camps.filter(c => c.owner === f.id).reduce((n, c) => n + c.garrison, 0) + b.armies.filter(a => a.faction === f.id).reduce((n, a) => n + a.remainingCount, 0) }));
}

function terminal(b: Battle, events: BattleEvent[]): void {
  const player = factionOf(b, 'P')!, live = b.factions.filter(f => !f.eliminated);

  if(!player.eliminated&&live.length>1)return;
  b.result={reason:player.eliminated?'eliminated':'last-camp',atMs:b.gameMs,
    independentWinner:live.length===1?live[0]!.id:null,stats:battleStats(b)};
  b.status='finished';
  emit(b,events,{type:'result',reason:b.result.reason,faction:b.result.independentWinner??undefined});
}

export function advanceBattle(b: Battle, toMs: number): BattleEvent[] {
  if (!Number.isSafeInteger(toMs) || toMs < b.gameMs) throw new RangeError('Time must advance in integer milliseconds');
  const events: BattleEvent[] = [];
  if (b.status !== 'running') return events;
  const cached=new Map<Camp,{owner:Faction|undefined;tier:number;suppressed:boolean;decisive:boolean;sources:number;properties:ProductionProperties}>();
  const properties=(c:Camp):ProductionProperties=>{
    const owner=factionOf(b,c.owner),suppressed=c.feintUntil>b.gameMs,decisive=isDecisive(b),old=cached.get(c);
    const sources=depotSources(b,c,b.gameMs);
    if(old&&old.sources===sources&&old.owner===owner&&old.tier===c.tier&&old.suppressed===suppressed&&old.decisive===decisive)return old.properties;
    const value={rate:productionRate(b,c,owner,b.gameMs,sources),capacity:campCapacity(c,owner,b)};cached.set(c,{owner,tier:c.tier,suppressed,decisive,sources,properties:value});return value;
  };
  while (b.gameMs < toMs && b.status === 'running' ) {
    const ambushAt=nextAmbush(b);
    let next = Math.min(toMs, ambushAt, b.fireWarnings?.[0]?.atMs??Infinity);
    if(b.gameMs<DECISIVE_START_MS)next=Math.min(next,DECISIVE_START_MS);
    for (const a of b.armies){
      next = Math.min(next, a.arrivalAtMs, a.volleyState === 'pending' ? a.volleyCheckAtMs! : Infinity);
      const target=b.camps.find(c=>c.id===a.targetId)!;
      if(canIntercept(b,target,a))next=Math.min(next,rangeEntry(a,target,VOLLEY_RANGE,Math.max(b.gameMs+1,target.feintUntil)));
    }
    for(const c of b.camps){
      if(b.tuningVersion===1&&c.feintUntil>b.gameMs)next=Math.min(next,b.gameMs+((c.feintUntil-b.gameMs-1)%1000)+1);
      next = Math.min(next, nextProduction(b, c,properties(c)), nextWeaponEvent(b,c),
      (c.rampartUntil??0)>b.gameMs?c.rampartUntil!:Infinity, c.recallUntil??Infinity, c.surrenderUntil??Infinity, c.barrageUntil??Infinity, c.mobilizeUntil > b.gameMs ? c.mobilizeUntil : Infinity, c.feintUntil > b.gameMs ? c.feintUntil : Infinity);
    }
    if (next <= b.gameMs) throw new Error('Invalid overdue battle event');
    produce(b, next, events,properties);
    if(next===ambushAt)triggerAmbushes(b,events);
    const arrived=arrivals(b, events); towerShots(b, events); volleys(b, events); terminal(b, events);
    if(b.fireWarnings&&(arrived.length||b.fireWarnings[0]?.atMs===next||b.result))resolveFire(b,events);
    // Resolve all simultaneous arrivals and combat first.
    if(b.status==='running')for(const a of arrived){
      if(!a.relayTargetId||a.faction!=='P'||b.camps.find(c=>c.id===a.sourceId)?.owner!=='P'||b.camps.find(c=>c.id===a.targetId)?.owner!=='P')continue;
      const r=performBattleAction(b,{kind:'dispatch',faction:'P',sequence:factionOf(b,'P')!.lastActionSequence+1,sourceId:a.targetId,targetId:a.relayTargetId},true);
      if(r.ok)events.push(...r.events);
    }
  }
  return events;
}
