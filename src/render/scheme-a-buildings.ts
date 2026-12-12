import type { CampType, Tier } from '../core/types.ts';
import { PLAQUE } from './plaque-material.ts';
import { displayFont } from './typography.ts';

export const CAMP_LABELS={barracks:'步',archery:'弓',relay:'骑',fort:'铁卫'} as const satisfies Record<CampType,string>;

/** Non-battle previews have no troop seal to identify a missing settlement. */
export function drawCampCaption(ctx:CanvasRenderingContext2D,type:CampType,tier:Tier):void{
  ctx.save();
  ctx.font=(type==='fort'?'bold 11px ':'bold 13px ')+displayFont();ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillStyle=PLAQUE.paper;ctx.shadowColor=PLAQUE.ink;ctx.shadowBlur=2;ctx.shadowOffsetY=1;
  ctx.fillText(CAMP_LABELS[type]+' '+tier+'级',0,4,44);
  ctx.restore();
}
