import type { FieldProjection } from './field-projection.ts';
import {factionColor} from './faction-palette.ts';
import type {Point} from '../core/types.ts';
import type { Battle, BattleEvent } from '../core/types.ts';
import { DECISIVE_PRODUCTION, DECISIVE_SPEED, DECISIVE_START_MS, DECISIVE_SIEGE, decisiveSiegePercent, isDecisive } from '../core/pace.ts';

import { BARRAGE_FLIGHT_MS, CITY_FLIGHT_MS, VFX_LIMITS } from './vfx-budget.ts';

const CAPACITY=VFX_LIMITS.impacts;
type ParticleKind='smoke'|'stone'|'spark'|'dot'|'ember'|'dust';
type Particle={x:number;y:number;vx:number;vy:number;start:number;life:number;radius:number;color:string;kind:ParticleKind};
/** Fixed storage, numeric snapshots only. No gameplay RNG, per-frame particle allocations or catch-up bursts. */
export class BattleParticles {
  private readonly pool:Particle[]=Array.from({length:CAPACITY},()=>({x:0,y:0,vx:0,vy:0,start:0,life:0,radius:0,color:'#e3ac62',kind:'dot' as const}));
  private cursor=0;private seen=0;
  reset():void{for(const p of this.pool)p.life=0;this.cursor=0;this.seen=0;}
  get capacity():number{return CAPACITY;}
  active(at:number):number{let n=0;for(const p of this.pool)if(p.life&&at>=p.start&&at<p.start+p.life)n++;return n;}
  private burst(x:number,y:number,at:number,count:number,seed:number,color:string,kind:ParticleKind='dot'):void{
    const smoke=kind==='smoke',spark=kind==='spark';
    for(let i=0;i<count;i++){
      const p=this.pool[this.cursor]!;this.cursor=(this.cursor+1)%CAPACITY;
      const angle=(seed%37)*.31+i*2.39996,speed=(spark?18:10)+(i*7+seed)%24;
      p.x=x;p.y=y;p.start=at;p.life=smoke?820:650+(i%3)*100;p.radius=smoke?3: .8+(i%3)*.4;p.kind=kind;p.color=color;
      p.vx=Math.cos(angle)*speed;p.vy=smoke?-14-i*2:spark?Math.sin(angle)*speed-5:Math.sin(angle)*speed*.45-20;
      if(kind==='dust'){
        p.life=300+i%3*50;p.radius=2+i%3;
        p.vx=Math.cos(angle)*speed*2;p.vy=Math.sin(angle)*speed*.9;
      }
      if(kind==='ember'){p.vx*=1.45;p.vy=-24-(i%4)*9;p.life=450+(i%3)*95;}
      if(kind==='stone'){p.vx*=1.35;p.vy*=.72;p.life=460+(i%3)*75;}
    }
  }
  consume(b:Readonly<Battle>,events:readonly Readonly<BattleEvent>[],reduced:boolean):void{
    for(const e of events){
      if(!Number.isFinite(e.atMs)||e.atMs<0||e.atMs>b.gameMs||e.id<=this.seen)continue;
      this.seen=e.id;if(reduced||b.gameMs-e.atMs>1000)continue;
      const camp=b.camps.find(c=>c.id===e.targetId),p=e.type==='volley'&&e.reason!=='intercept'?camp:e.position??camp;if(!p)continue;
      if(e.type==='upgrade'){
        this.burst(p.x,p.y,e.atMs,5,e.id,'#CEA264','dust');
      }else if(e.type==='fire-spread'||e.type==='card'&&e.reason==='feint'){
        for(let side=-1;side<=1;side+=2)this.burst(p.x+side*23,p.y-14,e.atMs,2,e.id,'#D38542','ember');
      }else if(e.type==='arrival'&&e.reason==='enemy'){
        const from=b.camps.find(c=>c.id===e.sourceId);
        const angle=from?Math.atan2(from.y-p.y,from.x-p.x):0;
        const x=p.x+Math.cos(angle)*32,y=p.y+Math.sin(angle)*32;
        this.burst(x,y,e.atMs,4,e.id,'#DBAD63','spark');
        this.burst(x,y,e.atMs,2,e.id,'#B69B77','smoke');
      }else if((e.type==='army-loss'||e.type==='garrison-loss')&&e.reason==='barrage'&&(e.amount??0)>0){
        this.burst(p.x,e.type==='army-loss'?p.y:p.y-8,e.atMs+BARRAGE_FLIGHT_MS,5,e.id,'#C79A59','spark');
      }else if(e.type==='army-loss'&&e.reason==='ambush'&&e.position&&(e.amount??0)>0){
        this.burst(p.x,p.y,e.atMs,8,e.id,'#E8CF9F','dust');
      }else if(e.type==='capture'&&camp&&e.faction){
        const color=factionColor(e.faction);
        for(const slot of this.pool)if(slot.kind==='dust'&&slot.x===camp.x&&slot.y===camp.y&&slot.color!==color)slot.life=0;
        if(camp.owner===e.faction)this.burst(camp.x,camp.y,e.atMs,12,e.id,color,'dust');
      }
      else if(e.type==='volley'||e.type==='tower-shot'){
        if(e.splash)continue;
        if(e.ability==='fire'){
          this.burst(p.x,p.y-5,e.atMs,2,e.id,'#473b32','smoke');
          this.burst(p.x,p.y,e.atMs,4,e.id,'#C26A3D','ember');
        }else if(e.ability==='stone')this.burst(p.x,p.y,e.atMs+CITY_FLIGHT_MS.stone,7,e.id,'#D6BD94','stone');
        else if(e.ability==='tower')this.burst(p.x,p.y,e.atMs+CITY_FLIGHT_MS.tower,5,e.id,'#D1A860','spark');
        else this.burst(p.x,p.y,e.atMs+(e.type==='volley'?CITY_FLIGHT_MS.volley:380),6,e.id,'#BB904E');
      }
    }
  }
  draw(c:CanvasRenderingContext2D,b:Readonly<Battle>,ox:number,oy:number,k:number,reduced:boolean,project?:FieldProjection):void{
    if(reduced){for(const p of this.pool)p.life=0;return;}
    c.save();const opacity=c.globalAlpha;
    for(const p of this.pool){
      if(!p.life)continue;const age=b.gameMs-p.start;if(age<0)continue;if(age>=p.life){p.life=0;continue;}
      const t=age/1000,fade=1-age/p.life,origin=project?.(p.x,p.y);
      const px=origin?.x??ox+p.x*k,py=origin?.y??oy+p.y*k;
      if(p.kind==='dust'){
        const u=1-fade,r=1+u*2;
        c.globalAlpha=opacity*fade*.36;c.fillStyle=p.vx>0?'#D8BD90':'#AD936F';c.beginPath();
        c.ellipse(px+p.vx*(.48+t)*k,py+(8+p.vy*(.48+t)-u*10)*k,p.radius*r*k,p.radius*r*k*.6,0,0,Math.PI*2);c.fill();continue;
      }
      if(p.kind==='spark'){
        const u=age/p.life,x=px+p.vx*t*1.6*k,y=py+(p.vy*t*1.8+29*t*t)*k;
        c.globalAlpha=opacity*fade*fade;c.strokeStyle=p.color;c.lineWidth=1.9-u;c.lineCap='round';
        c.beginPath();c.moveTo(x,y);c.lineTo(x+p.vx*.17*k,y+p.vy*.17*k);c.stroke();continue;
      }
      c.globalAlpha=opacity*fade*(p.kind==='smoke'?.22:.75);c.fillStyle=p.color;
      if(p.kind==='stone'){
        const x=px+p.vx*t*k,y=py+(p.vy*t+8*t*t)*k,r=(3+12*t)*k;
        c.globalAlpha*=.45;c.beginPath();c.ellipse(x,y,r,r*.55,0,0,Math.PI*2);c.fill();continue;
      }
      if(p.kind==='ember'){
        const x=px+p.vx*t*k,y=py+(p.vy*t)*k;
        c.lineCap='round';c.strokeStyle=p.color;c.lineWidth=2.3*fade*k;
        c.beginPath();c.moveTo(x,y);c.lineTo(x+p.vx*.04*k,y-4*fade*k);c.stroke();continue;
      }
      c.beginPath();c.arc(px+p.vx*t*k,py+(p.vy*t+(p.kind==='smoke'?0:10*t*t))*k,p.radius*(p.kind==='smoke'?1+t*2:1)*Math.max(.6,k),0,Math.PI*2);c.fill();
    }c.restore();
  }
}

const BANNER={y:63,height:17};
const edgeBeaconGradients=new WeakMap<CanvasRenderingContext2D,CanvasGradient>();
function edgeBeacon(c:CanvasRenderingContext2D):CanvasGradient{
  let g=edgeBeaconGradients.get(c);
  if(!g){
    g=c.createLinearGradient(0,0,1,0);
    g.addColorStop(0,'#D95428CC');
    g.addColorStop(.5,'#B63E1E44');
    g.addColorStop(1,'#B63E1E00');
    edgeBeaconGradients.set(c,g);
  }
  return g;
}
/** Crossing detector is view-local; entering an already decisive save never replays the ceremony. */
export class DecisiveAtmosphere {
  private previous:number|null=null;private entered:number|null=null;
  private step=false;
  reset():void{this.previous=null;this.entered=null;this.step=false;}
  update(b:Readonly<Battle>):void{
    const start=DECISIVE_START_MS;
    if(this.previous!==null&&decisiveSiegePercent(b)>decisiveSiegePercent(b,this.previous)){
      this.entered=b.gameMs;
      this.step=this.previous>=start;
    }
    this.previous=b.gameMs;
  }
  bannerAge(clock:number):number|null{return this.entered!==null&&clock>=this.entered&&clock-this.entered<(this.step?1000:1200)?clock-this.entered:null;}
  badgePulse(clock:number):number{
    const age=this.bannerAge(clock);
    return this.step&&age!==null&&age<500?Math.sin(Math.PI*age/500):0;
  }
  statusTop(clock:number):number{
    return this.bannerAge(clock)===null?BANNER.y:BANNER.y+BANNER.height+1;
  }
  draw(c:CanvasRenderingContext2D,b:Readonly<Battle>,w:number,h:number,top:number,reduced:boolean,hideBanner=false):void{
    if(!isDecisive(b))return;
    const edgeW=Math.min(26,w*.068);
    if(edgeW>0&&h>top){
      const pulse=reduced?.16:.16+.12*(.5+.5*Math.sin(b.gameMs/360));
      const grad=edgeBeacon(c);
      c.save();c.globalAlpha*=pulse;
      c.save();c.translate(0,top);c.scale(edgeW,h-top);c.fillStyle=grad;c.fillRect(0,0,1,1);c.restore();
      c.save();c.translate(w,top);c.scale(-edgeW,h-top);c.fillStyle=grad;c.fillRect(0,0,1,1);c.restore();
      c.restore();
    }
    const age=this.bannerAge(b.gameMs);if(age===null||hideBanner)return;
    if(this.step){
      const pct=decisiveSiegePercent(b);
      const label=pct===DECISIVE_SIEGE.maxPercent?`总攻达到顶峰 · 攻城+${pct}%`:`攻城提升至 +${pct}%`;
      c.save();c.font='700 12px sans-serif';c.textAlign='center';c.textBaseline='middle';
      const width=Math.min(w-32,Math.ceil(c.measureText(label).width)+26);
      const y=top+BANNER.y;
      if(!reduced)c.globalAlpha*=Math.min(1,(1000-age)/200);
      c.fillStyle='#48220FFA';c.fillRect((w-width)/2,y,width,BANNER.height);
      c.fillStyle='#FFDF8C';c.fillText(label,w/2,y+BANNER.height/2,width-8);
      c.restore();return;
    }
    const fade=reduced?1:Math.min(1,(1200-age)/220),{y:offset,height}=BANNER;
    const y=top+offset;
    c.save();c.globalAlpha*=fade;c.fillStyle='#582019DB';c.fillRect(24,y,w-48,height);
    c.fillStyle='#efd49d';c.font=`600 ${w<340?10:12}px serif`;c.textAlign='center';c.textBaseline='middle';c.fillText(`决战总攻 · 产兵×${DECISIVE_PRODUCTION} 移速×${DECISIVE_SPEED} 攻城+${decisiveSiegePercent(b)}%`,w/2,y+height/2,w-52);c.restore();
  }
}

/** Count the glints against the same field budget as marching trails. */
export function drawRiverFlow(c:CanvasRenderingContext2D,points:readonly Point[],width:number,clock:number,reduced:boolean,slots:number=VFX_LIMITS.field):number{
  if(reduced||points.length<2||!Number.isFinite(clock+width+slots)||width<=0||slots<1)return 0;
  c.save();c.strokeStyle='#E0FFF6';c.lineWidth=1.1;c.lineCap='round';
  const count=Math.min(8,points.length-1),opacity=c.globalAlpha;
  let used=0;
  for(let i=0;i<count&&used<Math.floor(slots);i++){
    const index=Math.floor((i+.5)*(points.length-1)/count),a=points[index]!,b=points[index+1]!;
    const t=(Math.max(0,clock)/2400+i*.618)%1,dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
    if(!len||!Number.isFinite(len))continue;
    const u=dx/len,v=dy/len,offset=width*.15*Math.sin(i*9+t*2);
    const x=a.x+dx*t-v*offset,y=a.y+dy*t+u*offset,r=Math.min(5,width*.34);
    c.globalAlpha=opacity*.54*Math.sin(t*Math.PI);
    c.beginPath();c.moveTo(x-u*r,y-v*r);c.quadraticCurveTo(x-v*r*.42,y+u*r*.42,x+u*r,y+v*r);c.stroke();
    used++;
  }
  c.restore();return used;
}
