import { drawPanelFrame } from './assets.ts';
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

/** Crisp recessed controls; keep the hit target in the view, independent of decoration. */
export function drawAncientPanelControl(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,pressed=false,danger=false):void{
  ctx.save();ctx.shadowBlur=0;
  chamfer(ctx,x+.5,y+.5,w-1,h-1,3);
  const shade=ctx.createLinearGradient(x,y,x,y+h);
  shade.addColorStop(0,danger?'#542D22':pressed?'#51402A':'#33291F');shade.addColorStop(.5,danger?'#351A16':'#211A14');shade.addColorStop(1,'#17120F');ctx.fillStyle=shade;ctx.fill();
  ctx.strokeStyle=pressed?'#9c7e44':'#6e5d44';ctx.lineWidth=1;ctx.stroke();
  if(pressed){ctx.strokeStyle='#D7B57370';ctx.lineWidth=2;chamfer(ctx,x+2.5,y+2.5,w-5,h-5,3);ctx.stroke();}
  ctx.strokeStyle=pressed?'#D5B370':'#8D714B';ctx.lineWidth=.8;
  for(const [cx,cy,dx,dy]of [[x+5,y+5,1,1],[x+w-5,y+5,-1,1],[x+5,y+h-5,1,-1],[x+w-5,y+h-5,-1,-1]]){ctx.beginPath();ctx.moveTo(cx!+dx!*7,cy!);ctx.lineTo(cx!,cy!);ctx.lineTo(cx!,cy!+dy!*5);ctx.stroke();}
  ctx.strokeStyle='#140f0a';ctx.beginPath();ctx.moveTo(x+4,y+2);ctx.lineTo(x+w-4,y+2);ctx.stroke();
  ctx.restore();
}
