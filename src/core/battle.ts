import { recallReason, recallArmy, placeAmbush, roadEndpoints, roadId, planMovement, ambushEntry, nextAmbush } from './maneuvers.ts';
import { initBattleBoons, onCampCapturedForBoons } from './boons.ts';
import { decisiveStart, isDecisive, validPace } from './pace.ts';
import { isDailyAffix } from './daily.ts';
import {emptyStrategyStats,HIGHLIGHT_RULES} from './battle-review.ts';
import {captureCombo,COMBO_RULES,COMBO_WINDOW_MS,fireLoss,heldCity,markThreats,playerFireAt} from './strategy-combos.ts';
import {SKIN_IDS,type SkinId} from './cosmetics.ts';
import { ELITE_ORDERS, validAi, policyConfig, type AiPolicy } from './ai-config.ts';
import { bulwarkLayers, cityAbilityLayout, defendedDamage, defenseMultiplier, drumBonus, arrowDamage, STONE, FIRE_OIL, garrisonProtection, weaponDamage, weaponOf, weaponInterval, weaponRange } from './city-abilities.ts';
import { add, ceil, compare, divide, floor, fraction, minimum, multiply, ONE, subtract, ZERO } from './fraction.ts';
import type { Fraction } from './fraction.ts';
import { VOLLEY_RANGE, ENGAGEMENT_V1, BARRAGE, RAMPART, RECALL, FEINT, SUPPLY_CAP, AMBUSH, MILESTONE, barrageLoss, chargeDamage, MOBILIZE, RECRUITMENT_RATE, CAMP_CONFIG, campCapacity, mobilizeCapacity, emptyPassives, depotSources, productionRate, movementSpeed, upgradeRule, passiveMilestone, volleyDamage } from './config.ts';
import { armyPosition, distance, travelTime, volleyOffset } from './geometry.ts';
import { battleMap, connected } from './maps.ts';
import {CHIBI,liveLink,spreadTargets,SPREAD} from './chibi.ts';
import { copyTopology, GUANDU, HULAO } from './topology.ts';
import { consumeOrder, rewardCapture, orderReady, validStrategyLoadout, ALL_ACTIVE_IDS } from './tactics.ts';
import type { ActionResult, ActiveCardId, Army, Battle, BattleAction, BattleEvent, Camp, Faction, FactionId, MapId, PassiveLevels } from './types.ts';

export function createBattle(mapId: MapId, options: { id: string; tuningVersion?:1; strategyVersion?:1; dailyAffix?:Battle['dailyAffix']; strategyLoadout?:ActiveCardId[]; passiveMilestoneVersion?:Battle['passiveMilestoneVersion']; engagementVersion?:Battle['engagementVersion']; ai?: AiPolicy; pace?: Battle['pace']; firstDragCompleted?: boolean; passives?: PassiveLevels; ruleRevision?: Battle['ruleRevision']; topology?: Battle['topology']; skin?: SkinId; boonsEnabled?: boolean; fair?: boolean; rewardsEnabled?: boolean; strategyStars?: Partial<Record<ActiveCardId, number>>; }): Battle {
  if(mapId==='A06'&&options.topology===undefined)options={...options,topology:HULAO};
  if(mapId==='A05'&&options.topology===undefined)options={...options,topology:CHIBI};
  if(mapId==='A04'&&options.topology===undefined)options={...options,topology:GUANDU};
  const map = battleMap({mapId,topology:options.topology});
  if(map.id!==mapId)throw new RangeError('Incompatible topology');
  const ids = [...new Set(map.camps.flatMap(c => c.owner ? [c.owner] : []))];
  const drill=mapId==='L04';
  const ruleRevision='1.8';
  if(options.ruleRevision!==undefined&&options.ruleRevision!==ruleRevision)throw new RangeError('Invalid battle rules');
  const tactical=!map.tutorial||drill;
  if(options.ai!==undefined&&(!options.ai||!validAi(options.ai.version,options.ai.difficulty)||map.tutorial))throw new RangeError('Invalid AI policy');
  if(options.pace!==undefined&&(!validPace(options.pace)||map.tutorial))throw new RangeError('Invalid match pace');
  if(options.engagementVersion!==undefined&&(options.engagementVersion!==1||map.tutorial))throw new RangeError('Invalid engagement rules');
  if(options.passiveMilestoneVersion!==undefined&&(options.passiveMilestoneVersion!==1||map.tutorial))throw new RangeError('Invalid passive milestone rules');
  if(options.tuningVersion!==undefined&&(options.tuningVersion!==1||map.tutorial&&!drill))throw new RangeError('Invalid tuning rules');
  if(options.dailyAffix!==undefined&&(!isDailyAffix(options.dailyAffix)||map.tutorial))throw new RangeError('Invalid daily affix');
  if(options.strategyVersion!==undefined&&(options.strategyVersion!==1||map.tutorial))throw new RangeError('Invalid strategy rules');
  const tuning=tactical?{tuningVersion:1 as const,engagementVersion:1 as const,passiveMilestoneVersion:1 as const}:{};
  if(options.strategyLoadout!==undefined&&(!validStrategyLoadout(options.strategyLoadout)||map.tutorial))throw new RangeError('Invalid strategy loadout');
  const policy=options.ai?policyConfig(options.ai):null;
  const abilities=cityAbilityLayout(map,options.topology?.seed,options.topology?.version);
  const aiIds: FactionId[]=ids.filter(id=>id!=='P');
  const battle:Battle={ ...tuning, id: options.id, mapId, ...(!map.tutorial?{maneuverVersion:1 as const,ambushes:[]}:{}), ...(options.pace?{pace:{...options.pace}}:{}), ...(options.ai?{ai:{...options.ai}}:{}), ...(options.topology?{topology:copyTopology(options.topology)}:{}), rulesetId: 'tc-v1', ruleRevision, gameMs: 0, deadlineMs: map.tutorial ? null : options.pace?.durationMs??240000,
    status: 'running', awaitingFirstDispatch: mapId === 'L01' && !options.firstDragCompleted, hasPlayerDispatch: false,
    camps: map.camps.map(c => ({ ...c, credit: ZERO, mobilizeUntil: 0, bonusBudget: ZERO, feintUntil: 0, ...(abilities.has(c.id)?{ability:abilities.get(c.id)!}:{}),defenseCredit:0,rampartUntil:0, nextShotAtMs: (()=>{const kind=weaponOf({ruleRevision},{...c,ability:abilities.get(c.id)} as Camp);return c.owner&&kind?kind==='fire'?0:weaponInterval(kind,c.tier):null;})() })),
    factions: ids.map(id => ({ ...(tactical?{tuningVersion:1 as const}:{}), id, eliminated: false, rank: null, passives: !map.tutorial && id === 'P' ? { ...options.passives ?? emptyPassives() } : emptyPassives(),
      ...(tactical?{orders:{
        equipped:[...(id==='P'?(options.strategyLoadout??ALL_ACTIVE_IDS):options.ai?.difficulty==='elite'?ELITE_ORDERS:ALL_ACTIVE_IDS)],
        readyAt:{mobilize:0,march:0,supply:0,feint:0,barrage:0,rampart:0,recall:0,ambush:0},
      }}:{}),
      nextAiAtMs: policy?policy.firstAt+Math.max(0,aiIds.indexOf(id))*policy.stagger:8000+Math.max(0,aiIds.indexOf(id))*700, lastActionSequence: 0 })), armies: [], nextEntityId: 1, nextEventId: 1, result: null };
  if(!map.tutorial){
    battle.strategyVersion=1;
    battle.strategyStats=emptyStrategyStats();
  }
  if(options.dailyAffix)battle.dailyAffix=options.dailyAffix;
  if(options.skin&&!map.tutorial&&SKIN_IDS.includes(options.skin))battle.playerSkin=options.skin;
  if(options.boonsEnabled&&!map.tutorial){const boons=initBattleBoons(battle,!!options.fair,options.rewardsEnabled!==undefined?options.rewardsEnabled:!options.fair);if(boons)battle.boons=boons;}
  if(options.strategyStars&&!options.fair&&!map.tutorial)battle.playerStrategyStars={...options.strategyStars};
  if(drill){
    // Use real orders so both the incoming army and the wall survive save/resume.
    const wall=applyBattleAction(battle,{kind:'card',cardId:'rampart',targetId:'L04-E1',faction:'E',sequence:1});
    const raid=applyBattleAction(battle,{kind:'dispatch',sourceId:'L04-E1',targetId:'L04-P1',faction:'E',sequence:2});
    if(!wall.ok||!raid.ok)throw new Error('Invalid drill opening');
    battle.awaitingFirstDispatch=true;
  }
  return battle;
}

export function drillStep(b:Battle):'feint'|'march'|'watch'|null{
  if(b.mapId!=='L04')return null;
  if(b.hasPlayerDispatch)return 'watch';
  return b.camps.some(c=>c.owner==='E'&&c.feintUntil>b.gameMs)?'march':'feint';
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
  const capacity = campCapacity(c, factionOf(b, c.owner));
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

/** Detached until an order commits. Planning must never spend troops, IDs or cooldowns. */
export function planDeparture(b:Battle,source:Camp,target:Camp,actor:Faction,count:number,speed:number,duration:number,charging:boolean):Army {
  const archer = source.type === 'archery';
  const army: Army = { id: `${b.id}:army:${b.nextEntityId}`, faction: actor.id, sourceId: source.id, targetId: target.id,
    troopType: CAMP_CONFIG[source.type].troop, initialCount: count, remainingCount: count, from: { x: source.x, y: source.y }, to: { x: target.x, y: target.y },
    departedAtMs: b.gameMs, arrivalAtMs: b.gameMs + duration, speed,
    inspired:source.ability==='drum'&&source.feintUntil<=b.gameMs,
    ...(b.tuningVersion===1&&charging?{charging:true as const}:{}),
    volleyCheckAtMs: archer ? b.gameMs + volleyOffset(source, target, duration) : null, volleyState: archer ? 'pending' : null, volleySkipReason: null };
  if(b.maneuverVersion===1&&(b.ambushes??[]).some(z=>z.untilMs>b.gameMs&&z.faction!==army.faction&&z.roadId===roadId(source.id,target.id)))planMovement(b,army,armyPosition(army,b.gameMs));
  return army;
}

function performBattleAction(b:Battle,action:BattleAction,automaticRelay:boolean):ActionResult {
  const fail = (reason: string): ActionResult => ({ ok: false, reason, events: [] });
  const actor = factionOf(b, action.faction);
  if(!['dispatch','upgrade','card','cancel-relay'].includes(action.kind)||(action.kind==='card'&&!['mobilize','supply','feint','barrage','rampart','recall','ambush'].includes(action.cardId)))return fail('未知操作');
  if (b.status !== 'running' || !actor || actor.eliminated) return fail('当前不能行动');
  if (!Number.isSafeInteger(action.sequence) || action.sequence <= actor.lastActionSequence) return fail('重复或无效操作');
  if(b.mapId==='L04'&&actor.id==='P'){
    const step=drillStep(b);
    if(step==='feint'&&!(action.kind==='card'&&action.cardId==='feint'))return fail('先用火烧连营压制敌城');
    if(step==='march'&&!(action.kind==='dispatch'&&action.march))return fail('点急行强袭，再从己城拖向敌城');
    if(step==='watch')return fail('急行部队已出发，等待夺城');
  }
  if(action.kind==='card'&&(action.cardId==='recall'||action.cardId==='ambush')){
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
    }
    else {if(!roadEndpoints(b,action.targetId))return fail('请选择两城之间的道路');placeAmbush(b,action.targetId,actor.id);}
    consumeOrder(b,actor,action.cardId);actor.lastActionSequence=action.sequence;const events:BattleEvent[]=[];
    emit(b,events,{type:'card',targetId:action.targetId,faction:actor.id,reason:action.cardId});triggerAmbushes(b,events);return {ok:true,events};
  }
  const target = b.camps.find(c => c.id === action.targetId);
  if (!target) return fail('目标不存在');
  if (b.mapId==='L01' && b.awaitingFirstDispatch && !(action.kind === 'dispatch' && action.faction === 'P' && action.sourceId === 'L01-P1' && action.targetId === 'L01-N1')) return fail('请先拖到提示的营地');
  const events: BattleEvent[] = [];
  if(action.kind==='cancel-relay'){
    if(actor.id!=='P'||!b.armies.some(a=>a.faction==='P'&&a.relayTargetId&&(a.sourceId===target.id||a.targetId===target.id)))return fail('此城没有待执行续派');
    for(const a of b.armies)if(a.faction==='P'&&(a.sourceId===target.id||a.targetId===target.id))delete a.relayTargetId;
    actor.lastActionSequence=action.sequence;return {ok:true,events};
  }
  if (action.kind === 'dispatch') {
    const source = b.camps.find(c => c.id === action.sourceId);
    if (!source || source.owner !== actor.id || source === target) return fail('请选择另一座营地');
    if (!connected(b,source.id,target.id)) return fail('两城没有相连道路，请先占领沿途营地');
    const count = Math.floor(source.garrison / 2);
    if (count < 1) return fail('至少需要 2 兵');
    const speed = movementSpeed(b,source,actor,action.march,target.id);
    const duration = travelTime(source, target, speed);
    if (action.march && (!orderReady(b,actor,'march') || duration >= travelTime(source, target, movementSpeed(b,source,actor,false,target.id)))) return fail('本次无法急行，请换条路线');
    if(action.relayTargetId!==undefined){
      const end=b.camps.find(c=>c.id===action.relayTargetId);
      if(actor.id!=='P'||target.owner!=='P'||!end||end===source||end===target||!connected(b,target.id,end.id))return fail('续派须经相邻己城，再到另一座相邻城');
      if(b.armies.some(a=>a.relayTargetId&&a.targetId===target.id))return fail('中转城已有续派，请先取消');
    }
    const army=planDeparture(b,source,target,actor,count,speed,duration,!!action.march&&!automaticRelay);
    b.nextEntityId++;
    // A successful manual departure supersedes queued orders involving this city.
    if(!automaticRelay)for(const a of b.armies)if(a.faction===actor.id&&(a.sourceId===source.id||a.targetId===source.id))delete a.relayTargetId;
    if(action.relayTargetId)army.relayTargetId=action.relayTargetId;
    source.garrison -= count;
    b.armies.push(army);
    if (action.march) consumeOrder(b,actor,'march');
    if (actor.id === 'P') { b.hasPlayerDispatch = true; b.awaitingFirstDispatch = false; }
    emit(b, events, { type: 'dispatch', sourceId: source.id, targetId: target.id, faction: actor.id, amount: count, reason:action.march?'march':'normal',...(army.inspired?{ability:'drum' as const}:{}) });
  } else if (action.kind === 'upgrade') {
    if (target.owner !== actor.id || target.tier === 3) return fail('该营地不能升级');
    const cost = upgradeRule(b,target,actor);
    if (target.garrison < cost.threshold) return fail(`驻军达到 ${cost.threshold} 才能升级`);
    target.garrison -= cost.cost;
    target.tier = target.tier === 1 ? 2 : 3;
    if(b.ai&&actor.id!=='P')actor.aiLastUpgradeAt=b.gameMs;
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
      const ambushRoads=actor.id==='P'&&b.strategyVersion===1?(b.ambushes??[]).filter(z=>z.faction==='P'&&z.untilMs>b.gameMs&&(roadEndpoints(b,z.roadId)?.includes(target.id))):[];
      const ambushArmies=ambushRoads.length?b.armies.filter(a=>a.faction!==actor.id&&a.remainingCount>0&&ambushRoads.some(z=>z.roadId===roadId(a.sourceId,a.targetId))):[];
      const baseLoss=barrageLoss(b,target.garrison);
      const extraBurn=burningCombo?Math.min(target.garrison-baseLoss,COMBO_RULES.firestorm.extraDamage):0;
      const loss=baseLoss+extraBurn;target.garrison-=loss;
      if(burningCombo)target.feintUntil+=COMBO_RULES.firestorm.extendMs;
      const ambushBonus=ambushArmies.length?COMBO_RULES.cutoff.extraDamage:0;
      if(b.strategyStats&&actor.id==='P')b.strategyStats.barrage+=loss+victims.reduce((sum,v)=>sum+v.loss,0);
      if(actor.id==='P'&&b.deadlineMs!==null&&loss>0&&victims.length>=HIGHLIGHT_RULES.armies){
        const evidence=highlightEvidence(b);
        evidence.barrageArmies=Math.max(evidence.barrageArmies,victims.length);
      }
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
      const combo=burningCombo?'firestorm' as const:ambushArmies.length?'cutoff' as const:undefined;
      emit(b,events,{type:'card',sourceId:source.id,targetId:target.id,faction:actor.id,reason:action.cardId,amount:loss,...(combo?{combo}:{})});
      if(actor.id==='P'&&!combo)fireLoss(target,events[events.length-1]!,'arrows');
      actor.lastActionSequence=action.sequence;return {ok:true,events};
    }else if(action.cardId==='rampart'){
      if(target.owner!==actor.id)return fail('请选择己方营地');
      if(target.feintUntil>b.gameMs)return fail('受到火攻时，无法施放铁壁');
      if((target.rampartUntil??0)>b.gameMs)return fail('铁壁仍在生效');
      const fortressCombo=actor.id==='P'&&b.strategyVersion===1&&target.comboTag?.card==='supply'&&b.gameMs-target.comboTag.atMs<COMBO_WINDOW_MS;
      target.rampartUntil=b.gameMs+RAMPART.durationMs+(fortressCombo?COMBO_RULES.fortress.extendMs:0);
      if(fortressCombo){
        const capMax=campCapacity(target,actor);
        target.garrison=Math.min(capMax,target.garrison+COMBO_RULES.fortress.extraTroops);
        delete target.comboTag;
        consumeOrder(b,actor,action.cardId);
        emit(b,events,{type:'card',targetId:target.id,faction:actor.id,reason:action.cardId,amount:target.garrison-before,combo:'fortress'});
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
    } else {
      if (target.owner !== actor.id) return fail('请选择己方营地');
      const capacity=campCapacity(target,actor);
      const musterCombo=actor.id==='P'&&b.strategyVersion===1&&(
        action.cardId==='supply'&&target.mobilizeUntil>b.gameMs||
        action.cardId==='mobilize'&&target.comboTag?.card==='supply'&&b.gameMs-target.comboTag.atMs<COMBO_WINDOW_MS
      );
      const fortressCombo=actor.id==='P'&&b.strategyVersion===1&&action.cardId==='supply'&&(target.rampartUntil??0)>b.gameMs;
      const room = (action.cardId==='mobilize'||musterCombo?mobilizeCapacity(capacity):capacity) - target.garrison;
      if (room <= 0) return fail('该营地已满');
      if (action.cardId === 'supply') {
        const extra=musterCombo?COMBO_RULES.muster.extraTroops:fortressCombo?COMBO_RULES.fortress.extraTroops:0;
        const limit=musterCombo?mobilizeCapacity(capacity):capacity;
        target.garrison=Math.min(limit,target.garrison+Math.min(SUPPLY_CAP+extra,Math.max(0,limit-target.garrison)));
        if(!musterCombo)cap(b,target);
        if(musterCombo)target.mobilizeUntil+=COMBO_RULES.muster.extendMs;
        if(fortressCombo)target.rampartUntil=(target.rampartUntil??b.gameMs)+COMBO_RULES.fortress.extendMs;
        if(actor.id==='P'&&!musterCombo&&!fortressCombo)target.comboTag={card:'supply',atMs:b.gameMs};
        else delete target.comboTag;
        if(b.strategyStats&&actor.id==='P')b.strategyStats.supplied+=target.garrison-before;
      }
      else {
        if (target.feintUntil > b.gameMs) return fail('停产期间不能征兵');
        const rule=MOBILIZE;
        target.mobilizeUntil = Math.max(b.gameMs, target.mobilizeUntil) + rule.durationMs + (musterCombo?COMBO_RULES.muster.extendMs:0);
        target.bonusBudget = add(target.bonusBudget, fraction(rule.budget));
        if(musterCombo){
          target.garrison=Math.min(mobilizeCapacity(capacity),target.garrison+COMBO_RULES.muster.extraTroops);
          delete target.comboTag;
        }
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
    if (c.mobilizeUntil && c.mobilizeUntil <= toMs) { c.mobilizeUntil = 0; c.bonusBudget = ZERO; if(c.garrison>=campCapacity(c,factionOf(b,c.owner)))c.credit=ZERO; }
    if(c.rampartUntil&&c.rampartUntil<=toMs||c.recallUntil&&c.recallUntil<=toMs){
      if(c.rampartUntil&&c.rampartUntil<=toMs)c.rampartUntil=0;
      if(c.recallUntil&&c.recallUntil<=toMs){delete c.recallUntil;delete c.returnEvent;}
      if(!c.rampartUntil&&!c.recallUntil&&c.ability!=='wood'&&!(b.engagementVersion===1&&c.type==='fort')&&!bulwarkLayers(b,c))c.defenseCredit=0;
    }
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

function highlightEvidence(b:Battle){
  return b.highlights??={blocked:0,barrageArmies:0,diversion:false};
}

/** Count the actual losses prevented once per damage pool, before ownership changes. */
function resolveCampDamage(b:Battle,c:Camp,raw:number,defenders=c.garrison,pierceGuard=false){
  const credit=c.defenseCredit??0;
  const damage=defendedDamage(b,c,raw,defenders,pierceGuard);
  // Replay only the rounding calculation. Keep return protection, innate defence
  // and passives in the comparison, even when the wall was weakened by fire.
  const wall=(c.rampartUntil??0)>b.gameMs;
  const blocked=wall&&defenders>damage
    ?Math.max(0,Math.min(defenders,Math.floor((raw*defenseMultiplier(b,c,false,defenders,true,true,pierceGuard)+credit)/10000))-damage):0;
  if(b.strategyStats&&c.owner==='P'&&defenders>0){
    if(wall||(c.recallUntil??0)>b.gameMs){
      // Wall supersedes return protection. Attribute their combined saving exactly once.
      const without=Math.floor((raw*defenseMultiplier(b,c,false,defenders,true,false,pierceGuard)+credit)/10000);
      b.strategyStats[wall?'blocked':'guarded']+=Math.max(0,Math.min(defenders,without)-damage);
    }
  }
  if(b.deadlineMs!==null&&c.owner==='P'&&defenders>damage&&damage<raw&&
    ((c.rampartUntil??0)>b.gameMs||garrisonProtection(b,c,defenders))){
    // Keep unrelated passive mitigation out of the wall achievement.
    const baseline=bulwarkLayers(b,c)||c.recallUntil?Math.floor((raw*defenseMultiplier(b,c,false,defenders,false,(c.rampartUntil??0)<=b.gameMs)+credit)/10000):raw;
    const prevented=Math.min(defenders,baseline)-damage;
    if(prevented>0)highlightEvidence(b).blocked+=prevented;
  }
  return {damage,blocked};
}

function arrivals(b: Battle, events: BattleEvent[]): Army[] {
  const due = b.armies.filter(a => a.arrivalAtMs === b.gameMs);
  if (!due.length) return [];
  // Sample the same last-city warning before removing any simultaneous arrivals.
  const owned=b.deadlineMs!==null&&due.some(a=>a.faction==='P')?b.camps.filter(c=>c.owner==='P'):[];
  const threatened=owned.length===1&&b.armies.some(a=>a.targetId===owned[0]!.id&&a.faction!=='P'&&
    a.remainingCount>0&&!factionOf(b,a.faction)?.eliminated);
  b.armies = b.armies.filter(a => a.arrivalAtMs !== b.gameMs);
  for (const c of b.camps) {
    const incoming = due.filter(a => a.targetId === c.id);
    if (!incoming.length) continue;
    const oldOwner = c.owner, oldGarrison=c.garrison, attackers = new Map<FactionId, number>();
    let defenders = c.garrison;
    const inspired=new Map<FactionId,number>();
    let returned=0;
    for (const a of incoming) {
      if(b.strategyVersion===1&&a.faction===oldOwner&&a.maneuver?.returning){
        // Friendly return protects this arrival group too. A lost home gives no protection.
        const guard=RECALL.guardMs+(a.faction==='P'&&a.charging?COMBO_RULES.return.extendMs:0);
        c.recallUntil=Math.max(c.recallUntil??0,b.gameMs+guard);
        if(a.faction==='P')returned+=a.remainingCount;
      }
      if(b.strategyStats){
        if(a.faction==='P'&&a.charging){
          const source=b.camps.find(s=>s.id===a.sourceId)!;
          const ordinary=movementSpeed({...b,gameMs:a.departedAtMs},source,factionOf(b,'P')!,false,a.targetId);
          b.strategyStats.marchMs+=Math.max(0,travelTime(a.from,a.to,ordinary)-(a.arrivalAtMs-a.departedAtMs));
        }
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
    let chargeBonus=0,charged=false,raidCombo=false;
    if(b.tuningVersion===1&&majority&&oldOwner){
      const charging=incoming.reduce((n,a)=>n+(a.faction===majority[0]&&a.charging&&!a.maneuver?.returning?a.remainingCount:0),0);
      const survivors=Math.floor(charging*strength/majority[1]);
      charged=survivors>0;
      chargeBonus=chargeDamage(survivors,strength,drum);
      if(charged&&majority[0]==='P'&&b.strategyVersion===1&&playerFireAt(c,b.gameMs)&&c.feintUntil>b.gameMs){
        chargeBonus+=COMBO_RULES.raid.extraCharge;
        raidCombo=true;
      }
    }
    // Only cavalry surviving the simultaneous field clash modifies base impact.
    const cavalry=b.engagementVersion===1&&oldOwner&&majority&&defenders>0?incoming.reduce((n,a)=>
      n+(a.faction===majority[0]&&a.troopType==='cavalry'?a.remainingCount:0),0):0;
    const counterPercent=cavalry?(c.type==='archery'?1:c.type==='fort'?-1:0)*ENGAGEMENT_V1.cavalryPercent:0;
    const counter=majority?Math.trunc(cavalry*strength*counterPercent/(100*majority[1])):0;
    const impactPower=strength+drum+counter;
    const beforeCharge=chargeBonus
      ?Math.floor((impactPower*defenseMultiplier(b,c,(c.rampartUntil??0)>b.gameMs,defenders)+(c.defenseCredit??0))/10000):null;
    const {damage,blocked}=resolveCampDamage(b,c,impactPower+chargeBonus,defenders);
    const chargeLoss=beforeCharge===null?0:Math.min(defenders,damage)-Math.min(defenders,beforeCharge);
    if(b.strategyStats&&majority?.[0]==='P')b.strategyStats.charge+=chargeLoss;
    const impact=(chargeBonus?incoming.find(a=>a.faction===majority![0]&&a.charging):null)??incoming.find(a=>majority?a.faction===majority[0]:a.faction!==oldOwner);
    const protection=strength>0&&defenders>0?garrisonProtection(b,c,defenders):undefined;
    const firstArrival=events.length;
    for(const a of incoming)emit(b,events,{
      type:'arrival',sourceId:a.sourceId,targetId:c.id,faction:a.faction,amount:a.remainingCount,reason:a.faction===oldOwner?'friendly':'enemy',
      ...(a===impact?{...(counter?{counterPercent}:{}),...(chargeBonus?{chargeBonus,...(raidCombo?{flaming:true as const}:{})}:{}),defenderLoss:Math.min(defenders,damage),
        ...(raidCombo&&!(majority&&damage>defenders)?{combo:'raid' as const}:{}),
        ...(blocked?{rampartBlocked:blocked}:{}),
        ...(protection?{protection}:{}),...(protection==='wood'&&(c.rampartUntil??0)<=b.gameMs?{ability:'wood' as const}:{})}:{}),
    });
    if (majority && damage > defenders) {
      const combo=majority[0]==='P'?captureCombo(b,c,charged):undefined;
      if(threatened&&majority[0]==='P'&&oldOwner!==null)highlightEvidence(b).diversion=true;
      // A winning assault must leave a real survivor. Fractional loss never kills
      // the last soldier when the attack's effective damage exceeds the defence.
      delete c.controlHits;
      c.owner = majority[0]; c.garrison = Math.max(1,strength - Math.ceil(defenders*strength/damage));
      if(passiveMilestone(b,factionOf(b,oldOwner),'bulwark'))c.garrison=Math.max(1,c.garrison-MILESTONE.backlash);
      if(passiveMilestone(b,factionOf(b,c.owner),'farming'))c.garrison+=Math.min(MILESTONE.captureTroops,Math.max(0,campCapacity(c,factionOf(b,c.owner))-c.garrison));
      c.credit = ZERO; c.mobilizeUntil = 0; c.bonusBudget = ZERO; c.feintUntil = 0;
      delete c.spreadUntil;delete c.playerFire;delete c.fireHit;delete c.recallUntil;delete c.returnEvent;delete c.comboTag;
      if(b.strategyVersion)for(const a of b.armies)if(a.targetId===c.id){
        delete a.suppliedAgainst;delete a.rushedAgainst;
        a.targetChanged=true;
      }
      const weapon=weaponOf(b,c);c.nextShotAtMs=weapon?b.gameMs+(weapon==='fire'?0:weaponInterval(weapon,c.tier)):null;
      if(weapon==='stone')c.nextSiegeAtMs=b.gameMs+STONE.siegeMs;
      c.defenseCredit=0;c.rampartUntil=0;
      for(const a of [...b.armies,...due])if(a.relayTargetId&&(a.sourceId===c.id||a.targetId===c.id))delete a.relayTargetId;
      const winner=factionOf(b,c.owner),orderRefunds:BattleEvent['orderRefunds']={};
      const refund=winner?rewardCapture(b,winner,oldOwner!==null,orderRefunds):0;
      emit(b, events, { type: 'capture', targetId: c.id, faction: c.owner, amount: c.garrison, ...(refund?{cooldownRefundMs:refund,orderRefunds}:{}) });
      if(combo){
        // A burn on this same tick can also complete firestorm. Prefer the capture.
        for(let i=firstArrival-1;i>=0&&events[i]!.atMs===b.gameMs;i--){
          const e=events[i]!;
          if(e.targetId===c.id&&e.combo==='firestorm')delete e.combo;
        }
        events[events.length-1]!.combo=combo;
      }
      onCampCapturedForBoons(b, c, events);
    } else c.garrison = defenders - damage;
    const beforeCap=c.garrison;cap(b, c, c.owner===oldOwner?oldGarrison:0);
    if(b.strategyVersion&&oldOwner==='P'&&c.owner==='P'){
      heldCity(b,c,incoming,majority?.[0],beforeCap-c.garrison,events);
    }
    if(b.strategyStats&&returned)b.strategyStats.returned+=Math.max(0,returned-(beforeCap-c.garrison));
    if(beforeCap>c.garrison)emit(b,events,{type:'overflow',targetId:c.id,amount:beforeCap-c.garrison});
    if(c.owner===oldOwner&&c.garrison!==oldGarrison)emit(b,events,{type:'garrison-change',targetId:c.id,amount:c.garrison-oldGarrison,reason:'arrival'});
  }
  const live = b.factions.filter(f => !f.eliminated);
  const eliminated = live.filter(f => !b.camps.some(c => c.owner === f.id));
  for (const f of eliminated) {
    f.eliminated = true; f.rank = live.length - eliminated.length + 1;
    emit(b, events, { type: 'eliminated', faction: f.id });
  }
  b.armies = b.armies.filter(a => !factionOf(b, a.faction)!.eliminated);
  return due;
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
    if(shot&&kind!=='fire')c.nextShotAtMs=b.gameMs+weaponInterval(kind,c.tier);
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
    if(kind==='fire')c.nextShotAtMs=b.gameMs+FIRE_OIL.interval;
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

export function battleStats(b: Battle): { faction: FactionId; camps: number; troops: number; rank: number | null }[] {
  return b.factions.map(f => ({ faction: f.id, camps: b.camps.filter(c => c.owner === f.id).length,
    troops: b.camps.filter(c => c.owner === f.id).reduce((n, c) => n + c.garrison, 0) + b.armies.filter(a => a.faction === f.id).reduce((n, a) => n + a.remainingCount, 0), rank: f.rank }));
}

function terminal(b: Battle, events: BattleEvent[]): void {
  const player = factionOf(b, 'P')!, live = b.factions.filter(f => !f.eliminated);
  const deadline = b.deadlineMs !== null && b.gameMs >= b.deadlineMs;
  if (!player.eliminated && live.length > 1 && !deadline) return;
  if (live.length === 1) live[0]!.rank = 1;
  else if (deadline) {
    const stats = battleStats(b).filter(s => live.some(f => f.id === s.faction));
    for (const f of live) {
      const own = stats.find(s => s.faction === f.id)!;
      f.rank = 1 + stats.filter(s => s.camps > own.camps || (s.camps === own.camps && s.troops > own.troops)).length;
    }
  }
  const firsts = b.factions.filter(f => f.rank === 1);
  b.result = { reason: live.length === 1 ? 'last-camp' : deadline ? 'deadline' : 'eliminated', playerRank: player.rank!,
    independentWinner: firsts.length === 1 ? firsts[0]!.id : null, ranks: Object.fromEntries(b.factions.filter(f => f.rank !== null).map(f => [f.id, f.rank])), stats: battleStats(b), atMs: b.gameMs };
  b.status = 'finished';
  emit(b, events, { type: 'result', reason: b.result.reason, ...(b.result.independentWinner?{faction:b.result.independentWinner}:{}), amount:b.result.playerRank });
}

export function advanceBattle(b: Battle, toMs: number): BattleEvent[] {
  if (!Number.isSafeInteger(toMs) || toMs < b.gameMs) throw new RangeError('Time must advance in integer milliseconds');
  const events: BattleEvent[] = [];
  if (b.status !== 'running' || b.awaitingFirstDispatch || b.boons?.pending) return events;
  const cached=new Map<Camp,{owner:Faction|undefined;tier:number;suppressed:boolean;decisive:boolean;sources:number;properties:ProductionProperties}>();
  const properties=(c:Camp):ProductionProperties=>{
    const owner=factionOf(b,c.owner),suppressed=c.feintUntil>b.gameMs,decisive=isDecisive(b),old=cached.get(c);
    const sources=depotSources(b,c,b.gameMs);
    if(old&&old.sources===sources&&old.owner===owner&&old.tier===c.tier&&old.suppressed===suppressed&&old.decisive===decisive)return old.properties;
    const value={rate:productionRate(b,c,owner,b.gameMs,sources),capacity:campCapacity(c,owner)};cached.set(c,{owner,tier:c.tier,suppressed,decisive,sources,properties:value});return value;
  };
  while (b.gameMs < toMs && b.status === 'running' && !b.boons?.pending) {
    const ambushAt=nextAmbush(b);
    let next = Math.min(toMs, ambushAt, b.deadlineMs ?? Infinity,b.fireWarnings?.[0]?.atMs??Infinity);
    const phaseAt=decisiveStart(b);if(phaseAt!==null&&b.gameMs<phaseAt)next=Math.min(next,phaseAt);
    for (const a of b.armies){
      next = Math.min(next, a.arrivalAtMs, a.volleyState === 'pending' ? a.volleyCheckAtMs! : Infinity);
      const target=b.camps.find(c=>c.id===a.targetId)!;
      if(canIntercept(b,target,a))next=Math.min(next,rangeEntry(a,target,VOLLEY_RANGE,Math.max(b.gameMs+1,target.feintUntil)));
    }
    for(const c of b.camps){
      if(b.tuningVersion===1&&c.feintUntil>b.gameMs)next=Math.min(next,b.gameMs+((c.feintUntil-b.gameMs-1)%1000)+1);
      next = Math.min(next, nextProduction(b, c,properties(c)), nextWeaponEvent(b,c),
      (c.rampartUntil??0)>b.gameMs?c.rampartUntil!:Infinity, c.recallUntil??Infinity, c.mobilizeUntil > b.gameMs ? c.mobilizeUntil : Infinity, c.feintUntil > b.gameMs ? c.feintUntil : Infinity);
    }
    if (next <= b.gameMs) throw new Error('Invalid overdue battle event');
    produce(b, next, events,properties);
    if(next===ambushAt)triggerAmbushes(b,events);
    const arrived=arrivals(b, events); towerShots(b, events); volleys(b, events); terminal(b, events);
    if(b.fireWarnings&&(arrived.length||b.fireWarnings[0]?.atMs===next||b.result))resolveFire(b,events);
    // Resolve all simultaneous arrivals and combat first. At a deadline there is no new order.
    if(b.status==='running')for(const a of arrived){
      if(!a.relayTargetId||a.faction!=='P'||b.camps.find(c=>c.id===a.sourceId)?.owner!=='P'||b.camps.find(c=>c.id===a.targetId)?.owner!=='P')continue;
      const r=performBattleAction(b,{kind:'dispatch',faction:'P',sequence:factionOf(b,'P')!.lastActionSequence+1,sourceId:a.targetId,targetId:a.relayTargetId},true);
      if(r.ok)events.push(...r.events);
    }
  }
  return events;
}
