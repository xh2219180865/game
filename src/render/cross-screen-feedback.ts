import type { FieldProjection } from './field-projection.ts';
import type { Battle, BattleEvent } from '../core/types.ts';
import { BARRAGE } from '../core/config.ts';
import { BARRAGE_FLIGHT_MS, VFX_LIMITS } from './vfx-budget.ts';
import { isDecisive } from '../core/pace.ts';

export const CROSS_SCREEN_LIMIT=VFX_LIMITS.projectiles;
type Shot={kind:'arrow'|'jar';at:number;life:number;x:number;y:number;tx:number;ty:number;seed:number;bottom:boolean;quiet:boolean};
/** Visual snapshots only. Overflow replaces oldest slots; no gameplay RNG or delayed damage. */
export class CrossScreenFeedback {
  private readonly shots:Shot[]=Array.from({length:CROSS_SCREEN_LIMIT},()=>({kind:'arrow',at:0,life:0,x:0,y:0,tx:0,ty:0,seed:0,bottom:false,quiet:false}));
  // Loss events precede the card event, including for armies removed by the hit.
  private readonly victims=Array.from({length:BARRAGE.armies},()=>({x:0,y:0}));
  private victimCount=0;
  private victimAt=-1;
  private cursor=0;
  private heatAt=-Infinity;
  private seen=-1;
  private glow:CanvasGradient|null=null;
  private glowContext:CanvasRenderingContext2D|null=null;
  private glowWidth=0;private glowHeight=0;
  reset():void{for(const p of this.shots)p.life=0;this.victimCount=0;this.cursor=0;this.heatAt=-Infinity;this.seen=-1;}
  get capacity():number{return CROSS_SCREEN_LIMIT;}
  private slot():Shot{const p=this.shots[this.cursor]!;this.cursor=(this.cursor+1)%CROSS_SCREEN_LIMIT;p.bottom=false;return p;}
  consume(b:Battle,e:BattleEvent,reduced:boolean):void{
    if(!Number.isFinite(e.atMs)||e.atMs<0||e.atMs>b.gameMs||b.gameMs-e.atMs>600||e.id<=this.seen)return;
    this.seen=e.id;
    if(e.type==='army-loss'&&e.reason==='barrage'&&(e.amount??0)>0&&e.position){
      if(this.victimAt!==e.atMs){this.victimAt=e.atMs;this.victimCount=0;}
      const victim=this.victims[this.victimCount];
      if(victim){victim.x=e.position.x;victim.y=e.position.y;this.victimCount++;}
      return;
    }
    if(e.type!=='card')return;
    const target=b.camps.find(c=>c.id===e.targetId);if(!target)return;
    if(e.reason==='barrage'){
      const victims=this.victimAt===e.atMs?this.victimCount:0;this.victimCount=0;
      const source=b.camps.find(c=>c.id===e.sourceId);if(!source)return;
      for(let i=0;i<(reduced?4:15);i++){
        const victim=victims&&(e.amount===0||i<victims*2)?this.victims[i%victims]:undefined;
        const p=this.slot(),angle=i*2.39996,r=i===0||victim?0:5+(i*7)%16;
        p.kind='arrow';p.at=e.atMs;p.life=450;p.x=source.x;p.y=source.y-18;
        p.tx=victim?.x??target.x+Math.cos(angle)*r;p.ty=victim?.y??target.y-8+Math.sin(angle)*r*.65;
        p.seed=i;p.quiet=reduced;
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
  drawProjectiles(c:CanvasRenderingContext2D,b:Battle,ox:number,oy:number,k:number,w:number,top:number,bottom:number,reduced:boolean,project?:FieldProjection):void{
    c.save();c.beginPath();c.rect(0,top,w,Math.max(0,bottom-top));c.clip();c.lineCap='round';
    for(const p of this.shots){
      if(!p.life)continue;const age=b.gameMs-p.at;if(age<0)continue;if(age>=p.life){p.life=0;continue;}
      const target=project?.(p.tx,p.ty);
      const quiet=reduced||p.quiet,tx=target?.x??ox+p.tx*k,ty=target?.y??oy+p.ty*k;
      if(quiet&&p.kind==='arrow'&&p.seed>=4)continue;
      c.save();
      if(quiet){
        c.globalAlpha=.65;c.strokeStyle=p.kind==='jar'?'#DB8C57':'#EFE0B7';c.lineWidth=1.5;c.beginPath();
        if(p.kind==='arrow'){c.moveTo(tx-9,ty-16);c.lineTo(tx,ty);c.lineTo(tx-5,ty-3);c.moveTo(tx,ty);c.lineTo(tx,ty-6);}else c.ellipse(tx,ty+8,26,12,0,0,Math.PI*2);c.stroke();
      }else{
        const delay=p.kind==='arrow'?p.seed%5*17:0,flight=p.kind==='arrow'?BARRAGE_FLIGHT_MS:250,t=(age-delay)/flight;
        if(t>=0&&t<1){
          const source=project?.(p.x,p.y);
          const sx=source?.x??ox+p.x*k,sy=p.bottom?bottom:source?.y??oy+p.y*k,arc=p.kind==='jar'?95:28+(p.seed*19)%42;
          const x=sx+(tx-sx)*t,y=sy+(ty-sy)*t-4*arc*t*(1-t),dx=tx-sx,dy=ty-sy-4*arc*(1-2*t),length=Math.hypot(dx,dy)||1,ux=dx/length,uy=dy/length;
          c.globalAlpha*=.64;c.strokeStyle=p.kind==='arrow'?'#C64810':'#F7A450';c.lineWidth=3;
          c.beginPath();c.moveTo(x-ux*22,y-uy*22);c.lineTo(x,y);c.stroke();
          if(p.kind==='arrow'){
            c.globalAlpha=1;c.strokeStyle='#FFD050';c.lineWidth=1.7;c.stroke();
            c.strokeStyle='#FFF7CE';c.lineWidth=1.35;c.beginPath();c.moveTo(x-ux*10,y-uy*10);c.lineTo(x,y);
            c.lineTo(x-ux*5-uy*2,y-uy*5+ux*2);c.moveTo(x,y);c.lineTo(x-ux*5+uy*2,y-uy*5-ux*2);c.stroke();
          }
          else {c.fillStyle='#9C4F2C';c.beginPath();c.ellipse(x,y,4,5,t*5,0,Math.PI*2);c.fill();c.fillStyle='#FFD283';c.beginPath();c.arc(x-ux*5,y-uy*5,2,0,Math.PI*2);c.fill();}
        }else if(t>=1){
          const q=(age-delay-flight)/(p.life-delay-flight);c.globalAlpha*=1-q;
          if(p.kind==='jar'){c.strokeStyle='#EB7541';c.lineWidth=2;c.beginPath();c.ellipse(tx,ty+4,16+q*30,7+q*14,0,0,Math.PI*2);c.stroke();}
          else {c.fillStyle='#FFF1A1';c.beginPath();c.arc(tx,ty,2.4*(1-q),0,Math.PI*2);c.fill();}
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
        if(!this.glow||this.glowContext!==c||this.glowWidth!==w||this.glowHeight!==h){this.glow=c.createRadialGradient(0,0,.65,0,0,1.42);this.glow.addColorStop(0,'#B95B3000');this.glow.addColorStop(.4,'#C93817B3');this.glow.addColorStop(1,'#FA9436');this.glowContext=c;this.glowWidth=w;this.glowHeight=h;}
        c.globalAlpha*=Math.max(decisive?.24+.08*Math.sin(b.gameMs/410):0,heat?.24*(1-heatAge/250):0);c.fillStyle=this.glow;
        // Feather the 24px clip inward; a single clipped fill would leave a hard rectangular seam.
        const alpha=c.globalAlpha;
        for(let i=0;i<12;i++){const dx=i*4/w,dy=i*4/h,sx=4/w,sy=4/h;c.globalAlpha=alpha*(1-i/12)**2;
          c.fillRect(-1+dx,-1+dy,sx,2-2*dy);c.fillRect(1-dx-sx,-1+dy,sx,2-2*dy);
          c.fillRect(-1+dx+sx,-1+dy,2-2*dx-2*sx,sy);c.fillRect(-1+dx+sx,1-dy-sy,2-2*dx-2*sx,sy);
        }
      }c.restore();
    }
    if(reduced)this.heatAt=-Infinity;
  }
}
