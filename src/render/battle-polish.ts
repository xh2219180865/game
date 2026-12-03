import type { BattleEvent, FactionId, Point } from '../core/types.ts';
import { factionColor } from './faction-palette.ts';
import { flag } from './art.ts';

/** A bounded visual formation, not one sprite per simulated soldier. Its head stays authoritative. */
export function marchFormation(from:Point,head:Point,angle:number,count:number,crowded=false,corridors:readonly {x:number;y:number;radius:number}[]=[]):{point:Point;scale:number}[]{
  if(![from.x,from.y,head.x,head.y,angle,count].every(Number.isFinite)||!Number.isSafeInteger(count)||count<=0)return [];
  const travel=Math.hypot(head.x-from.x,head.y-from.y),ux=Math.cos(angle),uy=Math.sin(angle);
  const people=crowded?1:Math.min(7,count<5?1:count<10?3:count<25?5:7);
  const result=[{point:{...head},scale:crowded?1:1.35}];
  for(let i=1;i<people;i++){
    const row=people===3?1:Math.floor((i-1)/3)+1;let back=row*22;
    let width=1;
    for(const corridor of corridors){
      if(![corridor.x,corridor.y,corridor.radius].every(Number.isFinite)||corridor.radius<0)continue;
      const gap=Math.abs((head.x-ux*back-corridor.x)*ux+(head.y-uy*back-corridor.y)*uy)-corridor.radius;
      width=Math.min(width,Math.max(.12,Math.min(1,gap/18)));
    }
    // File into the actual bridge approach; the leading soldier and arrival clock never move.
    back+=((i-1)%3)*8*(1-width);if(back>travel)continue;
    const side=(people===3?(i===1?-13:13):((i-1)%3-1)*18)*width;
    result.push({point:{x:head.x-ux*back-uy*side,y:head.y-uy*back+ux*side},scale:1.25});
  }
  return result;
}

/** Directional warning at the real destination; no invented fighting along the road. */
export function drawIncomingFront(c:CanvasRenderingContext2D,target:Point,from:Point,eta:number,clock:number,reduced:boolean):void{
  if(![target.x,target.y,from.x,from.y,eta,clock].every(Number.isFinite)||eta<0||eta>2500)return;
  const angle=Math.atan2(from.y-target.y,from.x-target.x);
  c.save();c.translate(target.x,target.y+9);c.rotate(angle);c.setLineDash([]);
  c.globalAlpha*=reduced?.8:.65+.2*Math.sin(clock/130);c.strokeStyle='#F4C483';c.lineWidth=6;
  c.beginPath();c.arc(0,0,38,-.55,.55);c.stroke();c.strokeStyle='#A33225';c.lineWidth=3;c.stroke();
  c.restore();
}

/** Warning remains legible when motion is reduced; no full-screen flash or shake. */
export function drawThreatRing(c:CanvasRenderingContext2D,p:Point,clock:number,reduced:boolean,emphasized:boolean):void{
  if(![p.x,p.y,clock].every(Number.isFinite))return;
  const pulse=reduced||!emphasized?0:(1+Math.sin(clock*Math.PI/600))/2;
  c.save();c.setLineDash([]);c.strokeStyle='#FF6955';c.lineWidth=2+pulse*2;c.globalAlpha*=.65+pulse*.3;
  c.beginPath();c.ellipse(p.x,p.y+10,35+pulse*5,19+pulse*3,0,0,Math.PI*2);c.stroke();
  c.restore();
}

/** A planted standard persists long enough to connect the contact with its actual new owner. */
export function drawCaptureStandard(c:CanvasRenderingContext2D,p:Point,owner:FactionId,age:number,reduced:boolean):void{
  if(![p.x,p.y,age].every(Number.isFinite)||age<0||age>=1600)return;
  c.save();c.globalAlpha*=reduced?1:Math.min(1,(1600-age)/350);
  const lift=reduced?0:Math.max(0,1-age/260)*12;
  flag(c,p.x+27,p.y+8-lift,owner==='P'?14:10,owner);c.restore();
}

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
  const radius=24+tier*5,color=factionColor(owner);
  c.save();c.translate(p.x,p.y+12);c.scale(1,.38);c.setLineDash([]);
  c.fillStyle='#30271E';c.globalAlpha*=.12;c.beginPath();c.ellipse(4,4,radius+3,radius*.8,0,0,Math.PI*2);c.fill();
  c.strokeStyle=color;c.globalAlpha*=1.6;c.lineWidth=2;
  c.beginPath();c.arc(0,0,radius,.3,1.2);c.stroke();c.restore();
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

export function drawTacticalRoute(c:CanvasRenderingContext2D,from:Point,to:Point,color:string,clock:number,reduced:boolean,valid:boolean):void{
  const dx=to.x-from.x,dy=to.y-from.y,length=Math.hypot(dx,dy);if(!Number.isFinite(length)||length<12)return;
  const ux=dx/length,uy=dy/length,start=Math.min(30,length*.3),end=Math.min(25,length*.25),run=length-start-end;
  c.save();c.translate(from.x+ux*start,from.y+uy*start);c.rotate(Math.atan2(dy,dx));c.lineCap='round';
  c.strokeStyle=color;c.globalAlpha*=valid?.20:.12;c.lineWidth=8;c.beginPath();c.moveTo(0,0);c.lineTo(run,0);c.stroke();
  c.restore();c.save();c.translate(from.x+ux*start,from.y+uy*start);c.rotate(Math.atan2(dy,dx));c.lineCap='round';
  c.strokeStyle=color;c.lineWidth=2;c.setLineDash([7,6]);c.lineDashOffset=reduced?0:-clock/55;
  c.beginPath();c.moveTo(0,0);c.lineTo(run,0);c.stroke();c.setLineDash([]);
  if(valid){
    const marks=Math.min(5,Math.max(1,Math.floor(run/28)));
    for(let i=0;i<marks;i++){
      const x=run*(i+.5)/marks;c.save();c.globalAlpha*=reduced?.85:.65+.35*Math.cos(clock/170-i*1.5);
      c.strokeStyle='#392A20';c.lineWidth=4;c.beginPath();c.moveTo(x-5,-4);c.lineTo(x,0);c.lineTo(x-5,4);c.stroke();
      c.strokeStyle=color;c.lineWidth=2;c.stroke();c.restore();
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
    // Routine growth is already visible in the authoritative badge. Reserve floating gains for orders/reinforcements.
    if(event.type!=='garrison-change'&&!(event.type==='card'&&event.reason==='supply'))return;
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
