import type { ActiveCardId, Battle, BattleEvent, Point } from '../core/types.ts';
import type { FieldProjection } from './field-projection.ts';
import { roadEndpoints } from '../core/maneuvers.ts';
import type {Rect} from './battle-presentation.ts';
import { armyPosition } from '../core/geometry.ts';
import { CARDS } from '../core/progress.ts';
import { displayFont } from './typography.ts';
import { drawInkWash } from './courtyard-ui.ts';
import { drawArt } from './assets.ts';
import { drawFlightArrow } from './cross-screen-feedback.ts';
import { roadAngle } from './road-curve.ts';
import { COMBOS, COMBO_RULES, type ComboId } from '../core/strategy-combos.ts';

export type SpectacleTier = 1 | 2 | 3;
interface ActiveSpectacle {
  tier: SpectacleTier;
  title: string;
  kind: ActiveCardId | ComboId;
  target: Point;
  origin?: Point;
  atMs: number;
  durationMs: number;
  accent: string;
  secondary: string;
}

const HEAVY_CARDS = new Set<string>(['barrage', 'feint', 'rampart', 'defection', 'breach']);
const PALETTE: Record<string, [string, string]> = {
  firestorm: ['#BD7249', '#E4BC8C'],
  raid: ['#BA7751', '#E9C58D'],
  fortress: ['#BE955F', '#E7C789'],
  muster: ['#BF985C', '#EAD6A6'],
  cutoff: ['#9F965E', '#CEBD8B'],
  return: ['#A1AA8E', '#EBD7A5'],
  mutiny: ['#C86D40', '#F5D38E'],
  sweeping: ['#6EB58B', '#F0E4A2'],
  ruin: ['#C95A36', '#F4C185'],
  bulwark: ['#C59A5B', '#F2DF9F'],
  flank: ['#9DA860', '#EEDB98'],
  pierce: ['#C68347', '#F7DC9C'],
  barrage: ['#B78D58', '#EED6AA'],
  feint: ['#BA6242', '#F0CAA1'],
  rampart: ['#BF955C', '#EAD3A6'],
  mobilize: ['#BC8E54', '#EDD8A4'],
  supply: ['#A8AD78', '#E9D7A7'],
  march: ['#B59669', '#EBD8AE'],
  ambush: ['#9C9863', '#E8CF9D'],
  recall: ['#BE9A59', '#EED9A5'],
  defection: ['#C86A42', '#F2D094'],
  surrender: ['#78B288', '#EAE2A8'],
  breach: ['#B8643E', '#E8B87E'],
};

const FINISH_MS=1200;
export const COMBO_TAB_HEIGHT=28;
export const COMPACT_COMBO_TAB_HEIGHT=16;
const comboTabGrads=new WeakMap<CanvasRenderingContext2D,CanvasGradient>();
const comboRibbonGrads=new WeakMap<CanvasRenderingContext2D,CanvasGradient>();
const comboTitleGrads=new WeakMap<CanvasRenderingContext2D,Map<number,CanvasGradient>>();

/** The tab and the moving border stay inside a single card's hit region. */
export function drawComboTab(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,name:string,remaining:number,clock:number,reduced:boolean,tabHeight=COMBO_TAB_HEIGHT):void{
  const top=y-tabHeight;
  const width=w-3,height=h+tabHeight-1;
  c.save();
  c.strokeStyle='#D8B075';c.lineWidth=1.5;c.strokeRect(x+1.5,top+1,width,height);
  let gold=comboTabGrads.get(c);
  if(!gold){
    gold=c.createLinearGradient(0,0,0,1);
    gold.addColorStop(0,'#E5CCA1');gold.addColorStop(.5,'#DCC094');gold.addColorStop(1,'#B98E54');
    comboTabGrads.set(c,gold);
  }
  c.save();c.translate(0,top+1);c.scale(1,Math.max(1,tabHeight-1));
  c.fillStyle=gold;c.fillRect(x+1.5,0,width,1);c.restore();
  if(!reduced){
    const length=width+height;
    c.setLineDash([length*.16,length*.84]);c.lineDashOffset=-(clock%2400)/2400*length;
    c.strokeStyle='#F6E5BA';c.lineWidth=1.5;c.strokeRect(x+1.5,top+1,width,height);
    c.setLineDash([]);
  }
  c.fillStyle='#491B07';c.textAlign='center';c.textBaseline='middle';
  if(tabHeight===COMPACT_COMBO_TAB_HEIGHT){
    c.font='bold 11px sans-serif';c.fillText(name,x+w/2,top+(tabHeight-2)/2+.5,width-2);
  }else{
    c.font='bold 11px sans-serif';c.fillText('可连携·',x+w/2,top+7.5,width-2);
    c.font='bold 13px sans-serif';c.fillText(name,x+w/2,top+19.5,width-2);
  }
  const frac=Math.max(0,Math.min(1,remaining));
  c.fillStyle='#472209';c.fillRect(x+2,y-2,w-4,2);
  c.fillStyle='#FFF1B8';c.fillRect(x+2,y-2,(w-4)*frac,2);
  c.restore();
}

export class ComboCinematic {
  private active: ActiveSpectacle | null = null;
  private queued: ActiveSpectacle | null = null;
  private seen = -1;

  reset(): void {
    this.active = null;
    this.queued = null;
    this.seen = -1;
  }

  consume(b: Readonly<Battle>, events: readonly Readonly<BattleEvent>[]): void {
    this.advance(b.gameMs);
    for (const e of events) {
      if (!Number.isFinite(e.atMs) || e.atMs < 0 || e.atMs > b.gameMs || e.id <= this.seen) continue;
      this.seen = e.id;
      if (b.gameMs - e.atMs > 600) continue;
      const march=e.type==='dispatch'&&e.reason==='march';
      if(!e.combo&&e.type!=='card'&&!march)continue;
      const camp = b.camps.find(c => c.id === e.targetId);
      let target:Point = camp ? { x: camp.x, y: camp.y } : e.position ?? { x: 180, y: 260 };
      let direction:Point|undefined;
      if(march&&camp){
        const start=b.camps.find(c=>c.id===e.sourceId);
        if(start){target={x:start.x,y:start.y};direction={x:camp.x,y:camp.y};}
      }else if(e.reason==='ambush'&&e.targetId){
        const road=roadEndpoints(b,e.targetId);
        if(road){
          const [a,z]=road.map(id=>b.camps.find(c=>c.id===id)!);
          if(a&&z)target={x:(a.x+z.x)/2,y:(a.y+z.y)/2};
        }
      }else if((e.reason==='recall'||e.reason==='defection')&&!e.combo){
        const army=b.armies.find(a=>a.id===e.targetId);
        if(army){target=e.position??armyPosition(army,e.atMs);direction=army.to;}
      }

      // Tier 3: Auto-triggered Combo Ultimate (highest priority; queue if another Tier 3 is mid-flight)
      if (e.combo && e.combo in COMBOS) {
        const recall=e.combo==='return'&&b.armies.find(a=>a.id===e.sourceId);
        const arrival=(e.combo==='raid'||e.combo==='sweeping'||e.combo==='flank'||e.combo==='pierce'||e.combo==='bulwark')&&events.find(a=>a.type==='arrival'&&a.targetId===e.targetId&&a.faction===e.faction);
        const source=arrival?arrival.sourceId:e.reason==='barrage'?e.sourceId:undefined;
        const start=source&&b.camps.find(c=>c.id===source);
        const origin=recall?armyPosition(recall,e.atMs):start?{x:start.x,y:start.y}:undefined;
        const [accent, secondary] = PALETTE[e.combo] ?? ['#B8905C', '#EBD4A0'];
        const next: ActiveSpectacle = {
          tier: 3,
          title: COMBOS[e.combo][0],
          kind: e.combo,
          target,origin,
          atMs: e.atMs,
          durationMs: FINISH_MS,
          accent,
          secondary,
        };
        if (this.active && this.active.tier === 3 && b.gameMs - this.active.atMs < this.active.durationMs) {
          this.queued = next;
        } else {
          this.active = next;
        }
        continue;
      }

      // Tier 1 / Tier 2: Player strategy cast
      if ((e.type === 'card'||march) && e.faction === 'P' && e.reason && e.reason in CARDS) {
        const tier: SpectacleTier = HEAVY_CARDS.has(e.reason) ? 2 : 1;
        if (this.active && this.active.tier === 3 && b.gameMs - this.active.atMs < this.active.durationMs) continue;
        const [accent, secondary] = PALETTE[e.reason] ?? ['#B8905C', '#EBD4A0'];
        this.active = {
          tier,
          title: CARDS[e.reason as ActiveCardId].name,
          kind: e.reason as ActiveCardId,
          target,origin:direction,
          atMs: e.atMs,
          durationMs: 800,
          accent,
          secondary,
        };
      }
    }
  }

  private advance(now:number):void{
    if(!this.active||now<this.active.atMs+this.active.durationMs)return;
    const at=this.active.atMs+this.active.durationMs;
    this.active=this.queued;
    this.queued=null;
    if(this.active){
      this.active.atMs=at;
      if(now>=at+this.active.durationMs)this.active=null;
    }
  }

  slots(gameMs:number):number{
    this.advance(gameMs);
    const fx=this.active;
    if(!fx||fx.tier!==3||gameMs<fx.atMs||gameMs>=fx.atMs+fx.durationMs)return 0;
    return fx.kind==='firestorm'||fx.kind==='ruin'?14:fx.kind==='muster'||fx.kind==='cutoff'||fx.kind==='mutiny'||fx.kind==='sweeping'?10:fx.kind==='raid'||fx.kind==='flank'||fx.kind==='pierce'?7:4;
  }

  shake(gameMs: number, reduced: boolean): number {
    this.advance(gameMs);
    if (reduced || !this.active) return 0;
    const age = gameMs - this.active.atMs;
    if(age<0)return 0;
    // Strike on the first rendered frame, then let the field settle under the title.
    if(this.active.tier===3)return age<220?2.2*(1-age/220)*Math.cos(age*.092):0;
    if(age>=150)return 0;
    return (this.active.tier===2?1.1:.7)*(1-age/150)*Math.sin(age*.06);
  }

  castSlots(gameMs:number):number{
    this.advance(gameMs);
    if(!this.active||this.active.tier===3)return 0;
    return this.active.kind==='feint'?6:this.active.kind==='march'||this.active.kind==='recall'?5:3;
  }
  /** A bounded accent at the committed city, road midpoint or departing column. */
  private cast(c:CanvasRenderingContext2D,fx:ActiveSpectacle,p:Point,t:number,project:FieldProjection):void{
    c.save();c.translate(p.x,p.y);c.lineCap='round';
    const spread=1-(1-t)**2;
    c.globalAlpha*=.88*(1-t*.84);
    if(fx.kind==='march'){
      const end=fx.origin&&project(fx.origin.x,fx.origin.y);
      if(end)c.rotate(roadAngle(p,end,0));
      c.fillStyle='#D5BF946B';
      for(let i=-1;i<=1;i++){
        const x=20+spread*33-Math.abs(i)*5;
        c.beginPath();c.moveTo(x-18,i*9);c.quadraticCurveTo(x-9,i*8,x,i*6);
        c.strokeStyle=i===0?fx.secondary:fx.accent;c.lineWidth=i===0?1.7:1.1;c.stroke();
        if(i){c.beginPath();c.ellipse(x-15,7*i,6+t*6,3+t*3,0,0,Math.PI*2);c.fill();}
      }
    }else if(fx.kind==='feint'){
      const u=(t-.3)/.7;
      if(u>0){
        c.fillStyle='#672D1F6B';
        for(let side=-1;side<=1;side+=2){
          const x=side*(18+4*u),height=30-10*u;
          c.beginPath();c.ellipse(x+u*5,-25-19*u,6+4*u,8+6*u,-.23,0,Math.PI*2);c.fill();
          drawArt(c,'fx-flame',x-12,-height-4,24,height,'stretch');
        }
      }
    }else if(fx.kind==='rampart'){
      for(let side=-1;side<=1;side+=2)
        drawArt(c,'card-rampart',side*(29+6*spread)-11,-14-spread*10,22,25);
    }else if(fx.kind==='barrage'){
      if(t>.35){
        const r=14+40*(t-.35);
        c.beginPath();c.ellipse(0,-3,r,r*.46,0,0,Math.PI*2);c.strokeStyle=fx.accent;c.lineWidth=1.2;c.stroke();
      }
    }else if(fx.kind==='ambush'){
      c.fillStyle='#2D281F78';c.rotate(.08*Math.sin(t*8));
      c.beginPath();c.ellipse(0,4,21,6,0,0,Math.PI*2);c.fill();
      for(let side=-1;side<=1;side+=2){
        const x=side*(21-10*spread);
        drawArt(c,'card-ambush',x-11,-13-spread*6,22,22);
      }
    }else if(fx.kind==='defection'){
      // Swirling crimson-gold reversal arcs at the defected army
      for(let i=0;i<2;i++){
        const rot=t*4+i*Math.PI,r=14+18*spread;
        c.strokeStyle=i?fx.secondary:fx.accent;c.lineWidth=2.1-t;
        c.beginPath();c.arc(0,0,r,rot,rot+Math.PI*1.1);c.stroke();
      }
      c.strokeStyle='#FFF0B8';c.lineWidth=1.4;
      c.beginPath();c.ellipse(0,3,10+22*spread,(10+22*spread)*.45,0,0,Math.PI*2);c.stroke();
    }else if(fx.kind==='surrender'){
      // Descending jade-gold proclamation rays & seal halo
      c.strokeStyle=fx.accent;c.lineWidth=1.8;
      c.beginPath();c.ellipse(0,4,34-12*spread,15-5*spread,0,0,Math.PI*2);c.stroke();
      c.strokeStyle=fx.secondary;c.lineWidth=1.4;
      for(let i=-1;i<=1;i++){
        const x=i*11,y0=-38+spread*12;
        c.beginPath();c.moveTo(x,y0);c.lineTo(x,y0+16);c.stroke();
      }
    }else if(fx.kind==='breach'){
      // Jagged amber-crimson fissure & flying masonry shards
      c.strokeStyle=fx.accent;c.lineWidth=2.4-t;
      c.beginPath();c.moveTo(-2,-24);c.lineTo(4,-10);c.lineTo(-4,2);c.lineTo(2,14);c.stroke();
      c.fillStyle=fx.secondary;
      for(let i=0;i<6;i++){
        const a=i*Math.PI/3+.3,d=10+26*spread;
        c.fillRect(Math.cos(a)*d-2,Math.sin(a)*d*.55-8-6*(1-t),4,3);
      }
    }else{
      // Two low drumbeats for the gate, a brighter brass echo for retreat.
      const gong=fx.kind==='recall',supply=fx.kind==='supply';
      if(gong)drawArt(c,'card-recall',-11,-25,22,22);
      else if(!supply)drawArt(c,'prop-drum',-11,-31,22,22);
      c.strokeStyle=fx.secondary;c.lineWidth=1.2;
      for(let i=0;i<(gong?2:1);i++){
        const r=(supply?36-22*spread:13+29*spread)-8*i;
        c.beginPath();c.ellipse(0,gong?0:6,r,r*.43,0,0,Math.PI*2);c.stroke();
      }
    }
    c.restore();
  }

  draw(c: CanvasRenderingContext2D, b: Readonly<Battle>, w: number, h: number, top: number, bottom: number, reduced: boolean, project: FieldProjection, decisiveBanner=false, compact=false,obstacles?:Rect[]): void {
    this.advance(b.gameMs);
    const fx=this.active;
    if (!fx) return;
    const age = b.gameMs - fx.atMs;
    if (age < 0 || age >= fx.durationMs) return;
    const t = reduced ? .55 : age / fx.durationMs;
    const p = project(fx.target.x, fx.target.y);
    const fadeIn = reduced || fx.tier===3 ? 1 : Math.min(1, age / 110);
    const fadeOut = reduced ? 1 : Math.min(1, (fx.durationMs - age) / 260);
    const alpha = fadeIn * fadeOut;

    c.save();
    c.setLineDash([]);

    // Prefer the space above the target, yielding to fixed counts and labels.
    const clearRow=(x:number,y:number,width:number,height:number):Point|null=>{
      if(!obstacles)return {x,y};
      const half=width/2+3,edge=height/2+3,margin=12;
      for(let column=0;column<8;column++){
        const cx=column===7?w/2:x+Math.ceil(column/2)*(column%2?-24:24);
        if(cx-half<margin||cx+half>w-margin)continue;
        for(let row=0;row<=20;row++){
          const cy=y+Math.ceil(row/2)*(row%2?-6:6);
          if(cy-edge<top+(decisiveBanner?76:63)||cy+edge>bottom-4)continue;
          let clear=true;
          for(const o of obstacles)if(o.x<cx+half&&o.x+o.w>cx-half&&o.y<cy+edge&&o.y+o.h>cy-edge){
            clear=false;break;
          }
          if(clear)return {x:cx,y:cy};
        }
      }
      return null;
    };
    if(fx.tier!==3){
      if(!reduced){
        c.save();c.beginPath();c.rect(0,top+73,w,Math.max(0,bottom-top-73));c.clip();
        c.globalAlpha*=alpha;this.cast(c,fx,p,t,project);c.restore();
      }
      c.globalAlpha*=alpha;c.font=`800 ${fx.tier===2?17:15}px ${displayFont()}`;c.textAlign='center';c.textBaseline='middle';
      const tw=Math.max(54,c.measureText(fx.title).width+16),th=fx.tier===2?25:22;
      const tx=Math.max(53,Math.min(w-53,p.x)),ty=Math.max(top+89,p.y-64);
      const {x,y}=clearRow(tx,ty,tw,th)??{x:tx,y:ty};
      obstacles?.push({x:x-tw/2,y:y-th/2,w:tw,h:th});
      c.fillStyle='#201A14DA';c.fillRect(x-tw/2,y-th/2,tw,th);
      c.strokeStyle=fx.accent+'CC';c.lineWidth=1;c.strokeRect(x-tw/2,y-th/2,tw,th);
      c.lineWidth=1.5;c.strokeStyle='#281F16';c.strokeText(fx.title,x,y);
      c.fillStyle=fx.secondary;c.fillText(fx.title,x,y);c.restore();return;
    }
    const start=fx.origin&&project(fx.origin.x,fx.origin.y);
    // Keep the scoreboard, decisive timer and rack clear of projectiles.
    c.save();c.beginPath();c.rect(0,top+100,w,Math.max(0,bottom-top-100));c.clip();
    if(reduced){
      c.strokeStyle=fx.accent;c.lineWidth=1.6;
      c.beginPath();c.ellipse(p.x,p.y-3,40,17,0,0,Math.PI*2);c.stroke();
      c.restore();
    }else{
      // Keep the centre and the count below the gate readable.
      c.save();c.globalAlpha*=alpha*.84;c.lineCap='round';
      const hit=Math.min(1,t*2),rise=1-(1-hit)**2;
      if(age<700){
        const burst=1-age/700,wave=1-burst*burst;
        c.save();c.globalAlpha*=burst*.22;c.strokeStyle=fx.accent;c.lineWidth=14;
        c.strokeRect(7,top+107,Math.max(0,w-14),Math.max(0,bottom-top-114));c.restore();
        const r1=24+54*wave,r2=14+38*wave;
        c.save();c.globalAlpha*=burst*.82;
        c.strokeStyle='#1C120CC8';c.lineWidth=4.5;c.beginPath();c.ellipse(p.x,p.y+4,r1,r1*.4,0,0,Math.PI*2);c.stroke();
        c.strokeStyle=fx.accent;c.lineWidth=2.4;c.beginPath();c.ellipse(p.x,p.y+4,r1,r1*.4,0,0,Math.PI*2);c.stroke();
        c.strokeStyle='#FFF1B8';c.lineWidth=1.8;c.beginPath();c.ellipse(p.x,p.y+4,r2,r2*.4,0,0,Math.PI*2);c.stroke();
        c.restore();
      }
      const ring=(r:number)=>{
        c.strokeStyle=fx.accent;c.lineWidth=1.6;c.beginPath();c.ellipse(p.x,p.y+4,r,r*.38,0,0,2*Math.PI);c.stroke();
      };
      const label=(text:string,x:number,y:number)=>{
        c.font='bold 16px serif';c.textAlign='center';c.textBaseline='middle';c.lineWidth=3;
        c.strokeStyle='#24150D';c.strokeText(text,x,y);c.fillStyle='#F1D9A4';c.fillText(text,x,y);
      };
      if(fx.kind==='firestorm'||fx.kind==='cutoff'||fx.kind==='ruin'){
        const burning=fx.kind==='firestorm',ruin=fx.kind==='ruin';
        for(let i=0;i<(burning||ruin?7:6);i++){
          const endX=p.x+(i-3)*8,endY=p.y-(i%2)*7;
          const v=Math.min(1,Math.max(0,t*1.85-i*.092)),u=1-v;
          if(!v)continue;
          const dx=burning||ruin?38:i%2?64:-64,dy=burning||ruin?78:28;
          drawFlightArrow(c,endX-dx*u,endY-dy*u-56*v*u,endY+3,dx,dy-56*(1-2*v),v<1?20:13);
          if(burning&&v===1&&!(i%2))drawArt(c,'fx-flame',endX-10,endY-24,20,25);
        }
        if(ruin){
          ring(24+28*t);
          c.strokeStyle='#F4C185';c.lineWidth=2.2;
          c.beginPath();c.moveTo(p.x-4,p.y-22);c.lineTo(p.x+4,p.y-8);c.lineTo(p.x-3,p.y+4);c.lineTo(p.x+2,p.y+15);c.stroke();
        }
      }else if(fx.kind==='fortress'||fx.kind==='bulwark'){
        ring(28+15*rise);
        for(let i=-1;i<=1;i+=2)
          drawArt(c,'card-rampart',p.x+i*33-13,p.y-15-15*rise,26,29);
        if(fx.kind==='bulwark'){
          c.strokeStyle='#F2DF9F';c.lineWidth=2;
          c.beginPath();c.ellipse(p.x,p.y+4,40-14*rise,16-5*rise,0,0,Math.PI*2);c.stroke();
        }
      }else if(fx.kind==='raid'||fx.kind==='flank'||fx.kind==='pierce'||fx.kind==='sweeping'){
        const angle=start?roadAngle(start,p,1):0;
        const run=start?Math.min(64,Math.hypot(p.y-start.y,p.x-start.x)):56;
        const x=p.x-Math.cos(angle)*run*(1-hit),y=p.y-Math.sin(angle)*run*(1-hit);
        if(hit<1){
          c.beginPath();c.moveTo(x-Math.cos(angle)*26,y-Math.sin(angle)*26);c.lineTo(x,y);
          c.strokeStyle=fx.secondary;c.lineWidth=2.6;c.stroke();
        }
        if(fx.kind==='raid'){
          for(let i=-1;i<=1;i++){
            const a=angle+i*1.35,r=hit===1?19+20*(t-.5):9;
            drawArt(c,'fx-flame',x+Math.cos(a)*r-12,y+Math.sin(a)*r-26,24,31);
          }
        }else if(fx.kind==='sweeping'){
          ring(24+28*t);
          c.strokeStyle='#F0E4A2';c.lineWidth=1.8;
          for(let i=-1;i<=1;i++){c.beginPath();c.moveTo(p.x+i*14,p.y+8);c.lineTo(p.x+i*14,p.y-24-16*rise);c.stroke();}
          if(hit===1&&!compact)label('−'+COMBO_RULES.sweeping.refundMs/1000+'s',p.x,p.y-50);
        }else if(fx.kind==='pierce'){
          ring(22+32*t);
          c.strokeStyle='#F7DC9C';c.lineWidth=2.2;
          for(let i=0;i<4;i++){
            const a=angle+(i-1.5)*.6,d0=8,d1=20+24*rise;
            c.beginPath();c.moveTo(p.x+Math.cos(a)*d0,p.y+Math.sin(a)*d0);c.lineTo(p.x+Math.cos(a)*d1,p.y+Math.sin(a)*d1);c.stroke();
          }
        }else{
          ring(24+26*t);
          for(let side=-1;side<=1;side+=2)drawArt(c,'card-ambush',p.x+side*(28-10*rise)-11,p.y-14,22,22);
        }
      }else if(fx.kind==='mutiny'){
        ring(20+30*t);
        for(let i=0;i<4;i++){
          const a=i*Math.PI/2+t*3,r=36-18*rise;
          c.strokeStyle=i%2?fx.secondary:fx.accent;c.lineWidth=2.2;
          c.beginPath();c.arc(p.x,p.y,r,a,a+Math.PI*.7);c.stroke();
        }
      }else if(fx.kind==='muster'){
        ring(22+26*t);
        for(let i=-1;i<=1;i+=2)drawArt(c,'prop-drum',p.x+i*34-10,p.y-13-8*rise,20,20);
        // TroopGains displays the actual increase, including any bonus that fits.
      }else{
        if(hit<1){
          const from=start??{x:p.x+(p.x<w/2?90:-90),y:p.y-46};
          const dx=from.x-p.x,dy=from.y-p.y;
          const x=p.x+dx*(1-hit),y=p.y+dy*(1-hit)-12-52*hit*(1-hit);
          c.beginPath();c.moveTo(x+dx*.14,y+dy*.14);c.lineTo(x,y);
          c.strokeStyle=fx.secondary;c.lineWidth=1.8;c.stroke();
          drawArt(c,'card-recall',x-11,y-11,22,22);
        }else{
          ring(28+37*(t-.5));
          if(fx.kind==='return'&&!compact)label('−'+COMBO_RULES.return.refundMs/1000+'s',p.x,p.y-50);
        }
      }
      c.restore();c.restore();
    }

    // Aim at the struck site; reserve its banner before damage receipts are placed.
    const volley=start&&(fx.kind==='firestorm'||fx.kind==='cutoff');
    const short=compact||bottom-top<510||w<320;
    const shift=short&&volley?(start.x<p.x?70:-70):0;
    const lift=volley&&!short?126:94;
    const preferredY=decisiveBanner?top+90:Math.max(top+88,Math.min(bottom-30,p.y-lift));
    const spot=(width:number,height:number)=>clearRow(
      Math.max(width/2+12,Math.min(w-width/2-12,p.x+shift)),preferredY,width,height);
    let width=Math.min(short||decisiveBanner?152:202,w-24),height=decisiveBanner?20:short?32:44;
    let point=spot(width,height);
    if(!point&&height===44){width=Math.min(152,w-24);height=32;point=spot(width,height);}
    if(!point){
      // Dense boards yield the large drum and trim before sacrificing troop counts.
      width=Math.min(116,w-24);height=20;point=spot(width,height);
      if(!point){c.restore();return;}
    }
    const {x:rawCx,y:cy}=point;
    const x=Math.max(12,Math.min(w-width-12,rawCx-width/2)),cx=x+width/2,y=cy-height/2;
    obstacles?.push({x,y,w:width,h:height});
    c.globalAlpha*=alpha;
    let ribbon=comboRibbonGrads.get(c);
    if(!ribbon){
      ribbon=c.createLinearGradient(0,0,1,0);
      ribbon.addColorStop(0,'#24100900');ribbon.addColorStop(.16,'#3D1007EE');
      ribbon.addColorStop(.5,'#1B0804FC');ribbon.addColorStop(.84,'#3D1007EE');ribbon.addColorStop(1,'#24100900');
      comboRibbonGrads.set(c,ribbon);
    }
    c.save();c.translate(x,y);c.scale(Math.max(1,width),1);c.fillStyle=ribbon;c.fillRect(0,0,1,height);c.restore();
    drawInkWash(c,x,y,width,height,true);
    const hit=reduced||age>280?0:Math.sin(Math.PI*age/280);
    c.fillStyle=fx.secondary;c.fillRect(x+12,y,width-24,1+hit);
    if(height===44)drawArt(c,'prop-drum',x+9,cy-15,30,30);
    const tx=cx+(height===44?16:0),title='【'+fx.title+'】';
    const baseSize=height===20?16:height===32?20:24,size=baseSize+(height===20?0:2*hit);
    c.font='900 '+size+'px '+displayFont();c.textBaseline='middle';c.textAlign='center';
    let titleMap=comboTitleGrads.get(c);
    if(!titleMap){titleMap=new Map();comboTitleGrads.set(c,titleMap);}
    let gold=titleMap.get(baseSize);
    if(!gold){
      gold=c.createLinearGradient(0,-baseSize*.48,0,baseSize*.5);
      gold.addColorStop(0,'#FFFFE5');gold.addColorStop(.5,'#FFE391');gold.addColorStop(1,'#F5A837');
      titleMap.set(baseSize,gold);
    }
    c.save();c.translate(tx,cy);
    c.lineJoin='round';c.lineWidth=height===20?3:5;c.strokeStyle='#250600';c.strokeText(title,0,1);
    c.lineWidth=height===20?1.5:3;c.strokeStyle='#381207';c.strokeText(title,0,0);
    c.fillStyle=gold;c.fillText(title,0,0);
    c.restore();
    c.restore();
  }
}
