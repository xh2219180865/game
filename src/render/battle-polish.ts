import { roadAngle, roadPoint, traceRoad } from './road-curve.ts';
import { CITY_DYES } from './city-ink.ts';
import { campRim } from './art.ts';
import type { BattleEvent, FactionId, Point } from '../core/types.ts';
import { factionColor } from './faction-palette.ts';
import { drawArt } from './assets.ts';

interface MarchPath {to:Point;t:number;gate:number;age:number;scale:number;mounted:boolean;chain:boolean}

/** All distances are visual. The leading soldier never leaves the simulation's progress point. */
export function marchFormation(from:Point,head:Point,angle:number,count:number,crowded=false,corridors:readonly {x:number;y:number;radius:number}[]=[],path?:MarchPath){
  if(![from.x,from.y,head.x,head.y,angle,count].every(Number.isFinite)||!Number.isSafeInteger(count)||count<=0)return [];
  const result=[{point:{...head},scale:1.08,angle}];
  if(crowded||count===1)return result;
  const length=path?Math.hypot(path.to.x-from.x,path.to.y-from.y):Math.hypot(head.x-from.x,head.y-from.y);
  if(!length)return result;
  const scale=path?.scale??1,travel=path?(path.t-path.gate)*length:length;
  const people=Math.min(count,count<10?3:count<25?5:7);
  const spacing=path?Math.min((path.mounted?11:9)*scale,length*(1-2*path.gate)*.58/(people-1)):9;
  // Successive files leave the gate at short intervals and fold together again on arrival.
  const gather=path?Math.min(1,Math.max(0,(1-path.t-path.gate)*length/(spacing*2.8))):1;
  for(let i=1;i<people;i++){
    if(path&&path.age<i*(path.mounted?48:64))break;
    const back=i*spacing*gather;
    if(back>travel||gather<.11*i)break;
    const t=path?path.t-back/length:0;
    const heading=path?roadAngle(from,path.to,t,path.chain):angle,ux=Math.cos(heading),uy=Math.sin(heading);
    const p=path?roadPoint(from,path.to,t,path.chain):{x:head.x-ux*back,y:head.y-uy*back};
    let width=1;
    for(const corridor of corridors){
      if(![corridor.x,corridor.y,corridor.radius].every(Number.isFinite)||corridor.radius<0)continue;
      const gap=Math.hypot(p.x-corridor.x,p.y-corridor.y)-corridor.radius;
      width=Math.min(width,Math.max(.12,Math.min(1,gap/18)));
    }
    const side=(i%2?-1:1)*width*(path?(path.mounted?10:8)*scale*gather:18);
    p.x-=uy*side;p.y+=ux*side;
    result.push({point:p,scale:(i<3?.97:.91)*(.7+.3*gather),angle:heading});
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
  c.save();c.setLineDash([]);c.strokeStyle='#C8593E';c.lineWidth=1.8+pulse*1.2;c.globalAlpha*=.65+pulse*.3;
  c.beginPath();c.ellipse(p.x,p.y+10,35+pulse*5,19+pulse*3,0,0,Math.PI*2);c.stroke();
  c.restore();
}

export const CAPTURE_MS=1000,CAPTURE_WAVE_MS=CAPTURE_MS;
export type CaptureChange={previous:FactionId|null|undefined;last:boolean};
const windFrames=['','-1','-2','-1'] as const;
const flagNames={P:'赤',E:'蓝',E1:'蓝',E2:'绿',E3:'黄'} as const;

/** Only the rooftop standard changes in stages. The plaque already belongs to the winner. */
export function drawCaptureFlag(c:CanvasRenderingContext2D,x:number,roof:number,owner:FactionId,change:CaptureChange,age:number,reduced:boolean,scale:number):void{
  if(age<0||![x,roof,age,scale].every(Number.isFinite)||scale<=0)return;
  const resting=reduced||age>=CAPTURE_MS,falling=!resting&&age<250;
  const faction=falling?change.previous:owner;
  if(!faction||!resting&&age===250)return;
  const progress=Math.max(0,Math.min(1,(age-250)/400));
  const emphasis=change.last?3:change.previous===null?-2:0;
  const settle=Math.min(1,Math.max(0,(age-650)/350));
  const size=scale*(resting||falling?34*.8:(34+emphasis)*(1-settle)+34*.8*settle);
  const bottom=roof+size*(.15+(falling?age/810:resting?0:-.40*(1-progress*progress)));
  c.save();
  c.globalAlpha*=falling?1-age/250:resting?1:Math.min(1,progress*5);
  const tilt=falling?age/720:resting&&!reduced?.026*Math.sin(age/330+x):0;
  if(!resting&&age>=650){
    const dip=scale*1.8*Math.sin(settle*Math.PI*2)*Math.exp(-3*settle);
    c.translate(0,dip);
  }
  if(tilt){c.translate(x,bottom);c.rotate(tilt);c.translate(-x,-bottom);}
  const wind=reduced||!resting?'':windFrames[Math.floor((age+Math.abs(x)*3)/180)%windFrames.length]!;
  c.shadowColor='#1D0F09E0';c.shadowBlur=2;c.shadowOffsetY=1;
  if(!drawArt(c,`flag-${faction}${wind}`,x-size/2,bottom-size*.7,size,size*.7,'stretch')){
    c.font='700 12px sans-serif';c.textAlign='center';c.textBaseline='middle';
    c.fillStyle='#FFE6AC';c.strokeStyle='#291A12';c.lineWidth=3;
    c.strokeText(flagNames[faction],x,bottom-size/2);c.fillText(flagNames[faction],x,bottom-size/2);
  }
  c.restore();
}

/** A faction-coloured impact precedes the standard's second wave. */
export function drawCaptureGlow(c:CanvasRenderingContext2D,p:Point,owner:FactionId,age:number,reduced:boolean,strength=1):void{
  if(![p.x,p.y,age,strength].every(Number.isFinite)||age<0||age>=CAPTURE_MS||strength<=0)return;
  if(!reduced&&age<540){
    const t=age/540,r=Math.min(60,(24+36*(1-(1-t)**3))*strength),dye=factionColor(owner);
    c.save();c.setLineDash([]);c.globalAlpha*=(1-t)**.7;
    c.shadowColor=dye;c.shadowBlur=8*(1-t);c.strokeStyle=dye;c.lineWidth=6-4*t;
    c.beginPath();c.ellipse(p.x,p.y+8*strength,r,r*.53,0,0,Math.PI*2);c.stroke();
    c.shadowBlur=0;c.lineWidth=1.6-t;c.strokeStyle='#FFE5AB';c.stroke();c.restore();
  }
  const pulse=reduced?.35:age<650?.28+.4*age/650:.68*(CAPTURE_MS-age)/350;
  c.save();c.globalAlpha*=Math.min(1,pulse*strength);
  c.translate(p.x,p.y+9);c.scale(48*strength,20*strength);c.fillStyle=groundPigment(c,owner);c.fillRect(-1,-1,2,2);c.restore();
}

/** Cosmetic time is always game time: pause freezes it and restore discards transients. */
export function captureScale(age:number,reduced=false):number{
  if(reduced||!Number.isFinite(age)||age<0||age>=200)return 1;
  const keys=[[0,1],[60,1.025],[130,.99],[200,1]] as const;
  for(let i=1;i<keys.length;i++){
    const [end,to]=keys[i]!,[start,from]=keys[i-1]!;
    if(age<=end){const t=(age-start)/(end-start),ease=t*t*(3-2*t);return from+(to-from)*ease;}
  }
  return 1;
}

const GROUND_PIGMENTS={...CITY_DYES,soil:'#281D11',target:'#CFAD6D',flash:'#E7C58B'} as const;
const groundGradients=new WeakMap<CanvasRenderingContext2D,Map<string,CanvasGradient>>();
/** Unit-space pigments are reused across positions, tiers and frames; no offscreen canvases. */
function groundPigment(c:CanvasRenderingContext2D,key:keyof typeof GROUND_PIGMENTS):CanvasGradient{
  let cache=groundGradients.get(c);if(!cache){cache=new Map();groundGradients.set(c,cache);}
  let gradient=cache.get(key);if(!gradient){
    gradient=c.createRadialGradient(0,0,0,0,0,1);
    const color=GROUND_PIGMENTS[key];
    gradient.addColorStop(0,color+(key==='flash'?'FF':'59'));
    gradient.addColorStop(.48,color+(key==='flash'?'88':'45'));
    gradient.addColorStop(1,color+'00');
    cache.set(key,gradient);
  }
  return gradient;
}
export function drawHitLight(c:CanvasRenderingContext2D,x:number,y:number,size:number):void{
  c.save();c.translate(x,y);c.scale(size,size);c.fillStyle=groundPigment(c,'flash');c.fillRect(-1,-1,2,2);c.restore();
}
export function campRingRadius(tier:number,scale:number):number{return (33+tier*2)*scale;}
export function drawCampGlow(c:CanvasRenderingContext2D,p:Point,tier:number,owner:FactionId|null,clock:number,reduced:boolean,scale=1):void{
  if(![p.x,p.y,clock,tier,scale].every(Number.isFinite)||![1,2,3].includes(tier)||scale<=0)return;
  c.save();c.translate(p.x,p.y);
  const tint=campRim(owner),r=campRingRadius(tier,scale);
  if(owner){
    c.save();c.translate(0,3*scale);c.scale(r*1.26,r*.52);c.fillStyle=groundPigment(c,owner);c.fillRect(-1,-1,2,2);c.restore();
  }
  // The road's packed-earth texture continues under the gate. Keep the inner
  // edge translucent so the terrain underneath still defines the local hue.
  c.beginPath();c.ellipse(0,scale,r,r*.33,0,0,Math.PI*2);
  c.fillStyle=owner?CITY_DYES[owner]+'59':'#8C765329';c.fill();
  c.save();c.clip();c.globalAlpha*=owner?.53:.66;
  drawArt(c,'road-dirt',-1.23*r,scale-r*.45,r*2.46,r*.9,'cover');c.restore();
  c.save();c.globalAlpha*=owner?.94:.64;
  c.strokeStyle='#2C1C10A3';c.lineWidth=owner?3.2:2.1;c.stroke();
  c.strokeStyle=tint;c.lineWidth=owner?1.95:1;c.stroke();c.restore();
  // Feather the contact shadow instead of drawing a hard disc beneath the walls.
  const radius=(27+3*tier)*scale;
  c.translate(scale,scale);c.scale(radius,radius*.5);
  c.fillStyle=groundPigment(c,'soil');c.fillRect(-1,-1,2,2);
  c.restore();
}

/** Legal strategy targets breathe in warm gold; pause and reduced motion remain deterministic. */
export function drawStrategyTarget(c:CanvasRenderingContext2D,p:Point,clock:number,reduced:boolean,scale=1):void{
  if(![p.x,p.y,clock,scale].every(Number.isFinite)||scale<=0)return;
  const pulse=reduced?.5:(1+Math.sin(clock/225))/2,r=(38+pulse*2)*scale;
  c.save();c.translate(p.x,p.y-5);c.setLineDash([]);
  c.save();c.scale(r*1.2,r*1.2);c.fillStyle=groundPigment(c,'target');c.fillRect(-1,-1,2,2);c.restore();
  c.globalAlpha*=.76+.24*pulse;
  c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.lineWidth=3.4;c.strokeStyle='#53371DBF';c.stroke();
  c.lineWidth=1.8;c.strokeStyle='#F5D493';c.stroke();
  c.strokeStyle='#FAE5B6';c.lineWidth=1.3;
  c.beginPath();c.arc(0,0,r+3,-.5,.5);c.moveTo(-(r+3)*Math.cos(.5),(r+3)*Math.sin(.5));c.arc(0,0,r+3,Math.PI-.5,Math.PI+.5);c.stroke();
  c.restore();
}

export function drawAmbushMarker(c:CanvasRenderingContext2D,p:Point,edge:Point,clock:number,reduced:boolean,scale:number,owner:FactionId='P',remaining=1,spent=false):void{
  if(![p.x,p.y,edge.x,edge.y,clock,scale,remaining].every(Number.isFinite)||scale<=0)return;
  const pulse=reduced?.5:(1+Math.sin(clock/215))/2;
  // Projected endpoints stay fixed even when the player focuses a road.
  c.save();c.translate(p.x,p.y);c.setLineDash([]);
  const x=edge.x-p.x,y=edge.y-p.y;
  c.lineCap='butt';c.lineWidth=14*scale;c.strokeStyle=spent?'#64482C80':'#743814A0';
  c.beginPath();c.moveTo(-x,-y);c.lineTo(x,y);c.stroke();
  c.lineWidth=10*scale;c.strokeStyle=spent?'#D3C09977':'#D2AE74BB';c.setLineDash([2,3]);c.stroke();
  c.setLineDash([]);c.scale(scale,scale);
  c.beginPath();c.arc(0,0,13,0,Math.PI*2);c.fillStyle='#422A1CEA';c.fill();
  c.strokeStyle='#9B6635';c.lineWidth=2;c.stroke();c.strokeStyle='#FFE297';c.lineWidth=1.6;
  c.beginPath();c.arc(0,0,13,-Math.PI/2,Math.PI*(2*Math.min(1,Math.max(0,remaining))-.5));c.stroke();
  drawArt(c,`flag-${owner}`,-10,-10,20,20);
  if(spent){c.restore();return;}
  c.globalAlpha*=.18+.27*pulse;c.beginPath();c.arc(0,0,16+3*pulse,0,Math.PI*2);c.stroke();c.restore();
}

export function drawCaptureWave(c:CanvasRenderingContext2D,p:Point,owner:FactionId,age:number,reduced:boolean,strength=1,iron=false):void{
  if(reduced||![p.x,p.y,age,strength].every(Number.isFinite)||age<0||age>=CAPTURE_WAVE_MS||strength<=0)return;
  const progress=(age-650)/(CAPTURE_WAVE_MS-650);if(progress<0)return;
  const radius=Math.min(60,(22+33*(1-(1-progress)**2))*strength),fade=1-progress;
  c.save();c.setLineDash([]);c.globalAlpha*=Math.min(1,strength*fade);
  c.strokeStyle=iron?'#352F29':factionColor(owner);c.lineWidth=(iron?3:4)*fade+.6;
  c.beginPath();c.ellipse(p.x,p.y+8*strength,Math.min(60,radius*1.08),Math.min(28,radius*.48),0,0,Math.PI*2);c.stroke();
  c.strokeStyle=iron?'#D0A15C':'#E8C986';c.lineWidth=1.2*fade+.4;c.stroke();
  c.save();c.translate(p.x,p.y+8*strength);c.scale(1,.42);c.globalAlpha*=.48;
  c.strokeStyle=iron?'#352F29':factionColor(owner);c.lineWidth=2*fade+.5;
  c.beginPath();c.arc(0,0,radius,0,Math.PI*2);c.stroke();
  c.restore();c.restore();
}

export function impactFrame(amount:number,age:number,reduced=false):{offsetX:number;rise:number;alpha:number}|null{
  if(!Number.isSafeInteger(amount)||amount<=0||!Number.isFinite(age)||age<0||age>=450)return null;
  return {offsetX:reduced||age>=150?0:Math.sin(age*Math.PI/52)*1.1*(1-age/150),rise:reduced?0:age/450*12,alpha:reduced?1:1-age/450};
}

export function drawTacticalRoute(c:CanvasRenderingContext2D,from:Point,to:Point,color:string,clock:number,reduced:boolean,valid:boolean):void{
  const dx=to.x-from.x,dy=to.y-from.y,length=Math.hypot(dx,dy);if(!Number.isFinite(length)||length<12)return;
  const start=Math.min(30/length,.3),end=1-Math.min(25/length,.25),run=(end-start)*length;
  c.save();c.lineCap='round';c.setLineDash([]);c.lineJoin='round';
  traceRoad(c,from,to,start,end);c.strokeStyle='#322317B3';c.lineWidth=5;c.stroke();
  c.strokeStyle=color;c.lineWidth=2;c.stroke();
  if(valid){
    const marks=Math.min(6,Math.max(1,Math.floor(run/32))),phase=reduced?.5:clock/820%1;
    for(let i=0;i<marks;i++){
      const t=start+(end-start)*(i+phase)/marks,p=roadPoint(from,to,t);
      c.save();c.translate(p.x,p.y);c.rotate(roadAngle(from,to,t));
      c.strokeStyle='#4E3621';c.lineWidth=4;c.beginPath();c.moveTo(-5,-4);c.lineTo(0,0);c.lineTo(-5,4);c.stroke();
      c.strokeStyle=color;c.lineWidth=2.4;c.stroke();c.restore();
    }
    const p=roadPoint(from,to,end);c.translate(p.x,p.y);c.rotate(roadAngle(from,to,end));
    c.fillStyle=color;c.beginPath();c.moveTo(7,0);c.lineTo(-3,-6);c.lineTo(-3,6);c.closePath();c.fill();
  }
  c.restore();
}

type Receipt={amount:number;at:number;owner:FactionId|null;kind:'gain'|'recruit'|'supply'|'loss'|'upgrade';slot:number;delay:number};
/** Actual committed changes only; two local receipts per city, only boosted production. */
export class TroopGains {
  private gains=new Map<string,Receipt[]>();
  reset():void{this.gains.clear();}
  consume(event:BattleEvent,owner:FactionId|null,clock:number,boosted=false,delay=0):void{
    if(!event.targetId||!Number.isFinite(clock))return;
    if(event.type==='capture'){this.gains.delete(event.targetId);return;}
    let amount=event.amount??0,kind:Receipt['kind'];
    if(!Number.isSafeInteger(amount)||!amount)return;
    if(event.type==='garrison-change')kind=amount>0?'gain':'loss';
    else if(event.type==='garrison-loss'||event.type==='upgrade'){if(amount<0)return;amount=-amount;kind=event.type==='upgrade'?'upgrade':'loss';}
    else if(event.type==='card'&&amount>0&&(event.reason==='supply'||event.reason==='mobilize'&&event.combo==='muster'))kind='supply';
    else if(event.type==='production'&&boosted&&amount>0)kind='recruit';
    else return;
    const list=this.gains.get(event.targetId)??[];
    for(let i=list.length-1;i>=0;i--)if(list[i]!.owner!==owner||clock<list[i]!.at||clock-list[i]!.at>=700+list[i]!.delay)list.splice(i,1);
    const old=kind!=='upgrade'&&list.find(f=>f.kind===kind&&f.delay===delay&&clock-f.at<400);
    if(old){if(Number.isSafeInteger(old.amount+amount))old.amount+=amount;}
    else {
      if(list.length===2){
        const disposable=list.findIndex(f=>f.kind!=='upgrade'&&(f.kind!=='supply'||kind==='upgrade'));
        if(disposable<0)return;
        list.splice(disposable,1);
      }
      list.push({amount,at:clock,owner,kind,delay,slot:list.some(f=>f.slot===0)?1:0});
    }
    this.gains.set(event.targetId,list);
    if(this.gains.size>32)this.gains.delete(this.gains.keys().next().value!);
  }
  frames(id:string,owner:FactionId|null,clock:number):readonly Receipt[]{
    const list=this.gains.get(id);if(!list)return [];
    for(let i=list.length-1;i>=0;i--)if(list[i]!.owner!==owner||clock<list[i]!.at||clock-list[i]!.at>=700+list[i]!.delay)list.splice(i,1);
    if(!list.length)this.gains.delete(id);return list;
  }
}
