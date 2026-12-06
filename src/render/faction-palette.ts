import type { FactionId } from '../core/types.ts';

export const FACTION_COLORS={player:'#D93829',enemy1:'#2463D4',enemy2:'#36A85B',enemy3:'#E9B936',neutral:'#858B96'};
export function factionColor(id:FactionId|null):string{
  return id==='P'?FACTION_COLORS.player:id==='E2'?FACTION_COLORS.enemy2:id==='E3'?FACTION_COLORS.enemy3:id?FACTION_COLORS.enemy1:FACTION_COLORS.neutral;
}
