import { UI, type ButtonStyle } from './ui-theme.ts';
import { drawArt, drawPanelFrame } from './assets.ts';
import { PLAQUE, chamfer } from './plaque-material.ts';

/** Opaque stone panel with fixed corners; no offscreen surfaces or per-frame arrays. */
export function drawAncientPanel(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number):void{
  if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0)return;
  ctx.save();
  ctx.imageSmoothingEnabled=true;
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
  const pigment=UI[style],gold=style==='primary',depth=gold?4:2;
  c.save();c.shadowBlur=0;
  chamfer(c,x+.5,y+depth+.5,w-1,h-depth-1,gold?7:3);
  c.fillStyle=gold?UI.primary.base:'#110B08';c.fill();
  y+=travel;h-=depth;
  const shine=c.createLinearGradient(x,y,x,y+h);
  shine.addColorStop(0,pigment.top);
  if(gold){shine.addColorStop(.35,'#F8D580');shine.addColorStop(.55,UI.primary.mid);}
  shine.addColorStop(1,pigment.bottom);
  chamfer(c,x+.5,y+.5,w-1,h-1,gold?7:3);
  c.fillStyle=shine;c.fill();c.strokeStyle=pigment.rim;c.lineWidth=1;c.stroke();
  c.clip();
  if(gold){
    c.save();c.globalAlpha*=.18;drawArt(c,'silk-texture',x,y,w,h,'cover');c.restore();
    const grain=c.createLinearGradient(x,y,x+w,y-h*.5);
    grain.addColorStop(0,'#7E380A4A');grain.addColorStop(.21,'#FFFBE148');
    grain.addColorStop(.43,'#F7BF6100');grain.addColorStop(.68,'#87420D16');
    grain.addColorStop(.79,'#FFF6D538');grain.addColorStop(1,'#82430D4D');
    c.fillStyle=grain;c.fillRect(x,y,w,h);
    chamfer(c,x+4.5,y+4.5,w-9,h-9,5);c.strokeStyle='#8D58189E';c.stroke();
    c.fillStyle=UI.primary.glint;c.fillRect(x+7,y+1,w-14,1);
    c.fillStyle='#82451E';c.fillRect(x+6,y+h-2,w-12,1);
  }else{
    c.fillStyle='#FFF2D214';c.fillRect(x+3,y+1,w-6,1);
    if(style==='selected'){c.fillStyle=pigment.rim;c.fillRect(x+5,y+h-3,w-10,2);}
  }
  if(pressed){c.fillStyle=gold?'#864C161F':'#0B05054D';c.fillRect(x,y,w,h);}
  c.restore();return y+(h+depth)/2;
}

export function drawAncientPanelControl(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,pressed=false,danger=false):void{
  drawControlFace(c,x,y,w,h,danger?'danger':'secondary',pressed);
}
