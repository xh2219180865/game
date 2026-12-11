import {ENGAGEMENT_V1} from './config.ts';
import type { ActiveCardId, Battle, Faction } from './types.ts';

export const TACTICS: Record<ActiveCardId, { cooldown: number; role: string; description: string }> = {
  recall:{cooldown:24000,role:'调度止损',description:'己方在途部队沿原路返回出发城，保持原移速；出发城已失守或正在返程时不可用。'},
  ambush:{cooldown:30000,role:'路权控制',description:'道路中段布置伏兵 8 秒，敌军减速 45%，己军不受影响；重复布置延长 8 秒，不叠加减速。'},
  barrage: { cooldown: 28000, role:'箭雨破阵', description:'邻城接应，穿透削减敌城最多 6 兵，38 范围内最近三队各 3 兵，合计最多 15 兵；无视百分比减伤。' },
  rampart: { cooldown: 26000, role:'坚壁守城', description:'己城减伤 40%，持续 6 秒；与固有防御乘算，总减伤最多 50%。火袭下已建木障减伤降至 25%。' },
  mobilize: { cooldown: 34000, role:'蓄兵强攻', description:'己城持续 6 秒每秒额外征兵 4，最多 24 兵；可达容量的 120%，停产时暂停征兵。' },
  supply: { cooldown: 24000, role:'临阵救援', description:'己城立即补充最多 10 兵，不超过容量；适合救城或补足出征兵力。' },
  march: { cooldown: 22000, role:'抢先抵达', description:'下次出征速度最高提升 60%，本队临时上限 64；可抢城或抢先救援。' },
  feint: { cooldown: 30000, role:'压制破阵', description:'敌城停产并压制能力 6 秒，阻止新建坚壁；已建坚壁减伤降至 25%。' },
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

export function tacticCooldown(b:Pick<Battle,'ruleRevision'>,id:ActiveCardId):number {
  return b.ruleRevision==='1.7'&&id==='mobilize'?36000:b.ruleRevision==='1.7'&&id==='supply'?28000:TACTICS[id].cooldown;
}
