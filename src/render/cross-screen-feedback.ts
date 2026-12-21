import type { FieldProjection } from './field-projection.ts';
import type { Battle, BattleEvent } from '../core/types.ts';
import { BARRAGE } from '../core/config.ts';
import { BARRAGE_FLIGHT_MS, VFX_LIMITS } from './vfx-budget.ts';
import { drawArt } from './assets.ts';
import { isDecisive } from '../core/pace.ts';

export const CROSS_SCREEN_LIMIT=VFX_LIMITS.projectiles;
type Shot={kind:'arrow'|'jar';targetId?:string;at:number;life:number;x:number;y:number;tx:number;ty:number;seed:number;primary?:boolean;bottom:boolean;quiet:boolean};
// Isolate the upper shaft of the painted barrage card, with its tip at the origin.
function drawArrow(c:CanvasRenderingContext2D,x:number,y:number,angle:number,scale:number):void{
  c.save();c.translate(x,y);c.rotate(angle);c.scale(scale,scale);
  c.beginPath();c.rect(-144,-11,146,22);c.clip();
  c.rotate(-Math.atan2(91,-100));
  drawArt(c,'card-barrage',-2,-93,136,147,'stretch');
  c.restore();
}

// The painted tip follows the tangent. Its shadow tracks the ground rather
// than the parabolic height, including the brief hold after landing.
export function drawFlightArrow(c:CanvasRenderingContext2D,x:number,y:number,ground:number,dx:number,dy:number,length:number):void{
  const speed=Math.hypot(dx,dy)||1,tailX=x-dx*length/speed,tailY=y-dy*length/speed;
  c.save();
  c.beginPath();c.moveTo(tailX,ground+2-(y-tailY)*.22);c.lineTo(x,ground+2);
  c.lineWidth=1.6;c.strokeStyle='#35281842';c.stroke();
  if(length>22){
    const u=dx/speed,v=dy/speed;
    c.beginPath();c.moveTo(tailX,tailY);
    c.quadraticCurveTo(tailX-7*u,tailY-7*v,tailX-13*u,tailY-13*v+3);
    c.lineWidth=1.5;c.strokeStyle='#E6D0A061';c.stroke();
  }
  c.beginPath();c.moveTo(tailX,tailY);c.lineTo(x,y);
  if(length>22){c.lineWidth=2.6;c.strokeStyle='#392A1EBA';c.stroke();}
  c.lineWidth=1.4;c.strokeStyle='#D5AF71';c.stroke();
  drawArrow(c,x,y,Math.atan2(dy,dx),length/136);
  c.restore();
}

/** Visual snapshots only. Overflow replaces oldest slots; no gameplay RNG or delayed damage. */
export class CrossScreenFeedback {
  private readonly shots:Shot[]=Array.from({length:CROSS_SCREEN_LIMIT},()=>({kind:'arrow',at:0,life:0,x:0,y:0,tx:0,ty:0,seed:0,bottom:false,quiet:false}));
  // Loss events precede the card event, including for armies removed by the hit.
  private readonly victims=Array.from({length:BARRAGE.armies},()=>({x:0,y:0}));
  private victimCount=0;
  private victimAt=-1;
  private cursor=0;
  private heatTarget='';
  private heatAt=-Infinity;
  private seen=-1;
  private glow:CanvasGradient|null=null;
  private glowContext:CanvasRenderingContext2D|null=null;
  private glowWidth=0;private glowHeight=0;
  reset():void{for(const p of this.shots)p.life=0;this.victimCount=0;this.cursor=0;this.heatAt=-Infinity;this.heatTarget='';this.seen=-1;}
  get capacity():number{return CROSS_SCREEN_LIMIT;}
  private slot():Shot{const p=this.shots[this.cursor]!;this.cursor=(this.cursor+1)%CROSS_SCREEN_LIMIT;p.bottom=false;return p;}
  consume(b:Battle,e:BattleEvent,reduced:boolean):void{
    if(!Number.isFinite(e.atMs)||e.atMs<0||e.atMs>b.gameMs||b.gameMs-e.atMs>600||e.id<=this.seen)return;
    const continues=e.reason==='barrage'&&(e.type==='army-loss'||e.type==='card')&&e.id===this.seen+1&&e.atMs===this.victimAt;
    if(!continues)this.victimCount=0;
    this.seen=e.id;
    if(e.type==='army-loss'&&e.reason==='barrage'&&(e.amount??0)>0&&e.position){
      if(!Number.isFinite(e.position.x+e.position.y))return;
      this.victimAt=e.atMs;
      const victim=this.victims[this.victimCount];
      if(victim){victim.x=e.position.x;victim.y=e.position.y;this.victimCount++;}
      return;
    }
    if(e.type==='capture'){
      for(const p of this.shots)if(p.kind==='jar'&&p.targetId===e.targetId)p.life=0;
      if(this.heatTarget===e.targetId)this.heatAt=-Infinity;
    }
    if(e.type!=='card')return;
    const victims=this.victimCount;this.victimCount=0;
    const target=b.camps.find(c=>c.id===e.targetId);if(!target)return;
    if(e.reason==='barrage'){
      const source=b.camps.find(c=>c.id===e.sourceId);if(!source)return;
      if(e.amount!==undefined&&(!Number.isSafeInteger(e.amount)||e.amount<0))return;
      const sites=victims+Number(e.amount!==0);
      if(!sites)return;
      // The first wave hits each actual site at the receipt time. Keep those slots
      // newest so another barrage can displace decorative arrows first.
      const count=reduced?BARRAGE.armies+1:15;
      for(let i=count-1;i>=0;i--){
        const site=i%sites,victim=site<victims?this.victims[site]:undefined;
        const p=this.slot(),rank=Math.floor(i/5),file=i%5-2;
        p.kind='arrow';p.at=e.atMs;p.life=450;p.x=source.x;p.y=source.y-18;
        p.tx=victim?.x??target.x+(i<sites?0:file*10+(rank-1)*2);
        p.ty=victim?.y??target.y-8+(i<sites?0:(rank-1)*8);
        p.seed=i;p.primary=i<sites;p.quiet=reduced;
      }
    }else if(e.reason==='feint'){
      let source:typeof target|undefined,nearest=Infinity;
      for(const city of b.camps)if(city.owner===e.faction){const d=Math.hypot(city.x-target.x,city.y-target.y);if(d<nearest){nearest=d;source=city;}}
      const p=this.slot();p.kind='jar';p.targetId=target.id;p.at=e.atMs;p.life=500;p.x=source?.x??target.x;p.y=source?source.y-18:0;p.tx=target.x;p.ty=target.y;p.bottom=!source;p.quiet=reduced;p.seed=0;
      if(!reduced){this.heatTarget=target.id;this.heatAt=e.atMs+250;}
    }
  }
  /** Only artwork moves. Labels, HUD, coordinate conversion and hit regions stay fixed. */
  shake(clock:number,reduced:boolean):number{
    const age=clock-this.heatAt;return reduced||age<0||age>=250?0:.6*(1-age/250)*Math.sin(age*.06);
  }
  drawProjectiles(c:CanvasRenderingContext2D,b:Battle,ox:number,oy:number,k:number,w:number,top:number,bottom:number,reduced:boolean,project?:FieldProjection):void{
    c.save();c.beginPath();c.rect(0,top,w,Math.max(0,bottom-top));c.clip();c.lineCap='round';
    for(const p of this.shots){
      if(!p.life)continue;const age=b.gameMs-p.at;if(age<0)continue;if(age>=p.life){p.life=0;continue;}
      const target=project?.(p.tx,p.ty);
      const quiet=reduced||p.quiet,tx=target?.x??ox+p.tx*k,ty=target?.y??oy+p.ty*k;
      if(quiet&&p.kind==='arrow'&&!p.primary)continue;
      const source=project?.(p.x,p.y);
      const sx=source?.x??ox+p.x*k,sy=p.bottom?bottom:source?.y??oy+p.y*k;
      const rank=Math.floor(p.seed/5),vx=tx-sx,vy=ty-sy;
      const arc=p.kind==='jar'?70:Math.min(100,Math.max(46,-vy*.31+30))+rank*8;
      // Open each file perpendicular to the flight path. The fan closes
      // at both ends so a real hit never moves away from its receipt.
      const fan=p.kind==='arrow'?(p.seed%5-2)*10/(Math.hypot(vx,vy)||1):0;
      const bendX=-vy*fan,bendY=vx*fan;
      c.save();
      if(quiet){
        c.globalAlpha*=.72;c.strokeStyle=p.kind==='jar'?'#BB6944':'#DEC591';c.lineWidth=1.5;c.beginPath();
        if(p.kind==='arrow'){
          c.ellipse(tx,ty,9,5,0,0,Math.PI*2);c.stroke();
          drawArrow(c,tx,ty,Math.atan2(vy+4*(arc-bendY),vx-4*bendX),.16);
        }else{c.ellipse(tx,ty+8,26,12,0,0,Math.PI*2);c.stroke();}
      }else{
        const delay=p.kind==='arrow'&&!p.primary?rank*40+(p.seed%5)*2:0,flight=p.kind==='arrow'?BARRAGE_FLIGHT_MS:250,t=(age-delay)/flight;
        if(t>=0&&t<1){
          const parabolic=4*t*(1-t),slope=4*(1-2*t);
          const x=sx+vx*t+bendX*parabolic,ground=sy+vy*t+bendY*parabolic,y=ground-arc*parabolic;
          const dx=vx+bendX*slope,dy=vy+(bendY-arc)*slope;
          if(p.kind==='arrow'){
            drawFlightArrow(c,x,y,ground+14*(1-t),dx,dy,26);
          }else{
            c.fillStyle='#281B124D';c.beginPath();c.ellipse(x,ground+3,6,2.5,0,0,Math.PI*2);c.fill();
            c.translate(x,y);c.rotate(t*1.45-.6);drawArt(c,'card-feint',-9,-11,18,21);
          }
        }else if(t>=1){
          const q=(age-delay-flight)/(p.life-delay-flight);c.globalAlpha*=1-q;
          if(p.kind==='jar'){c.strokeStyle='#B46440';c.lineWidth=1.5;c.beginPath();c.ellipse(tx,ty+4,16+q*22,7+q*10,0,0,Math.PI*2);c.stroke();}
          else drawFlightArrow(c,tx,ty,ty,vx-4*bendX,vy+4*(arc-bendY),15);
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
        if(!this.glow||this.glowContext!==c||this.glowWidth!==w||this.glowHeight!==h){this.glow=c.createRadialGradient(0,0,.65,0,0,1.42);this.glow.addColorStop(0,'#B95B3000');this.glow.addColorStop(.4,'#9C150DCC');this.glow.addColorStop(1,'#CA321B');this.glowContext=c;this.glowWidth=w;this.glowHeight=h;}
        c.globalAlpha*=Math.max(decisive?.14+.03*Math.sin(b.gameMs/600):0,heat?.16*(1-heatAge/250):0);c.fillStyle=this.glow;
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
