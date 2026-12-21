import { drawMobileIcon, type MobileIcon } from './mobile-icons.ts';

/** A slim bronze rim around a dark patinated face; the caller owns the touch target. */
export function drawGameControl(ctx:CanvasRenderingContext2D,x:number,y:number,size:number,icon:MobileIcon,pressed=false):void{
  if(![x,y,size,x+size,y+size].every(Number.isFinite)||size<=0)return;
  ctx.save();ctx.translate(x,y);ctx.scale(size,size);
  ctx.setLineDash([]);ctx.lineJoin='round';ctx.lineCap='round';
  ctx.shadowBlur=0;ctx.shadowOffsetX=0;ctx.shadowOffsetY=0;
  const dy=pressed?.025:0;
  const circle=(cy:number,r:number,color:string):void=>{
    ctx.beginPath();ctx.arc(.5,cy,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
  };
  circle(.525,.45,'#51483A');
  circle(.49+dy,.449,'#AA8C60');
  circle(.49+dy,.415,'#5A5040');
  const face=ctx.createLinearGradient(0,.08,0,.90);
  face.addColorStop(0,pressed?'#514D40':'#756C55');face.addColorStop(1,pressed?'#48463B':'#504C40');
  ctx.beginPath();ctx.arc(.5,.49+dy,.386,0,Math.PI*2);ctx.fillStyle=face;ctx.fill();
  ctx.beginPath();ctx.arc(.5,.49+dy,.425,Math.PI*1.12,Math.PI*1.87);
  ctx.strokeStyle=pressed?'#9E875F':'#D9BF8C';ctx.lineWidth=.018;ctx.stroke();
  ctx.beginPath();ctx.arc(.5,.49+dy,.383,Math.PI*.08,Math.PI*.87);
  ctx.strokeStyle='#383C34';ctx.lineWidth=.016;ctx.stroke();
  drawMobileIcon(ctx,.5,.49+dy,.52,icon,pressed?'#E1DFC4':'#FFF4D7');
  ctx.restore();
}
