import {AMBUSH, BARRAGE, ENGAGEMENT_V1, FEINT, MARCH, MOBILIZE, RAMPART, RECALL, SUPPLY_CAP, mobilizeCapacity} from './config.ts';
import type { ActiveCardId, Battle, Faction } from './types.ts';

export const TACTICS: Record<ActiveCardId, { cooldown: number; role: string; description: string }> = {
  recall:{cooldown:24000,role:'回师守城',description:`己军按出发速度的 ${RECALL.multiplier} 倍原路返回，移速上限 ${RECALL.speedLimit}，仍受伏兵影响。出发城必须仍由我方占领。每队可折返一次，折返取消突击、待发齐射和续派。`},
  ambush:{cooldown:30000,role:'据道设伏',description:`在道路中段设伏 ${AMBUSH.durationMs/1000} 秒，重复设伏只延时。首队敌军损失 ${AMBUSH.burstPercent}% 兵力，最多 ${AMBUSH.maximum} 兵。经过的敌军减速 ${AMBUSH.slowPercent}%，己军不受影响。`},
  barrage:{cooldown:32000,role:'箭雨破阵',description:`相邻己城向敌城齐射，无视城防。守军损失 ${BARRAGE.percent}%（${BARRAGE.minimum} 至 ${BARRAGE.maximum} 兵）。守军不足时全部消灭。半径 ${BARRAGE.radius} 内最近的 ${BARRAGE.armies} 队敌军各损失最多 ${BARRAGE.perArmy} 兵。`},
  rampart:{cooldown:26000,role:'铁壁护城',description:`铁壁保护己城 ${RAMPART.durationMs/1000} 秒，驻军减伤 ${RAMPART.reduction}%。叠加其他防护后，最多减伤 ${RAMPART.maximum}%。受到火攻时，铁壁减伤降至 ${RAMPART.suppressed}%。无法抵挡万箭齐发。`},
  mobilize:{cooldown:34000,role:'鸣鼓聚兵',description:`连续征兵 ${MOBILIZE.durationMs/1000} 秒，每秒增加 ${MOBILIZE.perSecond} 兵。最多增加 ${MOBILIZE.budget} 兵，停产时暂停征兵，倒计时继续。驻军可达容量的 ${mobilizeCapacity(100)}%。`},
  supply:{cooldown:24000,role:'临阵救援',description:`选一座己城，立即补充最多 ${SUPPLY_CAP['1.8']} 兵。空位不足时，只补到满营。`},
  march:{cooldown:24000,role:'抢先抵达',description:`下一队行军速度最高提升至 ${MARCH.multiplier} 倍。急行期间，移速上限为 ${MARCH.speedLimit}。突击敌城时，按抵达净兵力的 ${MARCH.chargePercent}% 追加伤害。最多追加 ${MARCH.maximum} 点，与战鼓合计不超过 ${MARCH.combinedPercent}%。`},
  feint:{cooldown:34000,role:'压制城防',description:`敌城停产 ${FEINT.durationMs/1000} 秒，守军每秒损失 ${FEINT.burnPerSecond} 兵。城防暂时失效，无法施放铁壁。已有铁壁的减伤降至 ${RAMPART.suppressed}%。`},
};
export const ALL_ACTIVE_IDS: ActiveCardId[] = ['mobilize','march','supply','feint','barrage','rampart'];
export const SELECTABLE_ACTIVE_IDS:ActiveCardId[]=[...ALL_ACTIVE_IDS,'recall','ambush'];
export function validStrategyLoadout(v:unknown):v is ActiveCardId[]{return Array.isArray(v)&&v.length===6&&new Set(v).size===6&&v.every(id=>SELECTABLE_ACTIVE_IDS.includes(id));}
/** Missing fields in old profiles resolve to a fresh copy of the original six orders. */
export function strategyLoadoutOf(p:{strategyLoadout?:ActiveCardId[]}):ActiveCardId[]{return [...(p.strategyLoadout??ALL_ACTIVE_IDS)];}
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
  if (b.ruleRevision === '1.7' || b.ruleRevision === '1.8') f.orders!.readyAt[id] = b.gameMs + tacticCooldown(b,id);
  else f.inventory[id]=(f.inventory[id]??0)-1;
}

/** Called once per successful ownership transfer, after combat and before the next action. */
export function rewardCapture(b:Battle,f:Faction):number{
  if(b.engagementVersion!==1||b.ruleRevision!=='1.8'||!f.orders||f.eliminated)return 0;
  let largest=0;
  for(const id of equippedOrders(b,f)){const ready=f.orders.readyAt[id]??0;
    if(ready<=b.gameMs)continue;
    const next=Math.max(b.gameMs,ready-ENGAGEMENT_V1.captureCooldownMs);
    f.orders.readyAt[id]=next;largest=Math.max(largest,ready-next);
  }
  return largest;
}

const legacyCooldown={feint:30000,barrage:28000,march:22000} as const;
export function tacticCooldown(b:Pick<Battle,'ruleRevision'|'tuningVersion'>,id:ActiveCardId):number {
  if(!b.tuningVersion&&(id==='march'||id==='feint'||id==='barrage'))return legacyCooldown[id];
  return b.ruleRevision==='1.7'&&id==='mobilize'?36000:b.ruleRevision==='1.7'&&id==='supply'?28000:TACTICS[id].cooldown;
}
