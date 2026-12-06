import {ENGAGEMENT_V1} from './config.ts';
import type { ActiveCardId, Battle, Faction } from './types.ts';

export const TACTICS: Record<ActiveCardId, { cooldown: number; role: string; description: string }> = {
  barrage: { cooldown: 32000, role:'箭雨破阵', description:'借相邻己城向敌营齐射，削减最多 6 名守军，并打击附近三队敌军各 2 兵；守备与木垒可减伤。' },
  rampart: { cooldown: 26000, role:'坚壁守城', description:'己城架设临时木障 6 秒，驻军所受伤害减少 40%；与守备／木垒取较强效果，不叠加。' },
  mobilize: { cooldown: 36000, role: '蓄兵强攻', description: '己方营地持续 6 秒额外征兵，每秒 3 兵，最多 18 兵；满营或停产会损失收益。' },
  supply: { cooldown: 28000, role: '临阵救援', description: '己方营地立即补充 12 兵，不超过容量；适合救城或补足出征兵力。' },
  march: { cooldown: 22000, role: '抢先抵达', description: '下一次拖兵出征速度最高提升 60%，上限 48；可抢城，也可抢在敌军前救援。' },
  feint: { cooldown: 30000, role: '压制破阵', description: '敌营停产并压制城池能力 6 秒；在部队接近敌城时使用，打开突破窗口。' },
};
export const ALL_ACTIVE_IDS: ActiveCardId[] = ['mobilize','march','supply','feint','barrage','rampart'];
export const DEFAULT_LOADOUT: [ActiveCardId, ActiveCardId] = ['march', 'feint'];
export function validLoadout(value: unknown): value is [ActiveCardId, ActiveCardId] {
  return Array.isArray(value) && value.length === 2 && value[0] !== value[1] && value.every(id => typeof id === 'string' && ['mobilize','march','supply','feint'].includes(id));
}
export function cooldownLeft(b: Battle, f: Faction, id: ActiveCardId): number {
  return Math.max(0, (f.orders?.readyAt[id] ?? 0) - b.gameMs);
}
export function orderReady(b: Battle, f: Faction, id: ActiveCardId): boolean {
  return b.ruleRevision === '1.8' ? !!f.orders && cooldownLeft(b,f,id)===0 : b.ruleRevision === '1.7' ? !!f.orders?.loadout.includes(id) && cooldownLeft(b, f, id) === 0 : (f.inventory[id]??0) > 0;
}
export function consumeOrder(b: Battle, f: Faction, id: ActiveCardId): void {
  if (b.ruleRevision === '1.7' || b.ruleRevision === '1.8') f.orders!.readyAt[id] = b.gameMs + TACTICS[id].cooldown;
  else f.inventory[id]=(f.inventory[id]??0)-1;
}

/** Called once per successful ownership transfer, after combat and before the next action. */
export function rewardCapture(b:Battle,f:Faction):number{
  if(b.engagementVersion!==1||b.ruleRevision!=='1.8'||!f.orders||f.eliminated)return 0;
  let largest=0;
  for(const id of ALL_ACTIVE_IDS){const ready=f.orders.readyAt[id]??0;
    if(ready<=b.gameMs)continue;
    const next=Math.max(b.gameMs,ready-ENGAGEMENT_V1.captureCooldownMs);
    f.orders.readyAt[id]=next;largest=Math.max(largest,ready-next);
  }
  return largest;
}
