import type { FactionId } from '../core/types.ts';
import {CITY_DYES} from './city-ink.ts';

export const FACTION_COLORS={player:CITY_DYES.P,enemy1:CITY_DYES.E1,enemy2:CITY_DYES.E2,enemy3:CITY_DYES.E3,neutral:'#8E8779'};
export function factionColor(id:FactionId|null):string{
  return id==='P'?FACTION_COLORS.player:id==='E2'?FACTION_COLORS.enemy2:id==='E3'?FACTION_COLORS.enemy3:id?FACTION_COLORS.enemy1:FACTION_COLORS.neutral;
}
