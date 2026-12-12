import { drawArt } from './assets.ts';
import { PLAQUE } from './plaque-material.ts';

/** The home painting can fail independently of the terrain and camp atlas. */
export function drawHomeScene(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number):void{
  if(![x,y,w,h].every(Number.isFinite)||w<=0||h<=0)return;
  ctx.save();
  if(!drawArt(ctx,'terrain-plains',x,y,w,h,'cover')){
    ctx.fillStyle=PLAQUE.wood;ctx.fillRect(x,y,w,h);
  }
  const side=Math.min(w*.8,h*.5);
  drawArt(ctx,'camp-barracks-3',x+(w-side)/2,y+h*.52-side/2,side,side);
  ctx.restore();
}
