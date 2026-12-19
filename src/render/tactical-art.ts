import type { SkinId } from '../core/cosmetics.ts';
import type { Battle, BattleEvent, FactionId, Point, TroopType } from '../core/types.ts';
import type { Rect } from './battle-presentation.ts';
import {drawArt} from './assets.ts';
import {roadKind} from '../core/topology.ts';
import {linkedShips,SPREAD} from '../core/chibi.ts';
import { battleMap } from '../core/maps.ts';
import { arrow, factionColor, marchingSoldier } from './art.ts';

export function tacticalDuration(type:BattleEvent['type']):number {
  return type==='capture'?800:type==='dispatch'?450:type==='tower-shot'||type==='volley'?300:type==='arrival'?550:600;
}

// Project the fixed icon onto the road. Only shorten the approach facing it.
function roadInset(origin:Point,ux:number,uy:number,padding:number,arrow?:Rect):number{
  if(!arrow)return padding;
  const radius=arrow.w/2,dx=arrow.x+radius-origin.x,dy=arrow.y+radius-origin.y;
  // The 28-unit approach includes an 8-unit shoulder and its offset shadow.
  if(Math.abs(dx*uy-dy*ux)>radius+padding*10/28)return padding;
  return Math.max(padding,dx*ux+dy*uy+radius+3);
}

/** Interior span for road targeting, independent of the painted surface. */
export function roadSegment(from:Point,to:Point,padding:number,fromArrow?:Rect,toArrow?:Rect):{from:Point;to:Point}|null {
  const length=Math.hypot(to.x-from.x,to.y-from.y);
  if(!Number.isFinite(length)||length<=padding*2)return null;
  const x=(to.x-from.x)/length,y=(to.y-from.y)/length;
  const start=roadInset(from,x,y,padding,fromArrow),end=roadInset(to,-x,-y,padding,toArrow);
  // Keep even the shortest playable link visible on a compact board.
  const available=Math.max(0,length-2*padding-1);
  const a=Math.min(start,padding+available),z=Math.min(end,2*padding+available-a);
  return {from:{x:from.x+x*a,y:from.y+y*a},to:{x:to.x-x*z,y:to.y-y*z}};
}

// Orient the normal consistently, even if fire travels in the opposite direction.
export function roadPoint(a:Point,b:Point,t:number,chain=false):Point{
  const dx=b.x-a.x,dy=b.y-a.y;
  const bend=4*t*(1-t)*(chain?.052:.063)*((dy||dx)>0?1:-1);
  return {x:a.x+t*dx-dy*bend,y:a.y+t*dy+dx*bend};
}

type Fuse={point:Point;due:number;smoke?:number};
export class ChainFire{
  private readonly active=new Map<string,Fuse>();
  reset(){this.active.clear();}
  slots(b:Battle){
    // At most two live neighbours. Each fireball has a five-spark tail.
    return (b.fireWarnings?.length??0)*6+this.active.size;
  }
  draw(c:CanvasRenderingContext2D,b:Battle,point:(p:Point)=>Point,reduced:boolean){
    const now=b.gameMs,warnings=b.fireWarnings??[];
    for(const [id,fuse] of this.active){
      if(warnings.some(w=>w.targetId===id&&w.atMs===fuse.due))continue;
      if(reduced||(fuse.smoke===undefined&&now>=fuse.due)){this.active.delete(id);continue;}
      fuse.smoke??=now;
      const t=(now-fuse.smoke)/360;
      if(t>=1||t<0){this.active.delete(id);continue;}
      const {x,y}=fuse.point;
      c.save();c.translate(x+5*t,y-18*t);c.globalAlpha*=1-t;
      const puff=c.createRadialGradient(0,0,1,0,0,6+8*t);
      puff.addColorStop(0,'#DAE7E5DB');puff.addColorStop(1,'#8DA6AA00');
      c.fillStyle=puff;c.fillRect(-14,-14,28,28);c.restore();
    }
    for(const w of warnings){
      const source=b.camps.find(a=>a.id===w.sourceId),target=b.camps.find(a=>a.id===w.targetId);
      if(!source||!target||now>=w.atMs)continue;
      const from=point(source),to=point(target);
      const t=reduced?.5:Math.max(0,1-(w.atMs-now)/SPREAD.delayMs);
      const p=roadPoint(from,to,.14+.67*t,true);
      const active=this.active.get(w.targetId);
      if(active&&active.due===w.atMs)active.point=p;
      else this.active.set(w.targetId,{point:p,due:w.atMs});
      c.save();c.lineCap='round';c.shadowColor='#FF4209';c.shadowBlur=7;
      for(let i=1;i<=5&&!reduced;i++){
        const q=roadPoint(from,to,.14+.67*Math.max(0,t-i*.035),true);
        c.fillStyle=i%2?'#F96817':'#FFDC77';
        c.beginPath();c.arc(q.x+Math.sin(i*2+now/70)*i,q.y,3-i*.44,0,Math.PI*2);c.fill();
      }
      drawArt(c,'fx-flame',p.x-12,p.y-20,24,28);
      c.fillStyle='#FFF3A1';c.beginPath();c.arc(p.x,p.y,4,0,Math.PI*2);c.fill();c.restore();
    }
  }
}

export function drawRoads(ctx:CanvasRenderingContext2D,b:Pick<Battle,'ruleRevision'|'mapId'|'topology'|'fireWarnings'>&{camps:ReadonlyArray<Point&{id:string}>},point:(p:Point)=>Point,selectedId:string|null,scale=1):void {
  if(!Number.isFinite(scale)||scale<=0)return;
  const camps=new Map(b.camps.map(c=>[c.id,c]));
  ctx.save();ctx.setLineDash([]);ctx.lineCap='round';
  for(const [a,z] of battleMap(b).roads){
    const source=camps.get(a),target=camps.get(z);if(!source||!target)continue;
    const from=point(source),to=point(target),dx=to.x-from.x,dy=to.y-from.y,length=Math.hypot(dx,dy);
    if(!Number.isFinite(length)||length<1)continue;
    const active=a===selectedId||z===selectedId,kind=roadKind(b.topology,a,z);
    const chain=b.mapId==='A05'&&linkedShips(a).includes(z);
    const ferry=!chain&&b.mapId==='A05'&&(linkedShips(a).length||linkedShips(z).length);
    const material=chain?'iron-chain':kind==='plain'?'road-dirt':`road-${kind}` as const;
    const width=(chain?10:kind==='mountain'?11:kind==='post'?17:14)*scale;
    ctx.save();ctx.globalAlpha*=chain||active?1:kind==='plain'?.77:.93;
    let p=from;
    const slices=6;
    if(ferry)ctx.setLineDash([4,4]);
    for(let i=0;i<slices;i++){
      const q=roadPoint(from,to,(i+1)/slices,chain);
      ctx.save();ctx.translate(p.x,p.y);ctx.rotate(Math.atan2(q.y-p.y,q.x-p.x));
      const span=Math.hypot(q.x-p.x,q.y-p.y);
      if(ferry||!drawArt(ctx,material,-.4,-width/2,span+.8,width,'stretch',i,slices)){
        ctx.strokeStyle=ferry?'#F6E8CDAA':chain?'#44372D':'#AA8C63';ctx.lineWidth=ferry?2:width*.65;
        ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(span,0);ctx.stroke();
      }
      ctx.restore();p=q;
    }
    if(kind==='post'){
      const q=roadPoint(from,to,.54);
      drawArt(ctx,'milestone',q.x-6*scale+dy/length*7*scale,q.y-13*scale-dx/length*7*scale,12*scale,15*scale);
    }
    ctx.restore();
    if(active){
      const start=a===selectedId?from:to,end=a===selectedId?to:from;
      const mid=roadPoint(start,end,.5,chain);
      const vx=(end.x-start.x)/length,vy=(end.y-start.y)/length;
      arrow(ctx,{x:mid.x-vx*6,y:mid.y-vy*6},{x:mid.x+vx*6,y:mid.y+vy*6},'#604021',2.4);
    }
  }
  ctx.restore();
}

/** Remaining travel only. Ends before the destination footprint; opposing headings use opposite lanes. */
export function marchGuideGeometry(head:Point,target:Point,fullRoute:boolean):{from:Point;to:Point;angle:number;length:number}|null{
  if(![head.x,head.y,target.x,target.y].every(Number.isFinite))return null;
  const dx=target.x-head.x,dy=target.y-head.y,distance=Math.hypot(dx,dy);
  if(distance<=48)return null;
  const ux=dx/distance,uy=dy/distance,start=17,end=Math.min(distance-31,fullRoute?distance:65);
  if(end-start<8)return null;
  return {from:{x:head.x+ux*start-uy*3,y:head.y+uy*start+ux*3},to:{x:head.x+ux*end-uy*3,y:head.y+uy*end+ux*3},angle:Math.atan2(dy,dx),length:end-start};
}
export function drawMarchGuide(c:CanvasRenderingContext2D,head:Point,target:Point,faction:FactionId,clock:number,reduced:boolean,hastened:boolean,fullRoute:boolean):void{
  const line=marchGuideGeometry(head,target,fullRoute);if(!line||!Number.isFinite(clock))return;
  c.save();c.translate(line.from.x,line.from.y);c.rotate(line.angle);c.lineCap='round';c.lineJoin='round';
  if(fullRoute){
    c.strokeStyle='#33291F';c.globalAlpha*=.23;c.lineWidth=3;c.beginPath();c.moveTo(0,0);c.lineTo(line.length,0);c.stroke();
    c.globalAlpha/=.23;c.globalAlpha*=.55;c.strokeStyle='#DCC28E';c.lineWidth=1;c.setLineDash([3,5]);c.beginPath();c.moveTo(0,0);c.lineTo(line.length,0);c.stroke();c.setLineDash([]);c.globalAlpha/=.55;
  }
  const marks=Math.min(fullRoute?5:2,Math.max(1,Math.floor(line.length/28)));
  for(let i=0;i<marks;i++){
    const x=marks===1?line.length*.5:5+(line.length-10)*i/(marks-1),phase=reduced?1:.78+.22*Math.cos(clock/(hastened?105:190)-i*1.3);
    c.save();c.globalAlpha*=phase*(fullRoute?.95:.65);c.strokeStyle='#392A20';c.lineWidth=4;c.beginPath();
    c.moveTo(x-5,-5);c.lineTo(x,0);c.lineTo(x-5,5);
    if(hastened){c.moveTo(x,-5);c.lineTo(x+5,0);c.lineTo(x,5);}c.stroke();
    c.strokeStyle='#EED5A4';c.lineWidth=3;c.stroke();c.strokeStyle=factionColor(faction);c.lineWidth=1.4;c.stroke();c.restore();
  }
  c.restore();
}

/** Formation direction stays visible without animation or additional simulated soldiers. */
export function marchTrail(ctx:CanvasRenderingContext2D,p:Point,angle:number,faction:FactionId,walked:number,reduced:boolean,crowded:boolean,hastened=false,showArrow=true,rear=0):void {
  if(!Number.isFinite(rear)||rear<0||!Number.isFinite(walked)||walked<0||!Number.isFinite(angle)||!Number.isFinite(p.x)||!Number.isFinite(p.y))return;
  ctx.save();ctx.translate(p.x,p.y);ctx.rotate(angle);ctx.lineCap='round';
  if(showArrow){ctx.strokeStyle='#FCF1D8';ctx.lineWidth=3.5;ctx.beginPath();
  for(let i=0;i<(hastened?2:1);i++){const x=8+i*6;ctx.moveTo(x,-4);ctx.lineTo(x+5,0);ctx.lineTo(x,4);}ctx.stroke();
  ctx.strokeStyle=factionColor(faction);ctx.lineWidth=1.5;ctx.stroke();}
  if(!reduced&&!crowded){
    // Advance by displacement, including capped speeds and mid-road replans.
    const cycle=walked/(hastened?12:16);
    if(hastened){
      ctx.save();ctx.strokeStyle='#FFE5A1';ctx.lineWidth=2;const base=ctx.globalAlpha;
      for(let i=0;i<3;i++){
        const t=(cycle+i/3)%1;
        ctx.globalAlpha=base*(.32+.62*Math.sin(t*Math.PI));ctx.beginPath();
        ctx.moveTo(-5-t*16,(i-1)*11);
        ctx.quadraticCurveTo(-25-t*19,(i-1)*18,-38-rear*.7-t*30,(i-1)*15);ctx.stroke();
      }
      ctx.restore();
    }
    ctx.fillStyle=hastened?'#D7AA68':'#F5D9A3';
    const opacity=ctx.globalAlpha;
    for(let i=0;i<3;i++){
      const t=(cycle+i/3)%1;
      ctx.globalAlpha=opacity*(hastened?.62:.42)*(1-t);
      ctx.beginPath();
      ctx.ellipse(-10-rear-t*(hastened?34:20),(i%2?1:-1)*(3+t*5),
        hastened?3+t*6:1.2+t*1.8,hastened?1.5+t*3:1+t*.8,0,0,Math.PI*2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** A single ground wave, with a fixed outline in reduced motion. */
export function upgradeAccent(ctx:CanvasRenderingContext2D,p:Point,tier:number,scale:number,age:number,reduced:boolean):void {
  if(![age,scale,p.x,p.y].every(Number.isFinite)||age<0||age>=450||scale<=0||(tier!==2&&tier!==3))return;
  const t=age/450,progress=reduced?.55:1-(1-t)**2;
  const radius=(25+(tier===3?24:18)*progress)*scale;
  ctx.save();ctx.setLineDash([]);
  ctx.beginPath();ctx.ellipse(p.x,p.y,radius,radius*.43,0,0,Math.PI*2);
  const alpha=ctx.globalAlpha;
  if(!reduced){
    const top=p.y-78*scale*progress;
    const light=ctx.createLinearGradient(p.x,top,p.x,p.y);
    light.addColorStop(0,'#FFE49500');light.addColorStop(.75,'#FFCA51AE');light.addColorStop(1,'#FFCC5500');
    ctx.save();ctx.globalAlpha*=1-t;ctx.fillStyle=light;ctx.fillRect(p.x-21*scale,top,42*scale,p.y-top);ctx.restore();
  }
  ctx.globalAlpha=alpha*(reduced?.10:.16*(1-t));ctx.fillStyle='#C5A36B';ctx.fill();
  ctx.globalAlpha=alpha*(reduced?.8:1-t*t);
  ctx.strokeStyle='#A26523';ctx.lineWidth=reduced?2:4-2*t;ctx.stroke();
  ctx.strokeStyle=tier===3?'#FFF0A1':'#FFD47A';ctx.lineWidth=reduced?1:2.5-1.5*t;ctx.stroke();
  ctx.restore();
}

export function tacticalAccent(ctx:CanvasRenderingContext2D,kind:'dispatch'|'arrival'|'capture',p:Point,other:Point|null,faction:FactionId,age:number,reduced:boolean,crowded:boolean,assault?:{troop:TroopType;count:number;charged?:boolean;defender?:FactionId|null;defenderTroop?:TroopType;captured?:boolean;survivors?:number}):void {
  const duration=tacticalDuration(kind);if(age<0||age>=duration)return;
  const t=age/duration,phase=reduced?.5:t,angle=other?Math.atan2(p.y-other.y,p.x-other.x):0;
  ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.globalAlpha*=reduced?1:Math.min(1,(1-t)*3);
  const opacity=ctx.globalAlpha;
  ctx.strokeStyle=factionColor(faction);
  if(kind==='capture'){
    // Ground seal sits around the footprint; the building and count draw above it.
    ctx.lineWidth=2.5;ctx.beginPath();ctx.ellipse(p.x,p.y+6,31+phase*7,17+phase*4,0,0,Math.PI*2);ctx.stroke();
    ctx.fillStyle=factionColor(faction);ctx.globalAlpha*=.1;ctx.fill();ctx.globalAlpha=opacity;
    if(!reduced&&!crowded){ctx.strokeStyle='#BC8B3D';ctx.lineWidth=2;for(const side of [-1,1]){ctx.beginPath();ctx.moveTo(p.x+side*36,p.y+8);ctx.lineTo(p.x+side*(36+phase*6),p.y-8-phase*7);ctx.stroke();}}
  }else{
    const direction=angle+Math.PI;
    const x=p.x+Math.cos(direction)*30,y=p.y+Math.sin(direction)*30;
    if(kind==='arrival'&&assault&&!reduced&&!crowded&&age<550&&Number.isSafeInteger(assault.count)&&assault.count>0){
      // One resolved exchange: approach, recoil or enter. No extra combat ticks or simulated units.
      ctx.save();ctx.globalAlpha*=Math.min(1,(550-age)/140);
      const approach=assault.charged&&age<120?-5*Math.sin(age/120*Math.PI):age<120?(1-age/120)*14:age<280?Math.sin((age-120)/160*Math.PI)*-4:assault.captured?-(age-280)/270*17:(age-280)/270*10;
      const people=assault.captured&&age>=280&&assault.survivors!==undefined?Math.min(assault.count,assault.survivors):assault.count;
      for(let i=0;i<Math.min(3,people);i++){
        const side=(i-1)*17,back=approach+(i===1?0:8);
        const px=x+Math.cos(direction)*back-Math.sin(direction)*side,py=y+Math.sin(direction)*back+Math.cos(direction)*side;
        ctx.save();ctx.translate(px,py);ctx.rotate(age>=120&&age<280?-Math.sin((age-120)/160*Math.PI)*.16:0);
        marchingSoldier(ctx,0,0,assault.troop,faction,1.25,Math.sin(age/45+i),0,Math.cos(angle)<-.1?-1:1,Math.floor(age/60+i)%6);ctx.restore();
      }
      if(assault.defender)for(const side of [-10,10]){
        const recoil=age>120?Math.sin(Math.min(1,(age-120)/430)*Math.PI)*5:0;
        marchingSoldier(ctx,x-Math.cos(direction)*(12+recoil)-Math.sin(direction)*side,y-Math.sin(direction)*(12+recoil)+Math.cos(direction)*side,assault.defenderTroop??'guard',assault.defender,1,0,0,Math.cos(angle)<-.1?1:-1,0);
      }ctx.restore();
    }
    ctx.translate(x,y);ctx.rotate(direction);ctx.lineWidth=2.5;
    if(kind==='dispatch'){
      for(const i of [0,1]){const offset=i*8+phase*7;ctx.beginPath();ctx.moveTo(offset-4,-6);ctx.lineTo(offset+2,0);ctx.lineTo(offset-4,6);ctx.stroke();}
    }else if(assault?.charged){
      // Contact starts on the resolved arrival. Reuse the ground wave and impact pool.
      const still=reduced||crowded,u=still?.52:Math.min(1,age/220);
      if(u===1){ctx.restore();return;}
      ctx.globalAlpha*=still?.9:1-u*u;
      ctx.strokeStyle='#FFE5A1';ctx.lineWidth=still?2:4-3*u;
      ctx.beginPath();ctx.ellipse(0,0,5+u*13,12+u*17,0,0,Math.PI*2);ctx.stroke();
      if(!still){
        ctx.fillStyle='#F8D79E';
        for(let i=0;i<4;i++){
          const side=i%2?1:-1;
          ctx.beginPath();ctx.ellipse(3+u*(i<2?22:12),side*(6+u*(i<2?10:22)),3+u*6,2+u*3,side*.45,0,Math.PI*2);ctx.fill();
        }
      }
    }else{
      // A directional impact silhouette reads at phone size; the real resolution has already happened.
      ctx.scale(assault?1:1.35,assault?1:1.35);
      const contact=age>=120&&age<280;
      const recoil=reduced||!contact?0:Math.sin(Math.PI*(age-120)/160)*4;
      const approach=reduced?0:age<120?12*(1-age/120):age>=280?6*(age-280)/270:0;
      ctx.strokeStyle='#B58B47';ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(0,4,13+phase*5,8+phase*3,0,0,Math.PI*2);ctx.stroke();
      // Two readable steel blades meet once at the real arrival point.
      for(const side of assault&&!reduced&&!crowded?[]:[-1,1]){
        const blade=()=>{ctx.beginPath();ctx.moveTo(-9-recoil,side*(10+approach));ctx.lineTo(9+recoil,-side*(10-approach));};
        ctx.strokeStyle='#493E30';ctx.lineWidth=5;blade();ctx.stroke();
        ctx.strokeStyle='#F9EBCB';ctx.lineWidth=3;blade();ctx.stroke();
        ctx.strokeStyle='#BD873D';ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(-12,side*6);ctx.lineTo(-5,side*13);ctx.stroke();
      }
      if(!reduced&&!crowded&&contact){
        ctx.save();ctx.globalAlpha*=.55;ctx.fillStyle='#FFF1BF';ctx.beginPath();
        for(let i=0;i<12;i++){const a=i*Math.PI/6,r=i%2?6:19;const x=Math.cos(a)*r,y=Math.sin(a)*r;i?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.closePath();ctx.fill();ctx.restore();
        // Real assaults have a single burst in BattleParticles at the contact point.
        if(!assault){
          ctx.strokeStyle='#DFAB4E';ctx.lineWidth=2;
          for(const [sx,sy]of [[-1,-1],[1,-1],[1,1]] as const){const r=7+phase*7;ctx.beginPath();ctx.moveTo(sx*r,sy*r*.8);ctx.lineTo(sx*(r+4),sy*(r+4)*.8);ctx.stroke();}
        }
      }
    }
    if(kind==='arrival'&&!assault?.charged&&age>=120&&!reduced&&!crowded){const settle=(age-120)/430;ctx.fillStyle='#C2AA7B';ctx.globalAlpha*=.48*(1-settle);for(let i=0;i<2;i++){ctx.beginPath();ctx.arc(-7-settle*10,(-1+i*2)*(5+settle*6),2+settle*4,0,Math.PI*2);ctx.fill();}}
  }
  ctx.restore();
}

export function shotAccent(ctx:CanvasRenderingContext2D,from:Point,to:Point,faction:FactionId|null,age:number,volley:boolean,reduced:boolean,crowded:boolean,skin?:SkinId):void {
  if(![from.x,from.y,to.x,to.y,age].every(Number.isFinite)||age<0||age>=300)return;
  const t=reduced?.8:Math.min(1,age/240),dx=to.x-from.x,dy=to.y-from.y;
  const playerSkin=faction==='P'&&volley&&skin&&skin!=='iron'?skin:undefined;
  const shaftColor=playerSkin==='ember'?'#FF7A33':playerSkin==='silver'?'#DDFBFF':playerSkin==='obsidian'?'#F2CA72':playerSkin==='dragon'?'#FFE47A':'#e6c47b';
  const wakeColor=playerSkin==='ember'?'#FFE082':playerSkin==='silver'?'#7ED9F5':playerSkin==='obsidian'?'#9E783A':playerSkin==='dragon'?'#FF6B35':shaftColor;
  ctx.save();ctx.globalAlpha*=reduced?.7:Math.min(1,(300-age)/60);ctx.lineCap='round';
  for(let i=0;i<(volley&&!crowded?5:1);i++){
    const offset=volley?(i-2)*3:0,lift=volley?28:5;
    ctx.save();ctx.strokeStyle=wakeColor;ctx.globalAlpha*=playerSkin?.34:.2;ctx.lineWidth=playerSkin?1.4:1;ctx.beginPath();ctx.moveTo(from.x,from.y);ctx.quadraticCurveTo((from.x+to.x)/2,(from.y+to.y)/2-lift*2+offset,to.x+offset,to.y);ctx.stroke();ctx.restore();
    const tail=Math.max(0,t-Math.min(.12,18/(Math.hypot(dx,dy)+90)));ctx.strokeStyle=shaftColor;ctx.lineWidth=playerSkin?2.1:1.6;ctx.beginPath();ctx.moveTo(from.x+dx*tail+offset*tail,from.y+dy*tail-lift*Math.sin(tail*Math.PI));ctx.lineTo(from.x+dx*t+offset*t,from.y+dy*t-lift*Math.sin(t*Math.PI));ctx.stroke();
  }ctx.restore();
}
