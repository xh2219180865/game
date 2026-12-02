import type { BattleEvent, FactionId, Point } from '../core/types.ts';
import { factionColor } from './faction-palette.ts';

/** Cosmetic time is always game time: pause freezes it and restore discards transients. */
export function captureScale(age:number,reduced=false):number{
  if(reduced||!Number.isFinite(age)||age<0||age>=420)return 1;
  const keys=[[0,1],[120,1.2],[260,.95],[420,1]] as const;
  for(let i=1;i<keys.length;i++){
    const [end,to]=keys[i]!,[start,from]=keys[i-1]!;
    if(age<=end){const t=(age-start)/(end-start),ease=t*t*(3-2*t);return from+(to-from)*ease;}
  }
  return 1;
}

export function drawCampGlow(c:CanvasRenderingContext2D,p:Point,tier:number,owner:FactionId|null,clock:number,reduced:boolean):void{
  if(![p.x,p.y,clock,tier].every(Number.isFinite)||![1,2,3].includes(tier))return;
  const radius=24+tier*5,color=factionColor(owner),phase=reduced?0:clock/2600;
  c.save();c.translate(p.x,p.y+12);c.scale(1,.38);c.setLineDash([]);
  c.fillStyle=color;c.globalAlpha*=.10;c.beginPath();c.arc(0,0,radius,0,Math.PI*2);c.fill();
  c.globalAlpha*=2.6;c.strokeStyle=color;c.lineWidth=2;c.beginPath();c.arc(0,0,radius,0,Math.PI*2);c.stroke();
  c.rotate(phase);c.globalAlpha*=1.3;c.lineWidth=2.5;
  for(const start of [0,Math.PI]){c.beginPath();c.arc(0,0,radius,start,start+.65);c.stroke();}c.restore();
}

export function drawCaptureWave(c:CanvasRenderingContext2D,p:Point,owner:FactionId,age:number,reduced:boolean):void{
  if(reduced||![p.x,p.y,age].every(Number.isFinite)||age<0||age>=620)return;
  const progress=age/620;
  c.save();c.setLineDash([]);c.strokeStyle=factionColor(owner)+'99';c.globalAlpha*=1-progress;c.lineWidth=3*(1-progress)+.5;
  c.beginPath();c.arc(p.x,p.y,40*1.5*progress,0,Math.PI*2);c.stroke();c.restore();
}

export function impactFrame(amount:number,age:number,reduced=false):{offsetX:number;rise:number;alpha:number}|null{
  if(!Number.isSafeInteger(amount)||amount<=0||!Number.isFinite(age)||age<0||age>=450)return null;
  return {offsetX:reduced||age>=150?0:Math.sin(age*Math.PI/20)*2*(1-age/150),rise:reduced?0:age/450*18,alpha:reduced?1:1-age/450};
}

/** Cosmetic squad beads follow the real head; never place one before departure or beyond its destination. */
export function drawMarchDots(c:CanvasRenderingContext2D,from:Point,to:Point,head:Point,owner:FactionId,count:number,clock:number,reduced:boolean):void{
  if(![from.x,from.y,to.x,to.y,head.x,head.y,count,clock].every(Number.isFinite)||!Number.isSafeInteger(count)||count<=0)return;
  const length=Math.hypot(to.x-from.x,to.y-from.y);if(length<1)return;
  const ux=(to.x-from.x)/length,uy=(to.y-from.y)/length,travel=Math.max(0,Math.min(length,(head.x-from.x)*ux+(head.y-from.y)*uy));
  const dots=Math.max(3,Math.min(5,Math.ceil(count/10)));
  c.save();const opacity=c.globalAlpha;c.fillStyle=factionColor(owner);c.shadowColor=factionColor(owner);c.shadowBlur=reduced?0:3;
  for(let i=0;i<dots;i++){
    const at=travel-5-i*5;if(at<1)continue;const sway=reduced?0:Math.sin(clock/110-i*.8)*1.7;
    c.globalAlpha=opacity*(.75-i*.08);c.beginPath();c.arc(from.x+ux*at-uy*sway,from.y+uy*at+ux*sway,1.7-i*.1,0,Math.PI*2);c.fill();
  }
  c.restore();
}

export function drawTacticalRoute(c:CanvasRenderingContext2D,from:Point,to:Point,color:string,clock:number,reduced:boolean,valid:boolean):void{
  const dx=to.x-from.x,dy=to.y-from.y,length=Math.hypot(dx,dy);if(!Number.isFinite(length)||length<12)return;
  const ux=dx/length,uy=dy/length,start=Math.min(30,length*.3),end=Math.min(25,length*.25),run=length-start-end;
  c.save();c.translate(from.x+ux*start,from.y+uy*start);c.rotate(Math.atan2(dy,dx));c.lineCap='round';
  c.strokeStyle=color;c.globalAlpha*=valid?.20:.12;c.lineWidth=8;c.beginPath();c.moveTo(0,0);c.lineTo(run,0);c.stroke();
  c.restore();c.save();c.translate(from.x+ux*start,from.y+uy*start);c.rotate(Math.atan2(dy,dx));c.lineCap='round';
  c.strokeStyle=color;c.lineWidth=2;c.setLineDash([7,6]);c.lineDashOffset=reduced?0:-clock/55;
  c.beginPath();c.moveTo(0,0);c.lineTo(run,0);c.stroke();c.setLineDash([]);
  if(valid){
    for(let i=0;i<3;i++){
      const t=(i/3+(reduced?0:clock/1400))%1,x=run*t;
      c.fillStyle='#FFF1C8';c.beginPath();c.arc(x,0,1.8,0,Math.PI*2);c.fill();
    }
    c.fillStyle=color;c.beginPath();c.moveTo(run+6,0);c.lineTo(run-2,-5);c.lineTo(run-2,5);c.closePath();c.fill();
  }
  c.restore();
}

type Gain={amount:number;at:number;owner:FactionId|null};
export class TroopGains {
  private gains=new Map<string,Gain>();
  reset():void{this.gains.clear();}
  consume(event:BattleEvent,owner:FactionId|null,clock:number):void{
    if(!event.targetId||!Number.isFinite(clock))return;
    if(event.type==='capture'){this.gains.delete(event.targetId);return;}
    if(!['production','garrison-change'].includes(event.type)&&!(event.type==='card'&&event.reason==='supply'))return;
    const amount=event.amount??0;if(!Number.isSafeInteger(amount)||amount<=0)return;
    const old=this.gains.get(event.targetId),merge=old&&old.owner===owner&&clock-old.at>=0&&clock-old.at<350;
    const total=amount+(merge?old.amount:0);if(!Number.isSafeInteger(total))return;
    this.gains.set(event.targetId,{amount:total,at:merge?old.at:clock,owner});
    if(this.gains.size>32)this.gains.delete(this.gains.keys().next().value!);
  }
  frame(id:string,owner:FactionId|null,clock:number):{amount:number;rise:number;alpha:number}|null{
    const gain=this.gains.get(id);if(!gain)return null;const age=clock-gain.at;
    if(gain.owner!==owner||age<0||age>=700){this.gains.delete(id);return null;}
    return {amount:gain.amount,rise:age/700*18,alpha:1-age/700};
  }
}
