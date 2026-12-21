import type { ActiveCardId } from '../core/types.ts';
import { CARDS } from '../core/progress.ts';
import { drawArt } from './assets.ts';
import { PLAQUE } from './plaque-material.ts';
import { displayFont } from './typography.ts';

export function drawStrategyIllustration(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,id:ActiveCardId,muted:boolean|'cooldown'=false,reserveStock=true):void{
  if(![x,y,w,h,x+w,y+h].every(Number.isFinite)||w<=0||h<=0||!Object.prototype.hasOwnProperty.call(CARDS,id))return;
  const field=reserveStock&&h<=48&&w/h>1.4,k=Math.min(w*(field?.7:1)/46,h/40);
  ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();ctx.translate(x+w*(field?.36:.5),y+h*.5);ctx.scale(k,k);
  if(muted==='cooldown'){
    ctx.globalAlpha*=.7;
  }else if(muted){
    ctx.globalAlpha*=.42;
  }
  const drawn=drawArt(ctx,`card-${id}`,-23,-20,46,40,'contain');
  if(!drawn&&muted!=='cooldown'){
    // A cooling slot already has a title above the dial.
    ctx.font='bold 11px '+displayFont();ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.lineJoin='round';ctx.lineWidth=2.5;ctx.strokeStyle=PLAQUE.ink;ctx.strokeText(CARDS[id].name,0,0,44);
    ctx.fillStyle=PLAQUE.paper;ctx.fillText(CARDS[id].name,0,0,44);
  }
  ctx.restore();
}
