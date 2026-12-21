import type { ActiveCardId } from '../core/types.ts';
import { CARDS } from '../core/progress.ts';
import { drawArt } from './assets.ts';
import { PLAQUE } from './plaque-material.ts';
import { displayFont } from './typography.ts';

function drawEmblemMedallion(ctx:CanvasRenderingContext2D,tint:string,rim:string):void{
  ctx.save();
  ctx.fillStyle='#120A0678';
  ctx.beginPath();ctx.ellipse(0,15.5,14.5,3.8,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle=tint;
  ctx.beginPath();ctx.arc(0,0,17.5,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='#22140CE0';ctx.lineWidth=2.4;ctx.stroke();
  ctx.strokeStyle=rim;ctx.lineWidth=1.4;
  ctx.beginPath();ctx.arc(0,0,16.2,0,Math.PI*2);ctx.stroke();
  ctx.strokeStyle='#FFF0C848';ctx.lineWidth=1;
  ctx.beginPath();ctx.arc(0,0,13.6,-Math.PI*.82,-Math.PI*.18);ctx.stroke();
  ctx.restore();
}

function drawCustomCardEmblem(ctx:CanvasRenderingContext2D,id:ActiveCardId):boolean{
  if(id==='defection'){
    // Reversed halberd & flipping crimson-gold war pennant on antique bronze medallion
    ctx.save();
    drawEmblemMedallion(ctx,'#3A1F18','#D9A864');
    ctx.strokeStyle='#26120B';ctx.lineWidth=3.6;ctx.lineCap='round';ctx.lineJoin='round';
    ctx.beginPath();ctx.moveTo(-10,10);ctx.lineTo(9,-9);ctx.stroke();
    ctx.strokeStyle='#E8C47E';ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(-10,10);ctx.lineTo(9,-9);ctx.stroke();
    ctx.fillStyle='#C85A3A';ctx.strokeStyle='#F6DDA2';ctx.lineWidth=.9;
    ctx.beginPath();ctx.moveTo(9,-9);ctx.lineTo(13,-3.5);ctx.lineTo(4,-4);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.strokeStyle='#F3D79B';ctx.lineWidth=1.9;
    ctx.beginPath();ctx.arc(0,1,9.5,-Math.PI*.75,Math.PI*.55);ctx.stroke();
    ctx.fillStyle='#F3D79B';
    ctx.beginPath();ctx.moveTo(-1,10.5);ctx.lineTo(-5.5,8);ctx.lineTo(-2,4.5);ctx.closePath();ctx.fill();
    ctx.beginPath();ctx.moveTo(-7,-6);ctx.lineTo(-11.5,-3.5);ctx.lineTo(-7,-1);ctx.closePath();ctx.fill();
    ctx.restore();
    return true;
  }
  if(id==='surrender'){
    // Imperial jade-gold edict scroll & peace seal on antique bronze medallion
    ctx.save();
    drawEmblemMedallion(ctx,'#1E3127','#CFA964');
    ctx.fillStyle='#E8D6A4';ctx.strokeStyle='#8E6D38';ctx.lineWidth=1.4;
    ctx.beginPath();ctx.roundRect(-10,-8.5,20,17,2.5);ctx.fill();ctx.stroke();
    ctx.fillStyle='#C49A52';
    ctx.fillRect(-12.5,-9.5,3,19);ctx.fillRect(9.5,-9.5,3,19);
    ctx.fillStyle='#FFF0C455';ctx.fillRect(-12,-9,1,18);ctx.fillRect(10,-9,1,18);
    ctx.strokeStyle='#5D9A6E';ctx.lineWidth=1.5;
    ctx.beginPath();ctx.moveTo(-6,-3.5);ctx.lineTo(6,-3.5);ctx.moveTo(-6,1);ctx.lineTo(3.5,1);ctx.stroke();
    ctx.fillStyle='#B8422C';
    ctx.beginPath();ctx.arc(4.5,4.5,3.8,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='#F6E2B0';ctx.lineWidth=.9;ctx.stroke();
    ctx.restore();
    return true;
  }
  if(id==='breach'){
    // Cracking city battlement wall splitting apart on antique bronze medallion
    ctx.save();
    drawEmblemMedallion(ctx,'#32231B','#D49456');
    ctx.fillStyle='#A69782';ctx.strokeStyle='#2E2218';ctx.lineWidth=1.3;
    ctx.beginPath();
    ctx.moveTo(-12.5,9.5);ctx.lineTo(-12.5,-6.5);ctx.lineTo(-7.5,-6.5);ctx.lineTo(-7.5,-2.5);ctx.lineTo(-3.2,-2.5);ctx.lineTo(-1.6,9.5);ctx.closePath();
    ctx.fill();ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(1.6,9.5);ctx.lineTo(3.2,-2.5);ctx.lineTo(7.5,-2.5);ctx.lineTo(7.5,-6.5);ctx.lineTo(12.5,-6.5);ctx.lineTo(12.5,9.5);ctx.closePath();
    ctx.fill();ctx.stroke();
    ctx.strokeStyle='#E87842';ctx.lineWidth=2.2;ctx.lineCap='round';ctx.lineJoin='round';
    ctx.beginPath();ctx.moveTo(0,-11);ctx.lineTo(-2.6,-3.5);ctx.lineTo(2.4,1.5);ctx.lineTo(-.8,10.5);ctx.stroke();
    ctx.fillStyle='#F6D28B';
    ctx.fillRect(-5.2,-11,2.6,2.6);ctx.fillRect(4,-10,3,2.2);ctx.fillRect(-.8,-13.5,2.2,2.2);
    ctx.restore();
    return true;
  }
  return false;
}

/** The same two sheets supply every order, including muted and compact views. */
export function drawStrategyIllustration(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,id:ActiveCardId,muted:boolean|'cooldown'=false,reserveStock=true):void{
  if(![x,y,w,h,x+w,y+h].every(Number.isFinite)||w<=0||h<=0||!Object.prototype.hasOwnProperty.call(CARDS,id))return;
  const field=reserveStock&&h<=48&&w/h>1.4,k=Math.min(w*(field?.7:1)/46,h/40);
  ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();ctx.translate(x+w*(field?.36:.5),y+h*.5);ctx.scale(k,k);
  if(muted==='cooldown'){
    ctx.globalAlpha*=.7;
  }else if(muted){
    ctx.globalAlpha*=.42;
  }
  const drawn=drawArt(ctx,`card-${id}`,-23,-20,46,40,'contain')||((id==='defection'||id==='surrender'||id==='breach')&&drawCustomCardEmblem(ctx,id));
  if(!drawn&&muted!=='cooldown'){
    // A cooling slot already has a title above the dial.
    ctx.font='bold 11px '+displayFont();ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.lineJoin='round';ctx.lineWidth=2.5;ctx.strokeStyle=PLAQUE.ink;ctx.strokeText(CARDS[id].name,0,0,44);
    ctx.fillStyle=PLAQUE.paper;ctx.fillText(CARDS[id].name,0,0,44);
  }
  ctx.restore();
}
