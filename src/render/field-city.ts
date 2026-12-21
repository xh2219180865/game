import type { Camp } from '../core/types.ts';
import { linkedShips } from '../core/chibi.ts';
import { drawArt,drawCityAttachment,hasPreviewArt } from './assets.ts';
import { FENCE_LIFT,CAMP_ART_BOX,CITY_PROP_ANCHORS } from './camp-architecture.ts';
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
export function drawFieldCity(c:CanvasRenderingContext2D,x:number,y:number,size:number,camp:Pick<Camp,'type'|'tier'|'owner'|'ability'|'feintUntil'|'rampartUntil'>&{id?:string},withAbilities:boolean,clock:number,reduced:boolean,aim?:number,mapId?:string):void{
  if(![x,y,size,clock].every(Number.isFinite)||size<=0)return;
  const {tier}=camp,scale=size/28;
  const wallY=withAbilities?y-cityBaseLift(camp)*scale:y;
  if(camp.id?.startsWith('A05-')&&linkedShips(camp.id).length){
    const w=(tier===1?56:tier===2?64:72)*scale;
    c.save();
    const wave=reduced?0:Math.sin(clock/520+x*.05)*1.5*scale;
    c.strokeStyle='#CBEAF03A';c.lineWidth=1.0*scale;
    c.beginPath();c.ellipse(x,y+19*scale,w*.45+wave,w*.14+wave*.3,0,0,Math.PI*2);c.stroke();
    c.strokeStyle='#E6F7FA22';c.lineWidth=.8*scale;
    c.beginPath();c.ellipse(x,y+20*scale,w*.54-wave*.5,w*.18-wave*.18,0,0,Math.PI*2);c.stroke();
    c.fillStyle='#041A2268';
    c.beginPath();c.ellipse(x,y+18*scale,w*.4,w*.12,0,0,Math.PI*2);c.fill();
    const painted=drawArt(c,`ship-${tier}`,x-w/2,y+22*scale-w*.78,w,w*.78,'bottom');
    c.restore();
    if(!painted){
      c.save();c.textAlign='center';c.font='bold 16px sans-serif';c.fillStyle='#FFE7BB';
      c.fillText('战船',x,y+12*scale);c.restore();
    }
    return;
  }
  drawBattleBuilding(c,x,wallY,size,camp,withAbilities,aim,mapId);
  if(hasPreviewArt(camp.type)){
    const {width,height}=CAMP_ART_BOX[tier],anchor=CITY_PROP_ANCHORS[tier];
    c.save();c.translate(x,wallY);c.scale(scale,scale);
    c.beginPath();c.rect(-width/2,22-height,width,height-4);c.clip();
    drawCityAttachment(c,camp.type,anchor.x,anchor.bottom,anchor.size);c.restore();
  }
  if(withAbilities&&camp.ability)drawCityFitting(c,{x,y},camp,scale,clock,reduced,aim!==undefined);
}
