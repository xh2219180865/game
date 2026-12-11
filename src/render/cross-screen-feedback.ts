import type { Army, Battle, BattleEvent } from '../core/types.ts';
import { armyPosition } from '../core/geometry.ts';
import { isMarching } from './battle-presentation.ts';
import { isDecisive } from '../core/pace.ts';

export const CROSS_SCREEN_LIMIT=128;
export const MARCH_TRAIL_LIMIT=32;
type Shot={kind:'arrow'|'jar'|'hit';at:number;life:number;x:number;y:number;tx:number;ty:number;seed:number;id:string;bottom:boolean;quiet:boolean};
/** Visual snapshots only. Overflow replaces oldest slots; no gameplay RNG or delayed damage. */
export class CrossScreenFeedback {
  private readonly shots:Shot[]=Array.from({length:CROSS_SCREEN_LIMIT},()=>({kind:'arrow',at:0,life:0,x:0,y:0,tx:0,ty:0,seed:0,id:'',bottom:false,quiet:false}));
  private readonly marches=Array.from({length:MARCH_TRAIL_LIMIT},()=>({id:'',until:0}));
  private cursor=0;
  private windAt=-Infinity;
  private heatAt=-Infinity;
  private seen=-1;
  private glow:CanvasGradient|null=null;
  private glowContext:CanvasRenderingContext2D|null=null;
  private glowWidth=0;private glowHeight=0;
  reset():void{for(const p of this.shots)p.life=0;for(const p of this.marches)p.id='';this.cursor=0;this.windAt=this.heatAt=-Infinity;this.seen=-1;}
  get capacity():number{return CROSS_SCREEN_LIMIT;}
  private slot():Shot{const p=this.shots[this.cursor]!;this.cursor=(this.cursor+1)%CROSS_SCREEN_LIMIT;p.id='';p.bottom=false;return p;}
  consume(b:Battle,e:BattleEvent,reduced:boolean):void{
    if(!Number.isFinite(e.atMs)||e.atMs<0||e.atMs>b.gameMs||b.gameMs-e.atMs>600||e.id<=this.seen)return;
    this.seen=e.id;
    if(e.type==='dispatch'&&e.reason==='march'){
      if(!reduced)this.windAt=e.atMs;
      const a=b.armies.find(a=>a.departedAtMs===e.atMs&&a.sourceId===e.sourceId&&a.targetId===e.targetId&&a.faction===e.faction);
      if(a){const slot=this.marches.find(p=>p.id===a.id)||this.marches.find(p=>!p.id||p.until<=b.gameMs);if(slot){slot.id=a.id;slot.until=a.arrivalAtMs;}}
    }
    if(e.type==='army-loss'&&e.reason==='barrage'&&(e.amount??0)>0&&e.position){
      const p=this.slot();p.kind='hit';p.at=e.atMs;p.life=160;p.tx=e.position.x;p.ty=e.position.y;p.id=e.targetId??'';p.quiet=reduced;return;
    }
    if(e.type!=='card')return;
    const target=b.camps.find(c=>c.id===e.targetId);if(!target)return;
    if(e.reason==='barrage'){
      const source=b.camps.find(c=>c.id===e.sourceId);if(!source)return;
      for(let i=0;i<(reduced?4:30);i++){
        const p=this.slot(),angle=i*2.39996,r=i===0?0:38*Math.sqrt((i%10+.5)/10);
        p.kind='arrow';p.at=e.atMs;p.life=450;p.x=source.x;p.y=source.y-18;p.tx=target.x+Math.cos(angle)*r;p.ty=target.y+Math.sin(angle)*r;p.seed=i;p.quiet=reduced;
      }
    }else if(e.reason==='feint'){
      let source:typeof target|undefined,nearest=Infinity;
      for(const city of b.camps)if(city.owner===e.faction){const d=Math.hypot(city.x-target.x,city.y-target.y);if(d<nearest){nearest=d;source=city;}}
      const p=this.slot();p.kind='jar';p.at=e.atMs;p.life=500;p.x=source?.x??target.x;p.y=source?source.y-18:0;p.tx=target.x;p.ty=target.y;p.bottom=!source;p.quiet=reduced;p.seed=0;
      if(!reduced)this.heatAt=e.atMs+250;
    }
  }
  /** Only artwork moves. Labels, HUD, coordinate conversion and hit regions stay fixed. */
  shake(clock:number,reduced:boolean):number{
    const age=clock-this.heatAt;return reduced||age<0||age>=250?0:1.4*(1-age/250)*Math.sin(age*.11);
  }
  private marching(b:Battle,a:Army):boolean{return this.marches.some(p=>p.id===a.id&&p.until>b.gameMs)||isMarching(b,a);}
  drawTrails(c:CanvasRenderingContext2D,b:Battle,ox:number,oy:number,k:number,reduced:boolean):void{
    if(reduced)return;let count=0;c.save();
    for(const a of b.armies){if(b.gameMs>=a.arrivalAtMs||!this.marching(b,a))continue;if(count++>=MARCH_TRAIL_LIMIT)break;
      const length=Math.hypot(a.to.x-a.from.x,a.to.y-a.from.y)||1,ux=(a.to.x-a.from.x)/length,uy=(a.to.y-a.from.y)/length;
      const head=armyPosition(a,b.gameMs),travel=Math.hypot(head.x-a.from.x,head.y-a.from.y)*k;
      for(let i=1;i<=3;i++){
        const offset=Math.min(travel,i*9),x=ox+head.x*k-ux*offset,y=oy+head.y*k-uy*offset;
        c.globalAlpha=.24/i;c.fillStyle='#F5CF79';c.beginPath();c.ellipse(x,y-6,4,7,-ux*.15,0,Math.PI*2);c.fill();
        const t=((b.gameMs-a.departedAtMs+i*131)%650)/650;c.globalAlpha=.22*(1-t);c.fillStyle='#D0BA8C';c.beginPath();c.ellipse(x-ux*t*8,y+5-t*5,1+t*3,1+t*1.5,0,0,Math.PI*2);c.fill();
      }
    }c.restore();
  }
  drawProjectiles(c:CanvasRenderingContext2D,b:Battle,ox:number,oy:number,k:number,w:number,top:number,bottom:number,reduced:boolean):void{
    c.save();c.beginPath();c.rect(0,top,w,Math.max(0,bottom-top));c.clip();c.lineCap='round';
    for(const p of this.shots){
      if(!p.life)continue;const age=b.gameMs-p.at;if(age<0)continue;if(age>=p.life){p.life=0;continue;}
      const quiet=reduced||p.quiet,tx=ox+p.tx*k,ty=oy+p.ty*k;
      if(quiet&&p.kind==='arrow'&&p.seed>=4)continue;
      c.save();
      if(p.kind==='hit'){
        if(!quiet){const army=b.armies.find(a=>a.id===p.id),at=army?armyPosition(army,b.gameMs):null,x=at?ox+at.x*k:tx,y=at?oy+at.y*k:ty;
          c.globalAlpha=.65*(1-age/160);c.strokeStyle=age<65?'#FFF4E5':'#EE7B62';c.lineWidth=3;c.beginPath();c.ellipse(x,y-6,10,13,0,0,Math.PI*2);c.stroke();}
      }else if(quiet){
        c.globalAlpha=.65;c.strokeStyle=p.kind==='jar'?'#DB8C57':'#EFE0B7';c.lineWidth=1.5;c.beginPath();
        if(p.kind==='arrow'){c.moveTo(tx-9,ty-16);c.lineTo(tx,ty);c.lineTo(tx-5,ty-3);c.moveTo(tx,ty);c.lineTo(tx,ty-6);}else c.ellipse(tx,ty+8,26,12,0,0,Math.PI*2);c.stroke();
      }else{
        const delay=p.kind==='arrow'?Math.floor(p.seed/10)*35:0,flight=p.kind==='arrow'?280:250,t=(age-delay)/flight;
        if(t>=0&&t<1){
          const sx=ox+p.x*k,sy=p.bottom?bottom:oy+p.y*k,arc=p.kind==='jar'?95:55;
          const x=sx+(tx-sx)*t,y=sy+(ty-sy)*t-4*arc*t*(1-t),dx=tx-sx,dy=ty-sy-4*arc*(1-2*t),length=Math.hypot(dx,dy)||1,ux=dx/length,uy=dy/length;
          c.globalAlpha=p.kind==='arrow'?.35:.65;c.strokeStyle=p.kind==='arrow'?'#FFFFFF':'#F7A450';c.lineWidth=p.kind==='arrow'?1.3:3;
          c.beginPath();c.moveTo(x-ux*24,y-uy*24);c.lineTo(x,y);c.stroke();c.globalAlpha=.9;
          if(p.kind==='arrow'){c.strokeStyle='#EAD8AE';c.lineWidth=1.2;c.beginPath();c.moveTo(x-ux*10,y-uy*10);c.lineTo(x,y);c.lineTo(x-ux*4-uy*2,y-uy*4+ux*2);c.moveTo(x,y);c.lineTo(x-ux*4+uy*2,y-uy*4-ux*2);c.stroke();}
          else {c.fillStyle='#9C4F2C';c.beginPath();c.ellipse(x,y,4,5,t*5,0,Math.PI*2);c.fill();c.fillStyle='#FFD283';c.beginPath();c.arc(x-ux*5,y-uy*5,2,0,Math.PI*2);c.fill();}
        }else if(t>=1){const q=(age-delay-flight)/(p.life-delay-flight);c.globalAlpha=(1-q)*(p.kind==='jar'?.65:.4);c.strokeStyle=p.kind==='jar'?'#EB7541':'#DFC295';c.lineWidth=p.kind==='jar'?2:1;
          c.beginPath();c.ellipse(tx,ty+4,p.kind==='jar'?16+q*30:2+q*6,p.kind==='jar'?7+q*14:1+q*3,0,0,Math.PI*2);c.stroke();
          c.fillStyle='#F4C979';c.fillRect(tx+q*6,ty-q*8,1.5,1.5);
        }
      }c.restore();
    }c.restore();
  }
  /** Edge-only clip guarantees a transparent centre even at the corners of the radial gradient. */
  drawEdges(c:CanvasRenderingContext2D,b:Battle,w:number,h:number,reduced:boolean):void{
    const decisive=isDecisive(b),heatAge=b.gameMs-this.heatAt,heat=!reduced&&heatAge>=0&&heatAge<250;
    if(decisive||heat){
      c.save();c.beginPath();c.rect(0,0,24,h);c.rect(w-24,0,24,h);c.rect(24,0,w-48,24);c.rect(24,h-24,w-48,24);c.clip();
      if(reduced){c.strokeStyle='#B77942';c.globalAlpha*=.16;c.lineWidth=3;c.strokeRect(1.5,1.5,w-3,h-3);}
      else{
        c.translate(w/2,h/2);c.scale(w/2,h/2);
        if(!this.glow||this.glowContext!==c||this.glowWidth!==w||this.glowHeight!==h){this.glow=c.createRadialGradient(0,0,.65,0,0,1.42);this.glow.addColorStop(0,'#B95B3000');this.glow.addColorStop(.4,'#C8783D99');this.glow.addColorStop(1,'#DA9B50');this.glowContext=c;this.glowWidth=w;this.glowHeight=h;}
        c.globalAlpha*=Math.max(decisive?.22+.06*Math.sin(b.gameMs/1400):0,heat?.24*(1-heatAge/250):0);c.fillStyle=this.glow;
        // Feather the 24px clip inward; a single clipped fill would leave a hard rectangular seam.
        const alpha=c.globalAlpha;
        for(let i=0;i<12;i++){const dx=i*4/w,dy=i*4/h,sx=4/w,sy=4/h;c.globalAlpha=alpha*(1-i/12)**2;
          c.fillRect(-1+dx,-1+dy,sx,2-2*dy);c.fillRect(1-dx-sx,-1+dy,sx,2-2*dy);
          c.fillRect(-1+dx+sx,-1+dy,2-2*dx-2*sx,sy);c.fillRect(-1+dx+sx,1-dy-sy,2-2*dx-2*sx,sy);
        }
      }c.restore();
    }
    if(reduced){this.windAt=this.heatAt=-Infinity;return;}
    c.save();c.beginPath();c.rect(0,0,24,h);c.rect(w-24,0,24,h);c.clip();
    const wind=b.gameMs-this.windAt;
    if(wind>=0&&wind<300){c.strokeStyle='#FFFFFF';c.lineWidth=1;c.globalAlpha=.45*(1-wind/300);
      for(let i=0;i<12;i++){const x=i%2? w-4-(i%5)*4:4+(i%5)*4,y=(i*79+wind*2)%h;c.beginPath();c.moveTo(x,y);c.lineTo(x+(i%2?-2:2),y-35-i%3*12);c.stroke();}}
    if(decisive){c.fillStyle='#E8B162';for(let i=0;i<12;i++){const t=((b.gameMs+i*271)%2400)/2400,x=i%2?w-5-i%4*4:5+i%4*4;c.globalAlpha=.45*(1-t);c.beginPath();c.arc(x+Math.sin(t*5+i)*2,h-t*130,1+i%2*.4,0,Math.PI*2);c.fill();}}
    c.restore();
  }
}
