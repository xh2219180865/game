import { recallReason, recallArmy, placeAmbush, roadEndpoints, roadId, planMovement, ambushEntry, nextAmbush } from './maneuvers.ts';
import { decisiveStart, isDecisive, validPace } from './pace.ts';
import { AI_CONFIG, policyConfig, type AiPolicy } from './ai-config.ts';
import { cityAbilityLayout, defendedDamage, drumBonus, FIRE_OIL, garrisonProtection, weaponDamage, weaponOf, weaponInterval, weaponRange } from './city-abilities.ts';
import { add, ceil, compare, divide, floor, fraction, minimum, multiply, ONE, subtract, ZERO } from './fraction.ts';
import type { Fraction } from './fraction.ts';
import { BARRAGE, RAMPART, FEINT, SUPPLY_CAP, AMBUSH, milestones, barrageLoss, barrageSplash, chargeDamage, feintDuration, mobilizeRule, recruitmentRate, CAMP_CONFIG, campCapacity, mobilizeCapacity, emptyInventory, emptyPassives, productionRate, movementSpeed, upgradeRule, passiveMilestone, volleyDamage } from './config.ts';
import { armyPosition, distance, travelTime, volleyOffset } from './geometry.ts';
import { battleMap, connected } from './maps.ts';
import { consumeOrder, rewardCapture, DEFAULT_LOADOUT, orderReady, validLoadout, validStrategyLoadout, ALL_ACTIVE_IDS } from './tactics.ts';
import type { ActionResult, ActiveCardId, ActiveInventory, Army, Battle, BattleAction, BattleEvent, Camp, Faction, FactionId, MapId, PassiveLevels } from './types.ts';

export function createBattle(mapId: MapId, options: { id: string; tuningVersion?:1; strategyLoadout?:ActiveCardId[]; passiveMilestoneVersion?:Battle['passiveMilestoneVersion']; engagementVersion?:Battle['engagementVersion']; ai?: AiPolicy; pace?: Battle['pace']; firstDragCompleted?: boolean; passives?: PassiveLevels; inventory?: ActiveInventory; ruleRevision?: Battle['ruleRevision']; topology?: Battle['topology']; loadout?: [ActiveCardId,ActiveCardId] }): Battle {
  const map = battleMap({mapId,topology:options.topology});
  if(map.id!==mapId||(options.topology&&options.ruleRevision==='1.5'))throw new RangeError('Incompatible topology');
  const ids = [...new Set(map.camps.flatMap(c => c.owner ? [c.owner] : []))];
  const ruleRevision=options.ruleRevision??'1.6';
  if((ruleRevision==='1.7'||ruleRevision==='1.8')&&(map.tutorial||!validLoadout(options.loadout??DEFAULT_LOADOUT)))throw new RangeError('Invalid tactical loadout');
  if(options.ai!==undefined&&(!options.ai||![1,2].includes(options.ai.version)||!Object.hasOwn(AI_CONFIG,options.ai.difficulty)||map.tutorial||ruleRevision!=='1.8'))throw new RangeError('Invalid AI policy');
  if(options.pace!==undefined&&(!validPace(options.pace)||map.tutorial||ruleRevision!=='1.8'))throw new RangeError('Invalid match pace');
  if(options.engagementVersion!==undefined&&(options.engagementVersion!==1||ruleRevision!=='1.8'||map.tutorial))throw new RangeError('Invalid engagement rules');
  if(options.passiveMilestoneVersion!==undefined&&(options.passiveMilestoneVersion!==1||ruleRevision!=='1.8'||map.tutorial))throw new RangeError('Invalid passive milestone rules');
  if(options.tuningVersion!==undefined&&(options.tuningVersion!==1||ruleRevision!=='1.8'||map.tutorial))throw new RangeError('Invalid tuning rules');
  const tuning=options.tuningVersion?{tuningVersion:options.tuningVersion}:{};
  // MD3 includes both earlier combat rules, including for direct simulation callers.
  const engagementVersion=options.engagementVersion??options.tuningVersion;
  const passiveMilestoneVersion=options.passiveMilestoneVersion??options.tuningVersion;
  if(options.strategyLoadout!==undefined&&(!validStrategyLoadout(options.strategyLoadout)||ruleRevision!=='1.8'||map.tutorial))throw new RangeError('Invalid strategy loadout');
  const policy=options.ai?policyConfig(options.ai):null;
  const abilities=ruleRevision==='1.8'?cityAbilityLayout(map,options.topology?.seed,options.topology?.version):null;
  const aiIds: FactionId[]=ids.filter(id=>id!=='P');
  return { ...tuning, id: options.id, mapId, ...(options.strategyLoadout?{maneuverVersion:1 as const,ambushes:[]}:{}), ...(passiveMilestoneVersion?{passiveMilestoneVersion}:{}), ...(engagementVersion?{engagementVersion}:{}), ...(options.pace?{pace:{...options.pace}}:{}), ...(options.ai?{ai:{...options.ai}}:{}), ...(options.topology?{topology:{...options.topology}}:{}), rulesetId: 'tc-v1', ruleRevision, gameMs: 0, deadlineMs: map.tutorial ? null : options.pace?.durationMs??240000,
    status: 'running', awaitingFirstDispatch: mapId === 'L01' && !options.firstDragCompleted, hasPlayerDispatch: false,
    camps: map.camps.map(c => ({ ...c, credit: ZERO, mobilizeUntil: 0, bonusBudget: ZERO, feintUntil: 0, ...(abilities?{ability:abilities.get(c.id)!,defenseCredit:0,rampartUntil:0}:{}), nextShotAtMs: (()=>{const kind=weaponOf({ruleRevision},{...c,...(abilities?{ability:abilities.get(c.id)!}:{})} as Camp);return c.owner&&kind?weaponInterval(kind,c.tier):null;})() })),
    factions: ids.map(id => ({ ...tuning, id, eliminated: false, rank: null, passives: !map.tutorial && id === 'P' ? { ...options.passives ?? emptyPassives() } : emptyPassives(),
      inventory: map.tutorial ? emptyInventory() : id === 'P' ? { ...options.inventory ?? emptyInventory() } : { ...emptyInventory(), supply: 1 },
      ...((ruleRevision==='1.7'||ruleRevision==='1.8')?{orders:{...(options.strategyLoadout?{equipped:[...(id==='P'?options.strategyLoadout:ALL_ACTIVE_IDS)]}:{}),loadout: [...(id==='P'?(options.loadout??DEFAULT_LOADOUT):id==='E1'?['march','feint']:id==='E2'?['mobilize','supply']:['march','supply'])] as [ActiveCardId,ActiveCardId], readyAt:{mobilize:0,march:0,supply:0,feint:0,...(ruleRevision==='1.8'?{barrage:0,rampart:0,...(options.strategyLoadout?{recall:0,ambush:0}:{})}:{})}}}:{}),
      nextAiAtMs: policy?policy.firstAt+Math.max(0,aiIds.indexOf(id))*policy.stagger:ruleRevision==='1.5'?map.aiFirstAt:8000+Math.max(0,aiIds.indexOf(id))*700, lastActionSequence: 0 })), armies: [], nextEntityId: 1, nextEventId: 1, result: null };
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
  return performBattleAction(b,action,false);
}

/** Use the same targeting, tie-breaks and clipped losses for the preview and the hit. */
export function barrageVictims(b:Battle,target:Camp,faction:FactionId) {
  const victims=[];
  for(const army of b.armies){
    if(army.faction===faction||army.remainingCount<=0)continue;
    const range=distance(armyPosition(army,b.gameMs),target);
    if(range<=BARRAGE.radius)victims.push({army,range,loss:Math.min(barrageSplash(b),army.remainingCount)});
  }
  return victims.sort((a,z)=>a.range-z.range||z.army.remainingCount-a.army.remainingCount||a.army.id.localeCompare(z.army.id)).slice(0,BARRAGE.armies);
}

function performBattleAction(b:Battle,action:BattleAction,automaticRelay:boolean):ActionResult {
  const fail = (reason: string): ActionResult => ({ ok: false, reason, events: [] });
  const actor = factionOf(b, action.faction);
  if(!['dispatch','upgrade','card','cancel-relay'].includes(action.kind)||(action.kind==='card'&&!['mobilize','supply','feint',...(b.ruleRevision==='1.8'?['barrage','rampart',...(b.maneuverVersion===1?['recall','ambush']:[])]:[])].includes(action.cardId)))return fail('未知操作');
  if (b.status !== 'running' || !actor || actor.eliminated) return fail('当前不能行动');
  if (!Number.isSafeInteger(action.sequence) || action.sequence <= actor.lastActionSequence) return fail('重复或无效操作');
  if(action.kind==='card'&&(action.cardId==='recall'||action.cardId==='ambush')){
    if(b.maneuverVersion!==1||!orderReady(b,actor,action.cardId))return fail('策略未上阵或尚在冷却');
    if(action.cardId==='recall'){const reason=recallReason(b,action.targetId,actor.id);if(reason)return fail(reason);recallArmy(b,b.armies.find(a=>a.id===action.targetId)!);}
    else {if(!roadEndpoints(b,action.targetId))return fail('请选择两城之间的道路');placeAmbush(b,action.targetId,actor.id);}
    consumeOrder(b,actor,action.cardId);actor.lastActionSequence=action.sequence;const events:BattleEvent[]=[];
    emit(b,events,{type:'card',targetId:action.targetId,faction:actor.id,reason:action.cardId});triggerAmbushes(b,events);return {ok:true,events};
  }
  const target = b.camps.find(c => c.id === action.targetId);
  if (!target) return fail('目标不存在');
  if (b.awaitingFirstDispatch && !(action.kind === 'dispatch' && action.faction === 'P' && action.sourceId === 'L01-P1' && action.targetId === 'L01-N1')) return fail('请先拖到提示的营地');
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
    const speed = movementSpeed(b,source, actor, action.march);
    const duration = travelTime(source, target, speed);
    if (action.march && (!orderReady(b,actor,'march') || duration >= travelTime(source, target, movementSpeed(b,source, actor)))) return fail('本次无法急行，请换条路线');
    if(action.relayTargetId!==undefined){
      const end=b.camps.find(c=>c.id===action.relayTargetId);
      if(b.ruleRevision!=='1.8'||actor.id!=='P'||target.owner!=='P'||!end||end===source||end===target||!connected(b,target.id,end.id))return fail('续派须经相邻己城，再到另一座相邻城');
      if(b.armies.some(a=>a.relayTargetId&&a.targetId===target.id))return fail('中转城已有续派，请先取消');
    }
    const archer = source.type === 'archery';
    const army: Army = { id: `${b.id}:army:${b.nextEntityId++}`, faction: actor.id, sourceId: source.id, targetId: target.id,
      troopType: CAMP_CONFIG[source.type].troop, initialCount: count, remainingCount: count, from: { x: source.x, y: source.y }, to: { x: target.x, y: target.y },
      departedAtMs: b.gameMs, arrivalAtMs: b.gameMs + duration, speed,
      ...(b.ruleRevision==='1.8'?{inspired:source.ability==='drum'&&source.feintUntil<=b.gameMs}:{}),
      ...(b.tuningVersion===1&&action.march&&!automaticRelay?{charging:true as const}:{}),
      volleyCheckAtMs: archer ? b.gameMs + volleyOffset(source, target, duration) : null, volleyState: archer ? 'pending' : null, volleySkipReason: null };
    // A successful manual departure supersedes queued orders involving this city.
    if(!automaticRelay)for(const a of b.armies)if(a.faction===actor.id&&(a.sourceId===source.id||a.targetId===source.id))delete a.relayTargetId;
    if(action.relayTargetId)army.relayTargetId=action.relayTargetId;
    source.garrison -= count;
    b.armies.push(army);
    if(b.maneuverVersion===1&&(b.ambushes??[]).some(z=>z.untilMs>b.gameMs&&z.faction!==army.faction&&z.roadId===roadId(source.id,target.id)))planMovement(b,army,armyPosition(army,b.gameMs));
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
    if (!orderReady(b,actor,action.cardId)) return fail((b.ruleRevision==='1.7'||b.ruleRevision==='1.8')?'该策略正在冷却或未携带':'库存不足');
    const before=target.garrison;
    if(action.cardId==='barrage'){
      if(!target.owner||target.owner===actor.id)return fail('请选择敌方营地');
      const source=b.camps.filter(c=>c.owner===actor.id&&c.garrison>0&&c.feintUntil<=b.gameMs&&connected(b,c.id,target.id)).sort((a,z)=>distance(a,target)-distance(z,target)||a.id.localeCompare(z.id))[0];
      if(!source)return fail('需要一座有驻军、未受压制的相邻己城接应');
      const victims=barrageVictims(b,target,actor.id);
      if(!target.garrison&&!victims.length)return fail('此处已无敌兵');
      const loss=barrageLoss(b,target.garrison);target.garrison-=loss;
      if(loss)emit(b,events,{type:'garrison-loss',targetId:target.id,amount:loss,reason:'barrage'});
      for(const {army:a,loss:damage} of victims){a.remainingCount-=damage;emit(b,events,{type:'army-loss',targetId:a.id,amount:damage,position:armyPosition(a,b.gameMs),reason:'barrage'});}
      b.armies=b.armies.filter(a=>a.remainingCount>0);consumeOrder(b,actor,action.cardId);
      emit(b,events,{type:'card',sourceId:source.id,targetId:target.id,faction:actor.id,reason:action.cardId,amount:loss});
      actor.lastActionSequence=action.sequence;return {ok:true,events};
    }else if(action.cardId==='rampart'){
      if(target.owner!==actor.id)return fail('请选择己方营地');
      if(target.feintUntil>b.gameMs)return fail('受到火攻时，无法施放铁壁');
      if((target.rampartUntil??0)>b.gameMs)return fail('铁壁仍在生效');
      target.rampartUntil=b.gameMs+RAMPART.durationMs;
    }else if (action.cardId === 'feint') {
      if (!target.owner || target.owner === actor.id) return fail('请选择敌方营地');
      target.feintUntil = Math.max(b.gameMs, target.feintUntil) + feintDuration(b);
    } else {
      if (target.owner !== actor.id) return fail('请选择己方营地');
      const capacity=campCapacity(target,actor);
      const room = (b.ruleRevision==='1.8'&&action.cardId==='mobilize'?mobilizeCapacity(capacity):capacity) - target.garrison;
      if (room <= 0) return fail('该营地已满');
      if (action.cardId === 'supply') { target.garrison += Math.min(SUPPLY_CAP[b.ruleRevision], room); cap(b, target); }
      else {
        if (target.feintUntil > b.gameMs) return fail('停产期间不能征兵');
        const rule=mobilizeRule(b);
        target.mobilizeUntil = Math.max(b.gameMs, target.mobilizeUntil) + rule.durationMs;
        target.bonusBudget = add(target.bonusBudget, fraction(rule.budget));
      }
    }
    consumeOrder(b,actor,action.cardId);
    emit(b, events, { type: 'card', targetId: target.id, faction: actor.id, reason: action.cardId, amount:target.garrison-before });
  }
  actor.lastActionSequence = action.sequence;
  return { ok: true, events };
}

interface ProductionProperties {rate:Fraction;capacity:number}
function nextProduction(b: Battle, c: Camp, properties:ProductionProperties): number {
  let {rate,capacity}=properties;
  if(b.ruleRevision==='1.8'){
    if(compare(rate,ZERO)===0)return Infinity;
    if(c.garrison>=capacity)rate=ZERO;
    const bonusRate=c.mobilizeUntil>b.gameMs&&compare(c.bonusBudget,ZERO)>0?recruitmentRate(b,rate):ZERO;
    if(c.garrison>=mobilizeCapacity(capacity))return Infinity;
    const total=add(rate,bonusRate);
    if(compare(total,ZERO)===0)return Infinity;
    const missing=subtract(ONE,c.credit);
    const bonus=minimum(c.bonusBudget,multiply(divide(missing,total),bonusRate));
    if(compare(rate,ZERO)===0&&compare(bonus,missing)<0)return Infinity;
    const seconds=compare(rate,ZERO)===0?divide(missing,bonusRate):divide(subtract(missing,bonus),rate);
    return b.gameMs+Math.max(1,ceil(multiply(seconds,fraction(1000))));
  }
  if (c.garrison >= capacity || compare(rate, ZERO) === 0) return Infinity;
  const missing = subtract(ONE, c.credit);
  const bonusRate=recruitmentRate(b,rate);
  const bonus = c.mobilizeUntil > b.gameMs ? minimum(c.bonusBudget, multiply(divide(missing,add(rate,bonusRate)),bonusRate)) : ZERO;
  return b.gameMs + Math.max(1, ceil(multiply(divide(subtract(missing, bonus), rate), fraction(1000))));
}

function produce(b: Battle, toMs: number, events: BattleEvent[],properties:(c:Camp)=>ProductionProperties): void {
  const dt = fraction(toMs - b.gameMs, 1000);
  for (const c of b.camps) {
    const {rate,capacity}=properties(c);
    if(b.ruleRevision==='1.8'){
      const limit=c.mobilizeUntil>b.gameMs?mobilizeCapacity(capacity):capacity;
      if(c.garrison>=limit){c.credit=ZERO;continue;}
      if(compare(rate,ZERO)===0)continue;
      const natural=c.garrison<capacity?multiply(rate,dt):ZERO;
      const bonus=c.mobilizeUntil>b.gameMs?minimum(multiply(recruitmentRate(b,rate),dt),c.bonusBudget):ZERO;
      c.bonusBudget=subtract(c.bonusBudget,bonus);
      c.credit=add(c.credit,add(natural,bonus));
      const count=Math.min(floor(c.credit),limit-c.garrison);
      c.credit=subtract(c.credit,fraction(count));c.garrison+=count;
      if(c.garrison>=limit)c.credit=ZERO;
      if(count)events.push({id:b.nextEventId++,atMs:toMs,type:'production',targetId:c.id,amount:count,...(c.ability==='grain'&&compare(natural,ZERO)>0?{ability:'grain' as const}:{})});
      continue;
    }
    if (c.garrison >= capacity) { c.credit = ZERO; continue; }
    if(compare(rate,ZERO)===0)continue;
    const natural = multiply(rate, dt);
    const bonus = c.mobilizeUntil > b.gameMs ? minimum(multiply(recruitmentRate(b,rate),dt), c.bonusBudget) : ZERO;
    c.bonusBudget = subtract(c.bonusBudget, bonus);
    c.credit = add(c.credit, add(natural, bonus));
    const count = floor(c.credit);
    c.credit = subtract(c.credit, fraction(count));
    c.garrison += count;
    c.garrison=Math.min(capacity,c.garrison);if(c.garrison===capacity)c.credit=ZERO;
    if (count) events.push({ id: b.nextEventId++, atMs: toMs, type: 'production', targetId: c.id, amount: count });
  }
  b.gameMs = toMs;
  for (const c of b.camps) {
    if (c.mobilizeUntil && c.mobilizeUntil <= toMs) { c.mobilizeUntil = 0; c.bonusBudget = ZERO; if(b.ruleRevision==='1.8'&&c.garrison>=campCapacity(c,factionOf(b,c.owner)))c.credit=ZERO; }
    if(c.rampartUntil&&c.rampartUntil<=toMs){c.rampartUntil=0;if(c.ability!=='wood'&&!(b.engagementVersion===1&&c.type==='fort'))c.defenseCredit=0;}
    // Extensions add whole seconds. Counting back from expiry keeps the original cadence on reload.
    if(b.tuningVersion===1&&c.feintUntil>=toMs&&(c.feintUntil-toMs)%1000===0&&c.garrison>0){
      const amount=Math.min(FEINT.burnPerSecond,c.garrison);
      c.garrison-=amount;
      emit(b,events,{type:'garrison-loss',targetId:c.id,amount,reason:'feint'});
    }
    if (c.feintUntil <= toMs) c.feintUntil = 0;
  }
}

function arrivals(b: Battle, events: BattleEvent[]): Army[] {
  const due = b.armies.filter(a => a.arrivalAtMs === b.gameMs);
  if (!due.length) return [];
  b.armies = b.armies.filter(a => a.arrivalAtMs !== b.gameMs);
  for (const c of b.camps) {
    const incoming = due.filter(a => a.targetId === c.id);
    if (!incoming.length) continue;
    const oldOwner = c.owner, oldGarrison=c.garrison, attackers = new Map<FactionId, number>();
    let defenders = c.garrison;
    const inspired=new Map<FactionId,number>();
    for (const a of incoming) {
      if (a.faction === oldOwner) defenders += a.remainingCount;
      else {attackers.set(a.faction, (attackers.get(a.faction) ?? 0) + a.remainingCount);if(a.inspired)inspired.set(a.faction,(inspired.get(a.faction)??0)+a.remainingCount);}
    }
    const total = [...attackers.values()].reduce((s, n) => s + n, 0);
    const majority = [...attackers].find(([, n]) => n > total - n);
    const strength = majority ? 2 * majority[1] - total : 0;
    const inspiredSurvivors=majority?Math.floor((inspired.get(majority[0])??0)*strength/majority[1]):0;
    const drum=drumBonus(inspiredSurvivors);
    let chargeBonus=0;
    if(b.tuningVersion===1&&majority&&oldOwner){
      const charging=incoming.reduce((n,a)=>n+(a.faction===majority[0]&&a.charging&&!a.maneuver?.returning?a.remainingCount:0),0);
      const survivors=Math.floor(charging*strength/majority[1]);
      chargeBonus=chargeDamage(survivors,strength,drum);
    }
    const damage=defendedDamage(b,c,strength+drum+chargeBonus,defenders);
    const impact=(chargeBonus?incoming.find(a=>a.faction===majority![0]&&a.charging):null)??incoming.find(a=>a.faction!==oldOwner);
    const protection=strength>0&&defenders>0?garrisonProtection(b,c,defenders):undefined;
    for(const a of incoming)emit(b,events,{
      type:'arrival',sourceId:a.sourceId,targetId:c.id,faction:a.faction,amount:a.remainingCount,reason:a.faction===oldOwner?'friendly':'enemy',
      ...(a===impact?{...(chargeBonus?{chargeBonus}:{}),defenderLoss:Math.min(defenders,damage),
        ...(protection?{protection}:{}),...(protection==='wood'&&(c.rampartUntil??0)<=b.gameMs?{ability:'wood' as const}:{})}:{}),
    });
    if (majority && damage > defenders) {
      // A winning assault must leave a real survivor. Fractional loss never kills
      // the last soldier when the attack's effective damage exceeds the defence.
      c.owner = majority[0]; c.garrison = Math.max(1,strength - Math.ceil(defenders*strength/damage));
      if(passiveMilestone(b,factionOf(b,c.owner),'farming'))c.garrison+=Math.min(milestones(b).captureTroops,Math.max(0,campCapacity(c,factionOf(b,c.owner))-c.garrison));
      c.credit = ZERO; c.mobilizeUntil = 0; c.bonusBudget = ZERO; c.feintUntil = 0;
      const weapon=weaponOf(b,c);c.nextShotAtMs=weapon?b.gameMs+weaponInterval(weapon,c.tier):null;
      if(b.ruleRevision==='1.8'){c.defenseCredit=0;c.rampartUntil=0;}
      for(const a of [...b.armies,...due])if(a.relayTargetId&&(a.sourceId===c.id||a.targetId===c.id))delete a.relayTargetId;
      const winner=factionOf(b,c.owner),refund=winner?rewardCapture(b,winner):0;
      emit(b, events, { type: 'capture', targetId: c.id, faction: c.owner, amount: c.garrison, ...(refund?{cooldownRefundMs:refund}:{}) });
    } else c.garrison = defenders - damage;
    const beforeCap=c.garrison;cap(b, c, b.ruleRevision==='1.8'&&c.owner===oldOwner?oldGarrison:0);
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

function towerShots(b: Battle, events: BattleEvent[]): void {
  const armyDamage = new Map<string, number>(), campDamage = new Map<string, number>();
  for (const c of b.camps) {
    if (c.nextShotAtMs !== b.gameMs || !c.owner) continue;
    const kind=weaponOf(b,c);if(!kind)continue;
    c.nextShotAtMs += weaponInterval(kind,c.tier);
    if (c.garrison < 1 || c.feintUntil > b.gameMs) continue;
    const range=weaponRange(kind);
    const armies = b.armies.filter(a => a.faction !== c.owner && distance(c, armyPosition(a, b.gameMs)) <= range);
    armies.sort((a, z) => {
      const ap = a.targetId === c.id, zp = z.targetId === c.id;
      return Number(zp) - Number(ap) || (ap ? a.arrivalAtMs - z.arrivalAtMs : distance(c, armyPosition(a, b.gameMs)) - distance(c, armyPosition(z, b.gameMs))) || a.id.localeCompare(z.id);
    });
    const targetArmy = armies[0];
    const targetCamp = targetArmy || kind==='fire' ? undefined : b.camps.filter(t => t.owner && t.owner !== c.owner && t.garrison > 0 && distance(c, t) <= range)
      .sort((a, z) => distance(c, a) - distance(c, z) || a.id.localeCompare(z.id))[0];
    const target = targetArmy ?? targetCamp;
    if (!target) continue;
    const position=targetArmy?armyPosition(targetArmy,b.gameMs):{x:targetCamp!.x,y:targetCamp!.y};
    const victims=kind==='fire'?armies.filter(a=>distance(armyPosition(a,b.gameMs),position)<=FIRE_OIL.radius).slice(0,FIRE_OIL.targets):[target];
    const power=weaponDamage(kind,c.tier);
    const protection=targetCamp?garrisonProtection(b,targetCamp):undefined;
    for(const victim of victims){
      const damages = targetArmy ? armyDamage : campDamage;
      damages.set(victim.id, (damages.get(victim.id) ?? 0) + power);
      emit(b, events, { type: 'tower-shot', sourceId: c.id, targetId: victim.id, faction: c.owner, amount: power,
        ...(b.ruleRevision==='1.8'?{ability:kind}:{}),...(victim!==target?{splash:true as const}:{}),...(protection?{protection}:{}),
        position:targetArmy?armyPosition(victim as Army,b.gameMs):position });
    }
  }
  for (const a of b.armies){const loss=Math.min(a.remainingCount,armyDamage.get(a.id)??0);a.remainingCount-=loss;if(loss)emit(b,events,{type:'army-loss',targetId:a.id,amount:loss,position:armyPosition(a,b.gameMs),reason:'tower-shot'});}
  b.armies = b.armies.filter(a => a.remainingCount > 0);
  applyRangedDamage(b,events,campDamage,'tower-shot');
}

function volleys(b: Battle, events: BattleEvent[]): void {
  const damages = new Map<string, number>();
  for (const a of b.armies) {
    if (a.volleyState !== 'pending' || a.volleyCheckAtMs !== b.gameMs) continue;
    const target = b.camps.find(c => c.id === a.targetId)!;
    const damage = volleyDamage(a.remainingCount);
    const reason = target.owner === a.faction ? 'friendly' : target.garrison === 0 ? 'empty' : damage === 0 ? 'zeroDamage' : null;
    a.volleyState = reason ? 'skipped' : 'fired'; a.volleySkipReason = reason;
    if (!reason) damages.set(target.id, (damages.get(target.id) ?? 0) + damage);
    const protection=reason?undefined:garrisonProtection(b,target);
    emit(b, events, { type: reason ? 'volley-skipped' : 'volley', sourceId: a.id, targetId: target.id, faction: a.faction, amount: reason ? 0 : damage, position: armyPosition(a, b.gameMs), ...(reason ? { reason } : {}), ...(protection?{protection}:{}) });
  }
  applyRangedDamage(b,events,damages,'volley');
}

function applyRangedDamage(b:Battle,events:BattleEvent[],damages:Map<string,number>,reason:'tower-shot'|'volley'):void{
  for(const c of b.camps){
    const raw=damages.get(c.id);
    if(!raw)continue;
    const wood=c.garrison>0&&garrisonProtection(b,c)==='wood'&&(c.rampartUntil??0)<=b.gameMs;
    const loss=Math.min(c.garrison,defendedDamage(b,c,raw));
    c.garrison-=loss;
    if(loss||wood)emit(b,events,{type:'garrison-loss',targetId:c.id,amount:loss,reason,...(wood?{ability:'wood' as const}:{})});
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
  if (b.status !== 'running' || b.awaitingFirstDispatch) return events;
  const cached=new Map<Camp,{owner:Faction|undefined;tier:number;suppressed:boolean;decisive:boolean;properties:ProductionProperties}>();
  const properties=(c:Camp):ProductionProperties=>{
    const owner=factionOf(b,c.owner),suppressed=c.feintUntil>b.gameMs,decisive=isDecisive(b),old=cached.get(c);
    if(old&&old.owner===owner&&old.tier===c.tier&&old.suppressed===suppressed&&old.decisive===decisive)return old.properties;
    const value={rate:productionRate(b,c,owner,b.gameMs),capacity:campCapacity(c,owner)};cached.set(c,{owner,tier:c.tier,suppressed,decisive,properties:value});return value;
  };
  while (b.gameMs < toMs && b.status === 'running') {
    const ambushAt=nextAmbush(b);
    let next = Math.min(toMs, ambushAt, b.deadlineMs ?? Infinity);
    const phaseAt=decisiveStart(b);if(phaseAt!==null&&b.gameMs<phaseAt)next=Math.min(next,phaseAt);
    for (const a of b.armies) next = Math.min(next, a.arrivalAtMs, a.volleyState === 'pending' ? a.volleyCheckAtMs! : Infinity);
    for(const c of b.camps){
      if(b.tuningVersion===1&&c.feintUntil>b.gameMs)next=Math.min(next,b.gameMs+((c.feintUntil-b.gameMs-1)%1000)+1);
      next = Math.min(next, nextProduction(b, c,properties(c)), c.nextShotAtMs ?? Infinity,
      (c.rampartUntil??0)>b.gameMs?c.rampartUntil!:Infinity, c.mobilizeUntil > b.gameMs ? c.mobilizeUntil : Infinity, c.feintUntil > b.gameMs ? c.feintUntil : Infinity);
    }
    if (next <= b.gameMs) throw new Error('Invalid overdue battle event');
    produce(b, next, events,properties);
    if(next===ambushAt)triggerAmbushes(b,events);
    const arrived=arrivals(b, events); towerShots(b, events); volleys(b, events); terminal(b, events);
    // Resolve all simultaneous arrivals and combat first. At a deadline there is no new order.
    if(b.status==='running')for(const a of arrived){
      if(!a.relayTargetId||a.faction!=='P'||b.camps.find(c=>c.id===a.sourceId)?.owner!=='P'||b.camps.find(c=>c.id===a.targetId)?.owner!=='P')continue;
      const r=performBattleAction(b,{kind:'dispatch',faction:'P',sequence:factionOf(b,'P')!.lastActionSequence+1,sourceId:a.targetId,targetId:a.relayTargetId},true);
      if(r.ok)events.push(...r.events);
    }
  }
  return events;
}
