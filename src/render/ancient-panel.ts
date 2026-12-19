import { UI, type ButtonStyle } from './ui-theme.ts';
import { drawArt, drawPanelFrame } from './assets.ts';
import { PLAQUE, chamfer } from './plaque-material.ts';

/** Shared dialog surface, also available before the optional frames load. */
export function drawAncientPanel(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number):void{
  if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0)return;
  ctx.save();
  ctx.imageSmoothingEnabled=true;
  if(drawPanelFrame(ctx,x,y,w,h,true)){
    ctx.fillStyle='#160D08A8';ctx.fillRect(x+10,y+12,w-20,h-24);
    ctx.strokeStyle='#B08750';ctx.lineWidth=1.5;ctx.strokeRect(x+6,y+7,w-12,h-14);
    ctx.restore();return;
  }
  if(!drawPanelFrame(ctx,x,y,w,h)){
    chamfer(ctx,x,y,w,h,Math.min(4,w/2,h/2));ctx.fillStyle=PLAQUE.wood;ctx.fill();ctx.strokeStyle=PLAQUE.iron;ctx.lineWidth=1;ctx.stroke();
  }
  // Follow the inside of the bronze rails, cutting around the square rivet plates.
  const inset=Math.min(12,w/4,h/4),iw=w-inset*2,ih=h-inset*2;
  chamfer(ctx,x+inset,y+inset,iw,ih,Math.min(18,iw/2,ih/2));ctx.clip();
  ctx.translate(x+w/2,y+h/2);ctx.scale(iw/2,ih/2);
  const shade=ctx.createRadialGradient(0,0,0,0,0,1.4);
  shade.addColorStop(0,'rgba(14, 11, 8, 0.45)');shade.addColorStop(1,'rgba(14, 11, 8, 0.58)');
  ctx.fillStyle=shade;ctx.fillRect(-1,-1,2,2);
  ctx.restore();
}

/** Leave the riveted corners of panel-frame.png visible on both sides of the silk. */
export function drawPanelTitle(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number):void{
  c.save();
  const wash=c.createLinearGradient(x,y,x+w,y);
  wash.addColorStop(0,'#4A160F00');wash.addColorStop(.16,'#61221B');wash.addColorStop(.5,'#883224');wash.addColorStop(.84,'#61221B');wash.addColorStop(1,'#4A160F00');
  c.fillStyle=wash;c.fillRect(x,y,w,h);
  const edge=c.createLinearGradient(x,y,x+w,y);
  edge.addColorStop(0,'#FFD68D00');edge.addColorStop(.5,'#F4C379');edge.addColorStop(1,'#FFD68D00');
  c.fillStyle=edge;c.fillRect(x,y,w,1);c.fillRect(x,y+h-1,w,1);c.restore();
}

/** Press travel is contained inside the original hit box. Return the optical label centre. */
export function drawControlFace(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,style:ButtonStyle,pressed:boolean,travel=pressed?2:0):number{
  const pigment=UI[style],gold=style==='primary',depth=gold?4:2,cut=gold?8:4;
  c.save();c.shadowBlur=0;
  // Grounded shadow beneath cast-bronze plate
  chamfer(c,x+1,y+depth+2,w-2,h-depth-1,cut);c.fillStyle='#0904029E';c.fill();
  chamfer(c,x+.5,y+depth+.5,w-1,h-depth-1,cut);
  c.fillStyle=gold?UI.primary.base:'#100906';c.fill();
  y+=travel;h-=depth;
  if(gold&&drawArt(c,'bronze-action',x,y,w,h,'stretch')){
    c.fillStyle=pressed?'#6D380C55':'#6A390914';c.fillRect(x+4,y+4,w-8,h-8);
    c.restore();return y+(h+depth)/2;
  }
  const shine=c.createLinearGradient(x,y,x,y+h);
  shine.addColorStop(0,pigment.top);
  if(gold)shine.addColorStop(.5,'#C7A364');
  shine.addColorStop(1,pigment.bottom);
  chamfer(c,x+.5,y+.5,w-1,h-1,cut);
  c.fillStyle=shine;c.fill();c.strokeStyle=pigment.rim;c.lineWidth=gold?1.5:1.1;c.stroke();
  c.clip();
  if(gold){
    c.save();c.globalAlpha*=.2;drawArt(c,'silk-texture',x,y,w,h,'cover');c.restore();
    chamfer(c,x+4.5,y+4.5,w-9,h-9,5);c.strokeStyle='#7A4712B8';c.lineWidth=1.1;c.stroke();
  }else{
    c.fillStyle='#FFF2D222';c.fillRect(x+4,y+1,w-8,1);
    chamfer(c,x+3,y+3,w-6,h-6,Math.max(2,cut-2));c.strokeStyle='#0C07046E';c.lineWidth=1;c.stroke();
    if(style==='selected'){c.fillStyle=pigment.rim;c.fillRect(x+6,y+h-3,w-12,2);}
  }
  if(pressed){c.fillStyle=gold?'#864C1628':'#0B050554';c.fillRect(x,y,w,h);}
  c.restore();return y+(h+depth)/2;
}

export function drawAncientPanelControl(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,pressed=false,danger=false):void{
  drawControlFace(c,x,y,w,h,danger?'danger':'secondary',pressed);
}
