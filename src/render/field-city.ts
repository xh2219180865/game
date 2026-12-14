import type { Camp } from '../core/types.ts';
import { drawCityAttachment } from './assets.ts';
import { CAMP_ART_BOX, FENCE_LIFT, CITY_PROP_ANCHORS } from './camp-architecture.ts';
import { drawBattleBuilding } from './city-identity.ts';
import { drawCityFitting } from './city-abilities.ts';

// The tier strip extends above the count rim. Keep the whole gate visible.
export const CITY_FEET_Y=1;

// Seat the wall just behind the middle rail. The atlas already has a small
// transparent gutter below the doorway. Keep the drag target and count fixed.
export function cityBaseLift({ability}:Pick<Camp,'ability'>):number{
  return ability==='wood'?FENCE_LIFT:0;
}

/** Keep the troop slot clipped to the wall. Defences sit on the ground outside it. */
export function drawFieldCity(c:CanvasRenderingContext2D,x:number,y:number,size:number,camp:Pick<Camp,'type'|'tier'|'owner'|'ability'|'feintUntil'|'rampartUntil'>,withAbilities:boolean,clock:number,reduced:boolean,aim?:number):void{
  if(![x,y,size,clock].every(Number.isFinite)||size<=0)return;
  const {tier}=camp,scale=size/28,{width,height}=CAMP_ART_BOX[tier];
  const wallY=withAbilities?y-cityBaseLift(camp)*scale:y;
  drawBattleBuilding(c,x,wallY,size,camp,withAbilities,aim);
  c.save();c.translate(x,wallY);c.scale(scale,scale);
  c.beginPath();c.rect(-width/2,22-height,width,height-4);c.clip();
  const anchor=CITY_PROP_ANCHORS[tier];
  drawCityAttachment(c,camp.type,anchor.x,anchor.bottom,anchor.size);
  c.restore();
  if(withAbilities&&camp.ability)drawCityFitting(c,{x,y},camp,scale,clock,reduced);
}
