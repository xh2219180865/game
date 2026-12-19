import { CITY_DYES } from './city-ink.ts';
import type { BattleEvent, FactionId, Point } from '../core/types.ts';
import { factionColor } from './faction-palette.ts';
import { drawArt } from './assets.ts';
import type { BannerId } from '../core/cosmetics.ts';
import { drawBannerCaptureBurst, drawRankBannerArt } from './cosmetics.ts';

/** A bounded visual formation, not one sprite per simulated soldier. Its head stays authoritative. */
export function marchFormation(from:Point,head:Point,angle:number,count:number,crowded=false,corridors:readonly {x:number;y:number;radius:number}[]=[]):{point:Point;scale:number}[]{
  if(![from.x,from.y,head.x,head.y,angle,count].every(Number.isFinite)||!Number.isSafeInteger(count)||count<=0)return [];
  const travel=Math.hypot(head.x-from.x,head.y-from.y),ux=Math.cos(angle),uy=Math.sin(angle);
  const people=crowded?1:Math.min(7,count<5?1:count<15?3:count<45?5:7);
  const result=[{point:{...head},scale:crowded?1:1.46}];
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
    result.push({point:{x:head.x-ux*back-uy*side,y:head.y-uy*back+ux*side},scale:1.32});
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

export const CAPTURE_MS=1000,CAPTURE_WAVE_MS=CAPTURE_MS;
export type CaptureChange={previous:FactionId|null|undefined;last:boolean};
const flagNames={P:'赤',E:'蓝',E1:'蓝',E2:'绿',E3:'黄'} as const;

/** Only the rooftop standard changes in stages. The plaque already belongs to the winner. */
export function drawCaptureFlag(c:CanvasRenderingContext2D,x:number,roof:number,owner:FactionId,change:CaptureChange,age:number,reduced:boolean,scale:number,banner:BannerId='plain'):void{
  if(age<0||![x,roof,age,scale].every(Number.isFinite)||scale<=0)return;
  const resting=reduced||age>=CAPTURE_MS,falling=!resting&&age<250;
  const faction=falling?change.previous:owner;
  if(!faction||!resting&&age===250)return;
  const progress=Math.max(0,Math.min(1,(age-250)/400));
  const emphasis=change.last?4:change.previous===null?-4:0;
  const settle=Math.min(1,Math.max(0,(age-650)/350));
  const size=scale*(resting||falling?34*.8:(34+emphasis)*(1-settle)+34*.8*settle);
  const bottom=roof+size*(.16+(falling?age/400:resting?0:-.72*(1-progress*progress)));
  if(!resting&&age>=650&&faction==='P')drawBannerCaptureBurst(c,x,bottom,banner,220+(age-650)*380/350,false,scale);
  c.save();
  c.globalAlpha*=falling?1-age/250:resting?1:Math.min(1,progress*5);
  const frame=Math.floor(age/240)%4;
  const tilt=falling?age/250:resting&&!reduced?[0,.06,0,-.06][frame]!:0;
  if(!resting&&age>=650){
    const bounce=.25*Math.cos(settle*Math.PI*3)*Math.exp(-4*settle);
    c.translate(x,bottom);c.scale(1+bounce*.65,1-bounce);c.translate(-x,-bottom);
  }
  if(tilt){c.translate(x,bottom);c.rotate(tilt);c.translate(-x,-bottom);}
  c.shadowColor='#24170F';c.shadowBlur=2;c.shadowOffsetY=1;
  const drewRank=faction==='P'&&drawRankBannerArt(c,x-size/2,bottom-size,size,size,banner,age,reduced,'bottom');
  if(!drewRank&&!drawArt(c,`flag-${faction}`,x-size/2,bottom-size,size,size)){
    c.font='700 12px sans-serif';c.textAlign='center';c.textBaseline='middle';
    c.fillStyle='#FFE6AC';c.strokeStyle='#291A12';c.lineWidth=3;
    c.strokeText(flagNames[faction],x,bottom-size/2);c.fillText(flagNames[faction],x,bottom-size/2);
  }
  c.restore();
}

/** The closing pulse follows the raised standard. Keep a constant tint in quiet mode. */
export function drawCaptureGlow(c:CanvasRenderingContext2D,p:Point,owner:FactionId,age:number,reduced:boolean,strength=1):void{
  if(![p.x,p.y,age,strength].every(Number.isFinite)||age<0||age>=CAPTURE_MS||strength<=0)return;
  const pulse=reduced?.54:age<650?.36+.6*age/650:.96*(CAPTURE_MS-age)/350;
  c.save();c.globalAlpha*=Math.min(1,pulse*strength);
  c.translate(p.x,p.y+9);c.scale(48*strength,20*strength);c.fillStyle=groundPigment(c,owner);c.fillRect(-1,-1,2,2);c.restore();
}

/** Cosmetic time is always game time: pause freezes it and restore discards transients. */
export function captureScale(age:number,reduced=false):number{
  if(reduced||!Number.isFinite(age)||age<0||age>=200)return 1;
  const keys=[[0,1],[60,1.07],[130,.97],[200,1]] as const;
  for(let i=1;i<keys.length;i++){
    const [end,to]=keys[i]!,[start,from]=keys[i-1]!;
    if(age<=end){const t=(age-start)/(end-start),ease=t*t*(3-2*t);return from+(to-from)*ease;}
  }
  return 1;
}

const GROUND_PIGMENTS={...CITY_DYES,soil:'#211911',target:'#C1A16A',flash:'#FFFFFF'} as const;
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
  if(owner){
    const radius=campRingRadius(tier,scale)*1.28;
    c.save();c.globalAlpha*=.92;c.translate(0,12);c.scale(radius,radius*.42);c.fillStyle=groundPigment(c,owner);c.fillRect(-1,-1,2,2);c.restore();
  }
  // Feather the contact shadow instead of drawing a hard disc beneath the walls.
  const radius=(27+3*tier)*scale;
  c.translate(2*scale,3*scale);c.scale(radius,radius*.5);
  c.fillStyle=groundPigment(c,'soil');c.fillRect(-1,-1,2,2);
  c.restore();
}

/** Legal strategy targets breathe in warm gold; pause and reduced motion remain deterministic. */
export function drawStrategyTarget(c:CanvasRenderingContext2D,p:Point,clock:number,reduced:boolean,scale=1):void{
  if(![p.x,p.y,clock,scale].every(Number.isFinite)||scale<=0)return;
  const pulse=reduced?.5:(1+Math.sin(clock/115))/2,r=(39+pulse*5)*scale;
  c.save();c.translate(p.x,p.y-5);c.setLineDash([]);
  c.save();c.scale(r*1.4,r*1.4);c.fillStyle=groundPigment(c,'target');c.fillRect(-1,-1,2,2);c.restore();
  c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.lineWidth=3;c.strokeStyle='#593010BC';c.stroke();
  c.shadowColor='#FFAC2E';c.shadowBlur=reduced?0:3+8*pulse;
  c.lineWidth=1.3;c.strokeStyle='#FFDB82';c.stroke();c.shadowBlur=0;c.rotate(reduced?0:clock/1650);
  c.globalAlpha*=.78+.22*pulse;c.strokeStyle='#FFF1AB';c.fillStyle='#FFDA6F';c.lineWidth=2.5;
  for(let i=0;i<4;i++){
    c.rotate(Math.PI/2);c.beginPath();c.arc(0,0,r+3,-.35,.35);c.stroke();
    c.beginPath();c.moveTo(r+6,-4);c.lineTo(r-4,0);c.lineTo(r+6,4);c.closePath();c.fill();
  }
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
  c.lineWidth=10*scale;c.strokeStyle=spent?'#FFE4A18C':'#FFCA78DE';c.setLineDash([2,3]);c.stroke();
  c.setLineDash([]);c.scale(scale,scale);
  c.beginPath();c.arc(0,0,13,0,Math.PI*2);c.fillStyle='#422A1CEA';c.fill();
  c.strokeStyle='#9B6635';c.lineWidth=2;c.stroke();c.strokeStyle='#FFE297';c.lineWidth=1.6;
  c.beginPath();c.arc(0,0,13,-Math.PI/2,Math.PI*(2*Math.min(1,Math.max(0,remaining))-.5));c.stroke();
  drawArt(c,`flag-${owner}`,-10,-10,20,20);
  if(spent){c.restore();return;}
  c.globalAlpha*=.25+.45*pulse;c.beginPath();c.arc(0,0,16+3*pulse,0,Math.PI*2);c.stroke();c.restore();
}

export function drawCaptureWave(c:CanvasRenderingContext2D,p:Point,owner:FactionId,age:number,reduced:boolean,strength=1,iron=false):void{
  if(reduced||![p.x,p.y,age,strength].every(Number.isFinite)||age<0||age>=CAPTURE_WAVE_MS||strength<=0)return;
  const progress=(age-650)/(CAPTURE_WAVE_MS-650);if(progress<0)return;
  const radius=(18+42*(1-(1-progress)**2))*strength,fade=1-progress;
  c.save();c.setLineDash([]);c.globalAlpha*=Math.min(1,strength*fade);
  c.strokeStyle=iron?'#352F29':factionColor(owner);c.lineWidth=(iron?7:4.5)*fade+.6;
  c.beginPath();c.ellipse(p.x,p.y+8*strength,Math.min(60,radius*1.08),Math.min(28,radius*.48),0,0,Math.PI*2);c.stroke();
  c.strokeStyle=iron?'#D0A15C':'#FFE8A8';c.lineWidth=1.6*fade+.4;c.stroke();
  c.strokeStyle=iron?'#352F29':factionColor(owner);c.lineWidth=5*fade+.5;
  c.beginPath();c.arc(p.x,p.y,radius,0,Math.PI*2);c.stroke();
  c.strokeStyle=iron?'#D0A15C':'#FFE8A8';c.lineWidth=1.2;c.stroke();c.restore();
}

export function impactFrame(amount:number,age:number,reduced=false):{offsetX:number;rise:number;alpha:number}|null{
  if(!Number.isSafeInteger(amount)||amount<=0||!Number.isFinite(age)||age<0||age>=450)return null;
  return {offsetX:reduced||age>=150?0:Math.sin(age*Math.PI/20)*2*(1-age/150),rise:reduced?0:age/450*18,alpha:reduced?1:1-age/450};
}

export function drawTacticalRoute(c:CanvasRenderingContext2D,from:Point,to:Point,color:string,clock:number,reduced:boolean,valid:boolean):void{
  const dx=to.x-from.x,dy=to.y-from.y,length=Math.hypot(dx,dy);if(!Number.isFinite(length)||length<12)return;
  const ux=dx/length,uy=dy/length,start=Math.min(30,length*.3),end=Math.min(25,length*.25),run=length-start-end;
  c.save();c.translate(from.x+ux*start,from.y+uy*start);c.rotate(Math.atan2(dy,dx));c.lineCap='round';
  c.setLineDash([]);c.lineJoin='round';
  c.beginPath();c.moveTo(0,0);c.lineTo(run,0);c.strokeStyle='#472C1F9C';c.lineWidth=5;c.stroke();
  c.strokeStyle=color;c.lineWidth=2.5;c.stroke();
  if(valid){
    const marks=Math.min(9,Math.max(1,Math.floor(run/21))),phase=reduced?.5:clock/440%1;
    for(let i=0;i<marks;i++){
      const x=run*(i+phase)/marks;
      c.strokeStyle='#6A3219';c.lineWidth=5;c.beginPath();c.moveTo(x-5,-4);c.lineTo(x,0);c.lineTo(x-5,4);c.stroke();
      c.strokeStyle='#FFE9A8';c.lineWidth=2.6;c.stroke();
    }
    c.fillStyle='#FFE59A';c.beginPath();c.moveTo(run+7,0);c.lineTo(run-3,-6);c.lineTo(run-3,6);c.closePath();c.fill();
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
    else if(event.type==='card'&&event.reason==='supply'&&amount>0)kind='supply';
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
