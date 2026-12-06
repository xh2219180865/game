import {factionColor} from './faction-palette.ts';
import type {Point} from '../core/types.ts';
import type { Battle, BattleEvent } from '../core/types.ts';
import { decisiveStart, isDecisive } from '../core/pace.ts';

const CAPACITY=128;
type Particle={x:number;y:number;vx:number;vy:number;start:number;life:number;radius:number;smoke:boolean;color:string;stone:boolean};
/** Fixed storage, numeric snapshots only. No gameplay RNG, per-frame particle allocations or catch-up bursts. */
export class BattleParticles {
  private readonly pool:Particle[]=Array.from({length:CAPACITY},()=>({x:0,y:0,vx:0,vy:0,start:0,life:0,radius:0,smoke:false,color:'#e3ac62',stone:false}));
  private cursor=0;private seen=0;
  reset():void{for(const p of this.pool)p.life=0;this.cursor=0;this.seen=0;}
  get capacity():number{return CAPACITY;}
  active(at:number):number{let n=0;for(const p of this.pool)if(p.life&&at>=p.start&&at<p.start+p.life)n++;return n;}
  private burst(x:number,y:number,at:number,count:number,seed:number,smoke=false,color='#e3ac62',stone=false):void{
    for(let i=0;i<count;i++){
      const p=this.pool[this.cursor]!;this.cursor=(this.cursor+1)%CAPACITY;
      const angle=(seed%37)*.31+i*2.39996,speed=10+(i*7+seed)%24;
      p.x=x;p.y=y;p.start=at;p.life=smoke?1100:650+(i%3)*100;p.radius=smoke?3: .8+(i%3)*.4;p.smoke=smoke;p.color=color;p.stone=stone;
      p.vx=Math.cos(angle)*speed;p.vy=smoke?-14-i*2:Math.sin(angle)*speed*.45-20;
    }
  }
  consume(b:Readonly<Battle>,events:readonly Readonly<BattleEvent>[],reduced:boolean):void{
    for(const e of events){
      if(e.id<=this.seen)continue;this.seen=e.id;
      if(reduced||e.atMs>b.gameMs||b.gameMs-e.atMs>1000)continue;
      const camp=b.camps.find(c=>c.id===e.targetId),p=e.type==='volley'?camp:e.position??camp;if(!p)continue;
      if(e.type==='capture')this.burst(p.x,p.y,e.atMs,12,e.id,false,factionColor(e.faction??null));
      else if(e.type==='arrival'&&e.reason==='enemy')this.burst(p.x,p.y,e.atMs,6,e.id);
      else if(e.type==='volley'||e.type==='tower-shot'){
        this.burst(p.x,p.y,e.atMs+(e.type==='volley'?240:e.ability==='stone'?425:380),e.ability==='fire'?12:6,e.id,false,e.ability==='stone'?'#b4a48a':'#efad57',e.ability==='stone');
        if(e.ability==='fire')this.burst(p.x,p.y-8,e.atMs,3,e.id,true,'#473b32');
      }
      else if(e.type==='card'&&e.reason==='barrage')this.burst(p.x,p.y,e.atMs+380,16,e.id);
    }
  }
  draw(c:CanvasRenderingContext2D,b:Readonly<Battle>,ox:number,oy:number,k:number,reduced:boolean):void{
    if(reduced){for(const p of this.pool)p.life=0;return;}
    // Persistent fire is evaluated from game time, independent of frames visited.
    c.save();const base=c.globalAlpha;let emitters=0;
    for(const camp of b.camps)if(camp.feintUntil>b.gameMs&&emitters++<8){
      for(let i=0;i<5;i++){
        const phase=((b.gameMs+emitters*71+i*173)%1100)/1100,smoke=i>=3;
        c.globalAlpha=base*(1-phase)*(smoke?.18:.75);c.fillStyle=smoke?'#473b32':'#efa74e';
        c.beginPath();c.arc(ox+(camp.x+(i-2)*4+Math.sin(phase*6+i)*3)*k,oy+(camp.y-8-phase*(smoke?32:24))*k,(smoke?2+phase*4:1.1)*k,0,Math.PI*2);c.fill();
      }
    }c.restore();
    c.save();const opacity=c.globalAlpha;
    for(const p of this.pool){
      if(!p.life)continue;const age=b.gameMs-p.start;if(age<0)continue;if(age>=p.life){p.life=0;continue;}
      const t=age/1000,fade=1-age/p.life;
      c.globalAlpha=opacity*fade*(p.smoke?.22:.75);c.fillStyle=p.color;
      if(p.stone){c.fillRect(ox+(p.x+p.vx*t)*k,oy+(p.y+p.vy*t+25*t*t)*k,2.5*k,2*k);continue;}
      c.beginPath();c.arc(ox+(p.x+p.vx*t)*k,oy+(p.y+p.vy*t+(p.smoke?0:10*t*t))*k,p.radius*(p.smoke?1+t*2:1)*Math.max(.6,k),0,Math.PI*2);c.fill();
    }c.restore();
  }
}

/** Crossing detector is view-local; entering an already decisive save never replays the ceremony. */
export class DecisiveAtmosphere {
  private previous:number|null=null;private entered:number|null=null;
  reset():void{this.previous=null;this.entered=null;}
  update(b:Readonly<Battle>):void{
    const start=decisiveStart(b);
    if(this.previous!==null&&start!==null&&this.previous<start&&b.gameMs>=start&&isDecisive(b))this.entered=start;
    this.previous=b.gameMs;
  }
  bannerAge(clock:number):number|null{return this.entered!==null&&clock>=this.entered&&clock-this.entered<2200?clock-this.entered:null;}
  draw(c:CanvasRenderingContext2D,b:Readonly<Battle>,w:number,h:number,top:number,reduced:boolean):void{
    if(!isDecisive(b))return;
    c.save();const pulse=reduced?.5:(Math.sin(b.gameMs/700)+1)/2;c.globalAlpha*=.055+pulse*.035;
    // Four broad strokes with fading nested alpha: constant work, no per-frame gradients.
    c.strokeStyle='#b75e30';for(let i=0;i<5;i++){c.lineWidth=12;c.strokeRect(i*8-6,i*8-6,w-i*16+12,h-i*16+12);c.globalAlpha*=.7;}
    c.restore();const age=this.bannerAge(b.gameMs);if(age===null)return;
    const fade=reduced?1:Math.min(1,age/160,(2200-age)/350),y=top+88-(reduced?0:6*(1-Math.min(1,age/220)));
    c.save();c.globalAlpha*=fade;c.fillStyle='#38231ee8';c.fillRect(12,y,w-24,31);c.strokeStyle='#b8944a';c.lineWidth=1;c.strokeRect(12.5,y+.5,w-25,30);
    c.fillStyle='#efd49d';c.font=`600 ${w<340?11:13}px serif`;c.textAlign='center';c.textBaseline='middle';c.fillText('决战时刻 · 产兵×1.5 · 移速×1.25',w/2,y+15.5);c.restore();
  }
}

/** At most 24 diagonal ripples, positioned along the existing river centreline. */
export function drawRiverFlow(c:CanvasRenderingContext2D,points:readonly Point[],width:number,clock:number,reduced:boolean):void{
  if(reduced||points.length<2||!Number.isFinite(clock)||width<=0)return;
  c.save();c.strokeStyle='#d0e6dd';c.globalAlpha*=.22;c.lineWidth=1;
  const count=Math.min(24,points.length-1);
  for(let i=0;i<count;i++){
    const index=Math.floor(i*(points.length-1)/count),a=points[index]!,b=points[index+1]!,t=((clock/1700+i*.31)%1+1)%1;
    const x=a.x+(b.x-a.x)*t,y=a.y+(b.y-a.y)*t,r=Math.min(3,width*.2);
    c.beginPath();c.moveTo(x-r,y+r*.5);c.lineTo(x+r,y-r*.5);c.stroke();
  }c.restore();
}
