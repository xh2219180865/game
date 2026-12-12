import type { FactionId, Point } from '../core/types.ts';
import { PLAQUE, plaquePigment } from './plaque-material.ts';

/** Only the separate army standard waves. The frame and number share one fixed centre. */
export function drawArmyPennant(ctx:CanvasRenderingContext2D,rect:{x:number;y:number;w:number;h:number},anchor:Point,faction:FactionId,count:number,hit:number,inspired=false):void {
  const {x,y,w,h}=rect;
  if(![x,y,w,h,x+w,y+h,anchor.x,anchor.y].every(Number.isFinite)||w<28||h<16||
    !Number.isSafeInteger(count)||count<0||!Number.isSafeInteger(hit)||hit<0||!['P','E','E1','E2','E3'].includes(faction))return;
  ctx.save();
  ctx.setLineDash([]);ctx.shadowBlur=0;ctx.shadowOffsetX=0;ctx.shadowOffsetY=0;ctx.lineCap='round';ctx.lineJoin='round';
  // A short staff joins the nearby banner to the leader's shoulder, not the ground below their feet.
  const shoulder={x:anchor.x,y:anchor.y-20};
  const edge={x:Math.max(x,Math.min(x+w,shoulder.x)),y:Math.max(y+3,Math.min(y+h-3,shoulder.y))};
  const dx=shoulder.x-edge.x,dy=shoulder.y-edge.y,distance=Math.hypot(dx,dy);
  if(distance>3&&distance<=24){
    const length=Math.min(18,distance-3);
    ctx.strokeStyle='#728373';ctx.lineWidth=.8;ctx.beginPath();ctx.moveTo(edge.x,edge.y);
    ctx.lineTo(edge.x+dx/distance*length,edge.y+dy/distance*length);ctx.stroke();
  }
  const top=y+3,bottom=y+h-3,mid=y+h/2;
  ctx.fillStyle=hit>0?'#D8BDA1':plaquePigment(faction)[0];ctx.strokeStyle=hit>0?'#9C6245':inspired?'#DBA34C':'#9A825A';ctx.lineWidth=inspired?1.5:.7;
  ctx.beginPath();ctx.moveTo(x+2,top);ctx.lineTo(x+w-1,top);ctx.lineTo(x+w-3,mid);ctx.lineTo(x+w-1,bottom);ctx.lineTo(x+2,bottom);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.font=`600 ${Math.min(14,h-10)}px monospace`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=hit>0?'#3E382B':PLAQUE.paper;
  ctx.fillText(String(count),x+w/2,mid,w-10);
  ctx.restore();
}
