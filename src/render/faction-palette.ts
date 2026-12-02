import type { FactionId } from '../core/types.ts';

export const FACTION_COLORS={player:'#D93829',enemy1:'#2B73B6',enemy2:'#2E8B57',enemy3:'#78388C',neutral:'#7A7A7A'};
export function factionColor(id:FactionId|null):string{
  return id==='P'?FACTION_COLORS.player:id==='E2'?FACTION_COLORS.enemy2:id==='E3'?FACTION_COLORS.enemy3:id?FACTION_COLORS.enemy1:FACTION_COLORS.neutral;
}
