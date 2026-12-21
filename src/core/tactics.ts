import {AMBUSH, BARRAGE, BASE_ACTIVE_IDS, ENGAGEMENT_V1, NEUTRAL_REFUND_MS, FEINT, MARCH, MOBILIZE, RAMPART, RECALL, SUPPLY_CAP, mobilizeCapacity} from './config.ts';
import { dailyBuffBonus } from './daily-buffs.ts';
import type { ActiveCardId, Battle, BattleEvent, Faction, FactionId } from './types.ts';

export const TUNED_ORDER_TEXT = {
  recall:`召回己方在途部队，${RECALL.multiplier}倍速回防，回城减伤${RECALL.reduction}%（${RECALL.guardMs/1000}秒）。`,
  mobilize:`选己城持续${MOBILIZE.durationMs/1000}秒增援，共+${MOBILIZE.budget}兵，可超上限至${mobilizeCapacity(100)}%。`,
  feint:`敌城停产${FEINT.durationMs/1000}秒并每秒烧${FEINT.burnPerSecond}兵，同时压制城防。`,
};
export const TACTICS: Record<ActiveCardId, { cooldown: number; role: string; description: string }> = {
  recall:{cooldown:24000,role:`回援减伤${RECALL.reduction}%`,description:TUNED_ORDER_TEXT.recall},
  ambush:{cooldown:30000,role:`伏击减${AMBUSH.slowPercent}%速`,description:`选道路设伏${AMBUSH.durationMs/1000}秒，首支敌军损${AMBUSH.burstPercent}%兵（至多${AMBUSH.maximum}）并减速${AMBUSH.slowPercent}%。`},
  barrage:{cooldown:32000,role:`削敌${BARRAGE.percent}%兵`,description:`相邻己城齐射敌城，无视减伤，损守军${BARRAGE.percent}%（${BARRAGE.minimum}-${BARRAGE.maximum}兵）并溅射附近敌军。`},
  rampart:{cooldown:26000,role:`${RAMPART.durationMs/1000}秒减伤${RAMPART.reduction}%`,description:`保护己城${RAMPART.durationMs/1000}秒，驻军减伤${RAMPART.reduction}%（可叠加至${RAMPART.maximum}%，怕火攻）。`},
  mobilize:{cooldown:34000,role:`${MOBILIZE.durationMs/1000}秒+${MOBILIZE.budget}兵`,description:TUNED_ORDER_TEXT.mobilize},
  supply:{cooldown:24000,role:`瞬补${SUPPLY_CAP}兵`,description:`选己城立即补充最多${SUPPLY_CAP}兵（不超过容量上限）。`},
  march:{cooldown:24000,role:`${MARCH.multiplier}倍速突击`,description:`行军提速至${MARCH.multiplier}倍，攻敌城追加${MARCH.chargePercent}%突击伤害（至多${MARCH.maximum}点）。`},
  feint:{cooldown:34000,role:`封城${FEINT.durationMs/1000}秒烧兵`,description:TUNED_ORDER_TEXT.feint},
};

export const ALL_ACTIVE_IDS=BASE_ACTIVE_IDS;
export const SELECTABLE_ACTIVE_IDS:ActiveCardId[]=[...BASE_ACTIVE_IDS,'ambush','recall'];
export const MAX_STRATEGIES=SELECTABLE_ACTIVE_IDS.length;
export function validStrategyLoadout(v:unknown):v is ActiveCardId[]{
  return Array.isArray(v)&&v.length<=MAX_STRATEGIES&&new Set(v).size===v.length&&v.every(id=>SELECTABLE_ACTIVE_IDS.includes(id));
}
export function equippedOrders(b:Battle,f:Faction):readonly ActiveCardId[]{return f.orders?.equipped??[];}
export function cooldownLeft(b: Battle, f: Faction, id: ActiveCardId): number {
  return Math.max(0, (f.orders?.readyAt[id] ?? 0) - b.gameMs);
}
export function orderReady(b: Battle, f: Faction, id: ActiveCardId): boolean {
  return equippedOrders(b,f).includes(id) && cooldownLeft(b,f,id)===0;
}
export function consumeOrder(b: Battle, f: Faction, id: ActiveCardId): void {
  f.orders!.readyAt[id] = b.gameMs + tacticCooldown(b,id,f.id);
  // All successful casts, including forced marches, spend exactly one order.
  if(f.id==='P'){
    const uses=b.maneuverUses??={};
    uses[id]=(uses[id]??0)+1;
  }
}

/** Called once per successful ownership transfer, after combat and before the next action. */
export function rewardCapture(b:Battle,f:Faction,enemyCity=false,refunds?:BattleEvent['orderRefunds']):number{
  if(b.engagementVersion!==1||!f.orders||f.eliminated)return 0;
  const base=b.strategyVersion===1&&!enemyCity?NEUTRAL_REFUND_MS:ENGAGEMENT_V1.captureCooldownMs;
  let largest=0;
  for(const id of equippedOrders(b,f)){
    const ready=f.orders.readyAt[id];
    if(ready<=b.gameMs)continue;
    const next=Math.max(b.gameMs,ready-base);
    f.orders.readyAt[id]=next;
    if(refunds)refunds[id]=ready-next;
    largest=Math.max(largest,ready-next);
  }
  return largest;
}

export function tacticCooldown(b:Pick<Battle,'ruleRevision'|'playerBuffs'>,id:ActiveCardId,factionId?:FactionId):number {
  const base=TACTICS[id].cooldown;
  if(factionId!=='P')return base;
  const cdBuff=dailyBuffBonus(b.playerBuffs,'cooldown');
  return cdBuff?Math.round(base*(100-cdBuff)/10000)*100:base;
}
