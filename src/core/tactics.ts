import {AMBUSH, BARRAGE, BASE_ACTIVE_IDS, MANEUVER_UNLOCKS, ENGAGEMENT_V1, NEUTRAL_REFUND_MS, MILESTONE, passiveGain, passiveMilestone, FEINT, MARCH, MOBILIZE, RAMPART, RECALL, SUPPLY_CAP, mobilizeCapacity, spoilsRefundMs} from './config.ts';
import {asNumber} from './fraction.ts';
import {DAILY_COOLDOWN_REDUCTION} from './daily.ts';
import type { ActiveCardId, Battle, BattleEvent, Faction } from './types.ts';

export const TUNED_ORDER_TEXT = {
  recall:`按出发速度的 ${RECALL.multiplier} 倍原路返回，上限 ${RECALL.speedLimit}。回程仍会遇伏，出发城须归己方。每队限一次，取消突击、待发齐射和续派。`,
  mobilize:`自然产兵照常，每秒额外征 ${MOBILIZE.perSecond} 兵。持续 ${MOBILIZE.durationMs/1000} 秒，额外征兵最多 ${MOBILIZE.budget} 兵。驻军可达容量的 ${mobilizeCapacity(100)}%，结束后保留。停产时不能开始征兵。`,
  feint:`敌城停产 ${FEINT.durationMs/1000} 秒，守军每秒损失 ${FEINT.burnPerSecond} 兵。城池能力受压制，无法施放铁壁。已有铁壁的减伤降至 ${RAMPART.suppressed}%。`,
};
export const TACTICS: Record<ActiveCardId, { cooldown: number; role: string; description: string }> = {
  recall:{cooldown:24000,role:'回师守城',description:TUNED_ORDER_TEXT.recall+`回到己城后，驻军减伤 ${RECALL.reduction}%，持续 ${RECALL.guardMs/1000} 秒。与铁壁取较高值，不防箭雨和火攻灼烧。`},
  ambush:{cooldown:30000,role:'据道设伏',description:`在道路中段设伏 ${AMBUSH.durationMs/1000} 秒，重复设伏只延时。首队折兵 ${AMBUSH.burstPercent}%，向上取整，至多 ${AMBUSH.maximum} 兵。敌军仅在伏击区内减速 ${AMBUSH.slowPercent}%。己军不受影响。`},
  barrage:{cooldown:32000,role:'箭雨破阵',description:`相邻己城须有驻军且未受压制。箭雨无视减伤，守军损失 ${BARRAGE.percent}%，向上取整。至少 ${BARRAGE.minimum} 兵，至多 ${BARRAGE.maximum} 兵，不足则清空。半径 ${BARRAGE.radius} 内最近的 ${BARRAGE.armies} 队敌军各损失至多 ${BARRAGE.perArmy} 兵。`},
  rampart:{cooldown:26000,role:'铁壁护城',description:`铁壁保护己城 ${RAMPART.durationMs/1000} 秒，驻军减伤 ${RAMPART.reduction}%。叠加其他防护后，最多减伤 ${RAMPART.maximum}%。火攻期间不能施放，已有铁壁降至 ${RAMPART.suppressed}%。铁壁无法抵挡箭雨和火攻灼烧。`},
  mobilize:{cooldown:34000,role:'鸣鼓聚兵',description:TUNED_ORDER_TEXT.mobilize+'遇火攻时征兵和计时暂停，火攻结束后继续。'},
  supply:{cooldown:24000,role:'临阵救援',description:`选一座己城，立即补充最多 ${SUPPLY_CAP['1.8']} 兵。空位不足时，只补到满营。`},
  march:{cooldown:24000,role:'抢先抵达',description:`下一队首段行军最快 ${MARCH.multiplier} 倍，移速上限 ${MARCH.speedLimit}。抵达敌城时，按急行净兵力的 ${MARCH.chargePercent}% 追加伤害。向下取整，至多 ${MARCH.maximum} 点。与战鼓合计不超过攻方净兵力的 ${MARCH.combinedPercent}%。`},
  feint:{cooldown:34000,role:'压制城防',description:TUNED_ORDER_TEXT.feint+'征兵和倒计时暂停，火攻结束后继续。'},
};
export const ALL_ACTIVE_IDS=BASE_ACTIVE_IDS;
export const SELECTABLE_ACTIVE_IDS:ActiveCardId[]=[...ALL_ACTIVE_IDS,...MANEUVER_UNLOCKS.map(rule=>rule.id)];
export function validStrategyLoadout(v:unknown):v is ActiveCardId[]{return Array.isArray(v)&&v.length===6&&new Set(v).size===6&&v.every(id=>SELECTABLE_ACTIVE_IDS.includes(id));}
/** Previews and starts keep the player's slot order, replacing only unavailable cards. */
export function strategyLoadoutOf(p:{strategyLoadout?:ActiveCardId[];unlockedActiveManeuvers?:ActiveCardId[]}):ActiveCardId[]{
  const deck=p.strategyLoadout,owned=p.unlockedActiveManeuvers??ALL_ACTIVE_IDS;
  if(!validStrategyLoadout(deck))return [...ALL_ACTIVE_IDS];
  const spare=ALL_ACTIVE_IDS.filter(id=>!deck.includes(id));
  return deck.map(id=>owned.includes(id)?id:spare.shift()!);
}
export function equippedOrders(b:Battle,f:Faction):readonly ActiveCardId[]{return b.maneuverVersion===1?(f.orders?.equipped??ALL_ACTIVE_IDS):ALL_ACTIVE_IDS;}
export const DEFAULT_LOADOUT: [ActiveCardId, ActiveCardId] = ['march', 'feint'];
export function validLoadout(value: unknown): value is [ActiveCardId, ActiveCardId] {
  return Array.isArray(value) && value.length === 2 && value[0] !== value[1] && value.every(id => typeof id === 'string' && ['mobilize','march','supply','feint'].includes(id));
}
export function cooldownLeft(b: Battle, f: Faction, id: ActiveCardId): number {
  return Math.max(0, (f.orders?.readyAt[id] ?? 0) - b.gameMs);
}
export function orderReady(b: Battle, f: Faction, id: ActiveCardId): boolean {
  return b.ruleRevision === '1.8' ? !!f.orders && equippedOrders(b,f).includes(id) && cooldownLeft(b,f,id)===0 : b.ruleRevision === '1.7' ? !!f.orders?.loadout.includes(id) && cooldownLeft(b, f, id) === 0 : (f.inventory[id]??0) > 0;
}
export function consumeOrder(b: Battle, f: Faction, id: ActiveCardId): void {
  if (b.ruleRevision === '1.7' || b.ruleRevision === '1.8') f.orders!.readyAt[id] = b.gameMs + tacticCooldown(b,id,f.passives);
  else f.inventory[id]=(f.inventory[id]??0)-1;
  // All successful casts, including forced marches, spend exactly one order.
  if(f.id==='P'){
    const uses=b.maneuverUses??={};
    uses[id]=(uses[id]??0)+1;
  }
}

/** Called once per successful ownership transfer, after combat and before the next action. */
export function rewardCapture(b:Battle,f:Faction,enemyCity=false,refunds?:BattleEvent['orderRefunds']):number{
  if(b.engagementVersion!==1||b.ruleRevision!=='1.8'||!f.orders||f.eliminated)return 0;
  const base=b.strategyVersion===1&&!enemyCity?NEUTRAL_REFUND_MS:ENGAGEMENT_V1.captureCooldownMs;
  const common=base+(passiveMilestone(b,f,'stratagem')?MILESTONE.extraCaptureMs:0);
  let largest=0,earliest=Infinity,shortest:ActiveCardId|undefined;
  for(const id of equippedOrders(b,f)){
    const ready=f.orders.readyAt[id]??0;
    if(ready<=b.gameMs)continue;
    const next=Math.max(b.gameMs,ready-common);
    f.orders.readyAt[id]=next;
    if(refunds)refunds[id]=ready-next;
    largest=Math.max(largest,ready-next);
    // Apply the common refund first. Ties keep the earlier equipped slot.
    if(next>b.gameMs&&next<earliest){earliest=next;shortest=id;}
  }
  if(shortest&&enemyCity&&f.id==='P'&&b.passiveMilestoneVersion===1&&b.tuningVersion===1){
    const bonus=b.strategyVersion===1?spoilsRefundMs(f.passives.spoils??0)
      :passiveMilestone(b,f,'spoils')?MILESTONE.shortestOrderMs:0;
    const extra=Math.min(earliest-b.gameMs,bonus);
    f.orders.readyAt[shortest]=earliest-extra;
    if(refunds)refunds[shortest]=common+extra;
    largest=Math.max(largest,common+extra);
  }
  return largest;
}

const legacyCooldown={feint:30000,barrage:28000,march:22000} as const;
export function tacticCooldown(b:Pick<Battle,'ruleRevision'|'tuningVersion'|'dailyAffix'> & Partial<Pick<Battle,'factions'>>,id:ActiveCardId,levels=b.factions?.find(f=>f.id==='P')?.passives):number {
  if(!b.tuningVersion&&(id==='march'||id==='feint'||id==='barrage'))return legacyCooldown[id];
  if(b.tuningVersion===1){
    const passive=levels?.stratagem?asNumber(passiveGain('stratagem',levels.stratagem,b)):0;
    const multiplier=b.dailyAffix==='strategy'?1-DAILY_COOLDOWN_REDUCTION/100:1;
    return Math.round(TACTICS[id].cooldown*(1-passive)*multiplier);
  }
  return b.ruleRevision==='1.7'&&id==='mobilize'?36000:b.ruleRevision==='1.7'&&id==='supply'?28000:TACTICS[id].cooldown;
}
