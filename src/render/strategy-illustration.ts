import type { ActiveCardId } from '../core/types.ts';
import { CARDS } from '../core/progress.ts';
import { drawArt } from './assets.ts';
import { PLAQUE } from './plaque-material.ts';
import { displayFont } from './typography.ts';

/** The same two sheets supply every order, including muted and compact views. */
export function drawStrategyIllustration(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,id:ActiveCardId,muted:boolean|'cooldown'=false,reserveStock=true):void{
  if(![x,y,w,h,x+w,y+h].every(Number.isFinite)||w<=0||h<=0||!Object.prototype.hasOwnProperty.call(CARDS,id))return;
  const field=reserveStock&&h<=48&&w/h>1.4,k=Math.min(w*(field?.7:1)/46,h/40);
  ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();ctx.translate(x+w*(field?.36:.5),y+h*.5);ctx.scale(k,k);
  if(muted==='cooldown'){
    ctx.globalAlpha*=.7;
  }else if(muted){
    if(typeof ctx.filter==='string')ctx.filter='grayscale(100%)';
    ctx.globalAlpha*=.5;
  }
  const sprite=`card-${id}` as const;
  if(!drawArt(ctx,sprite,-23,-20,46,40,'contain')&&muted!=='cooldown'){
    // A cooling slot already has a title above the dial.
    ctx.font='bold 11px '+displayFont();ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillStyle=PLAQUE.paper;ctx.shadowColor=PLAQUE.ink;ctx.shadowBlur=2;
    ctx.fillText(CARDS[id].name,0,0,44);
  }
  ctx.restore();
}
