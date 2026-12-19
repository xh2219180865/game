import type { ActiveCardId, Battle, BattleEvent, Point } from '../core/types.ts';
import type { FieldProjection } from './field-projection.ts';
import { armyPosition } from '../core/geometry.ts';
import { CARDS } from '../core/progress.ts';
import { displayFont } from './typography.ts';
import { drawArt } from './assets.ts';
import { COMBOS, COMBO_RULES, type ComboId } from '../core/strategy-combos.ts';

export type SpectacleTier = 1 | 2 | 3;
interface ActiveSpectacle {
  tier: SpectacleTier;
  title: string;
  subtitle: string;
  kind: ActiveCardId | ComboId;
  target: Point;
  origin?: Point;
  atMs: number;
  durationMs: number;
  accent: string;
  secondary: string;
}

const HEAVY_CARDS = new Set<string>(['barrage', 'feint', 'rampart']);
const PALETTE: Record<string, [string, string]> = {
  firestorm: ['#FF5E2B', '#FFE17D'],
  raid: ['#FF6B35', '#FFD870'],
  fortress: ['#F5C963', '#8ED3FF'],
  muster: ['#FFDB75', '#9DF2AE'],
  cutoff: ['#FF7A38', '#9BF0D0'],
  return: ['#8CE8FF', '#FFE38A'],
  relief: ['#8CE8FF', '#FFE38A'],
  barrage: ['#FF9642', '#FFE89E'],
  feint: ['#F05528', '#FFC66B'],
  rampart: ['#F2C96B', '#8ED0F5'],
  mobilize: ['#F5CF72', '#FFF2BF'],
  supply: ['#8BE89C', '#FFE694'],
  march: ['#7AE5C2', '#FFE599'],
  ambush: ['#7BE0B8', '#FFD978'],
  recall: ['#8CD8F8', '#FFE499'],
};

const FINISH_MS=1200;
export const COMBO_TAB_HEIGHT=28;

/** The tab and the moving border stay inside a single card's hit region. */
export function drawComboTab(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,name:string,remaining:number,clock:number,reduced:boolean):void{
  const pulse=reduced?1:.5+.5*Math.sin(clock/150),top=y-COMBO_TAB_HEIGHT;
  const width=w-3,height=h+COMBO_TAB_HEIGHT-1;
  c.save();
  c.shadowColor='#FFAA19';c.shadowBlur=reduced?0:4+pulse*9;
  c.strokeStyle='#FFC446';c.lineWidth=2+pulse;c.strokeRect(x+1.5,top+1,width,height);
  c.shadowBlur=0;
  const gold=c.createLinearGradient(0,top,0,y);
  gold.addColorStop(0,'#FFF5B5');gold.addColorStop(.5,'#FFCC54');gold.addColorStop(1,'#E78D23');
  c.fillStyle=gold;c.fillRect(x+1.5,top+1,width,COMBO_TAB_HEIGHT-1);
  if(!reduced){
    const length=width+height;
    c.setLineDash([length*.24,length*.76]);c.lineDashOffset=-(clock%950)/950*length;
    c.strokeStyle='#FFFFE2';c.lineWidth=2.2;c.strokeRect(x+1.5,top+1,width,height);
    c.setLineDash([]);
  }
  c.fillStyle='#491B07';c.textAlign='center';c.textBaseline='middle';
  c.font='bold 11px sans-serif';c.fillText('可连携·',x+w/2,top+8,width-2);
  c.font='bold 13px sans-serif';c.fillText(name,x+w/2,top+21,width-2);
  c.fillStyle='#472209';c.fillRect(x+2,y+h-4,w-4,3);
  c.fillStyle='#FFF19A';c.fillRect(x+2,y+h-4,(w-4)*remaining,3);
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
      if(!e.combo&&e.type!=='card')continue;
      const camp = b.camps.find(c => c.id === e.targetId);
      const target = camp ? { x: camp.x, y: camp.y } : e.position ?? { x: 180, y: 260 };

      // Tier 3: Auto-triggered Combo Ultimate (highest priority; queue if another Tier 3 is mid-flight)
      if (e.combo && e.combo in COMBOS) {
        const recall=e.combo==='return'&&b.armies.find(a=>a.id===e.sourceId);
        const arrival=e.combo==='raid'&&events.find(a=>a.type==='arrival'&&a.targetId===e.targetId&&a.faction===e.faction);
        const start=arrival&&b.camps.find(c=>c.id===arrival.sourceId);
        const origin=recall?armyPosition(recall,e.atMs):start?{x:start.x,y:start.y}:undefined;
        const [accent, secondary] = PALETTE[e.combo] ?? ['#FF6B35', '#FFE17D'];
        const next: ActiveSpectacle = {
          tier: 3,
          title: COMBOS[e.combo][0],
          subtitle: '合击绝技',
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
      if (e.type === 'card' && e.faction === 'P' && e.reason && e.reason in CARDS) {
        const tier: SpectacleTier = HEAVY_CARDS.has(e.reason) ? 2 : 1;
        if (this.active && this.active.tier === 3 && b.gameMs - this.active.atMs < this.active.durationMs) continue;
        const [accent, secondary] = PALETTE[e.reason] ?? ['#F5CF72', '#FFE8A6'];
        this.active = {
          tier,
          title: CARDS[e.reason as ActiveCardId].name,
          subtitle: tier === 2 ? '重策临阵' : '军令既出',
          kind: e.reason as ActiveCardId,
          target,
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
    return fx.kind==='firestorm'?14:fx.kind==='muster'||fx.kind==='cutoff'?10:fx.kind==='raid'?7:4;
  }

  shake(gameMs: number, reduced: boolean): number {
    this.advance(gameMs);
    if (reduced || !this.active) return 0;
    const age = gameMs - this.active.atMs;
    const ultimate=this.active.tier===3,life=ultimate?150:300;
    if(age<0||age>=life||this.active.tier===1)return 0;
    return (ultimate?5.6:1.4)*(1-age/life)*Math.sin(age*.14);
  }

  draw(c: CanvasRenderingContext2D, b: Readonly<Battle>, w: number, h: number, top: number, bottom: number, reduced: boolean, project: FieldProjection, decisiveBanner=false, compact=false): void {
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

    if(fx.tier!==3){
      if(fx.tier===2){
        const r=reduced?32:20+34*t;
        c.save();c.beginPath();c.rect(0,top+100,w,Math.max(0,bottom-top-100));c.clip();
        c.globalAlpha*=alpha*(reduced?.55:1-t*.75);
        c.strokeStyle=fx.accent;c.lineWidth=3.2-1.4*t;
        c.beginPath();c.ellipse(p.x,p.y-3,r,r*.36,0,0,Math.PI*2);c.stroke();
        c.strokeStyle=fx.secondary;c.lineWidth=1.2;
        c.beginPath();c.ellipse(p.x,p.y-3,r*.78,r*.28,0,0,Math.PI*2);c.stroke();
        c.restore();
      }
      const x=Math.max(44,Math.min(w-44,p.x)),y=Math.max(top+71,p.y-28-(reduced?0:18*t));
      c.globalAlpha*=alpha;c.font=`700 ${fx.tier===2?16:14}px serif`;c.textAlign='center';c.textBaseline='middle';
      const tw=Math.max(54,c.measureText(fx.title).width+16),th=fx.tier===2?24:20;
      c.fillStyle='#240F07CC';c.fillRect(x-tw/2,y-th/2,tw,th);
      c.strokeStyle=fx.accent+'CC';c.lineWidth=1;c.strokeRect(x-tw/2,y-th/2,tw,th);
      c.lineWidth=3;c.strokeStyle='#281109';c.strokeText(fx.title,x,y);
      c.fillStyle=fx.secondary;c.fillText(fx.title,x,y);c.restore();return;
    }
    // Keep the scoreboard, decisive timer and rack clear of the veil and projectiles.
    c.save();c.beginPath();c.rect(0,top+100,w,Math.max(0,bottom-top-100));c.clip();
    if(reduced){
      c.strokeStyle=fx.accent;c.lineWidth=3;
      c.beginPath();c.ellipse(p.x,p.y-3,40,17,0,0,Math.PI*2);c.stroke();
      c.restore();
    }else{
      c.save();c.globalAlpha*=alpha*.28;
      const spot=c.createRadialGradient(p.x,p.y,40,p.x,p.y,Math.max(w,h)*.62);
      spot.addColorStop(0,'#12090500');spot.addColorStop(1,'#0A0503');
      c.fillStyle=spot;c.fillRect(0,top,w,bottom-top);c.restore();

      // Keep the centre and the count below the gate readable.
      c.save();c.globalAlpha*=alpha;c.lineCap='round';
      const phase=t,hit=Math.min(1,phase*2),rise=1-(1-hit)**3;
      const line=(x:number,y:number,u:number,v:number,color:string,size:number)=>{
        c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.strokeStyle=color;c.lineWidth=size;c.stroke();
      };
      const curve=(x:number,y:number,u:number,v:number,bend:number,color:string,size:number)=>{
        const mx=(x+u)/2-(v-y)*bend,my=(y+v)/2+(u-x)*bend;
        c.beginPath();c.moveTo(x,y);c.lineTo((x+mx)/2,(y+my)/2);c.lineTo(mx,my);c.lineTo((mx+u)/2,(my+v)/2);c.lineTo(u,v);c.strokeStyle=color;c.lineWidth=size;c.stroke();
      };
      const ring=(color:string,r:number,weight:number)=>{
        c.strokeStyle=color;c.lineWidth=weight;c.beginPath();c.ellipse(p.x,p.y-3,r,r*.34,0,0,2*Math.PI);c.stroke();
      };
      const label=(text:string,x:number,y:number)=>{
        c.font='bold 20px serif';c.textAlign='center';c.textBaseline='middle';c.lineWidth=3;
        c.strokeStyle='#24150D';c.strokeText(text,x,y);c.fillStyle='#FFE18B';c.fillText(text,x,y);
      };
      // Reserve shadow blur for the title.
      c.shadowBlur=0;
      const start=fx.origin&&project(fx.origin.x,fx.origin.y);
      if(fx.kind==='firestorm'){
        if(phase>.32){ring('#3B1D12',39,5);ring('#E88535',41,1.8);}
        for(let i=0;i<14;i++){
          const fall=(phase*2.3+i*.37)%1;
          const x=p.x+(i*31%74)-37-(1-fall)*72,y=p.y-(1-fall)*162-(i%3)*6;
          curve(x-18,y-36,x,y,.14,'#C94B1AB8',2.8);
          curve(x-8,y-16,x,y,.1,'#F6D789',1.4);
          if(fall>.74)drawArt(c,'fx-flame',x-15,y-34,30,38);
        }
      }else if(fx.kind==='cutoff'){
        for(let i=0;i<10;i++){
          const side=i%2?1:-1,f=(phase*2+i*.21)%1;
          const x=p.x+side*(118-f*138),y=p.y-14+(i%5-2)*6-30*(1-f);
          curve(x+side*28,y-9,x,y,side*.12,'#5B8BA3CC',2.6);
          curve(x+side*17,y-5,x,y,side*.08,'#E6F4F9',1.3);
          if(f>.76)curve(x,y,x+side*7,y-10,side*.15,'#EAB85E',1.8);
        }
      }else if(fx.kind==='fortress'){
        const height=rise*66;
        const wall=c.createLinearGradient(0,p.y-height,0,p.y);
        wall.addColorStop(0,'#F5D882B0');wall.addColorStop(.3,'#B87D2E30');wall.addColorStop(1,'#9E6F2900');
        c.fillStyle=wall;c.fillRect(p.x-43,p.y-height,86,height);
        ring('#E5B255',33+16*rise,2.6);
        for(const side of [-1,1])drawArt(c,'card-rampart',p.x+side*39-14,p.y-height*.62,28,32);
        line(p.x-41,p.y-height,p.x+41,p.y-height,'#F8E5A3',1.8);
      }else if(fx.kind==='raid'){
        const angle=start?Math.atan2(p.y-start.y,p.x-start.x):0;
        const run=start?Math.min(120,Math.hypot(p.y-start.y,p.x-start.x)):96;
        c.save();c.translate(p.x,p.y-10);c.rotate(angle);
        const x=-run*(1-hit);
        if(phase<.61)for(const side of [-1,1]){
          curve(x-36,side*14,x,0,side*.12,'#C84B18A8',5);
          curve(x-28,side*11,x,0,side*.08,'#F8D978',1.8);
          drawArt(c,'fx-flame',x-38,side*11-19,31,34);
        }
        if(hit===1)for(let i=-3;i<=3;i++){
          const a=i*.36,r=22+(phase-.5)*109;
          drawArt(c,'fx-flame',Math.cos(a)*r-15,Math.sin(a)*r-22,30,42);
        }
        c.restore();
      }else if(fx.kind==='muster'){
        for(const side of [-1,1])for(let j=0;j<2;j++)
          drawArt(c,'silk-plain-1',p.x+side*(32+15*j)-17,p.y-(66-j*29)*rise,34,25);
        for(let i=0;i<10;i++){
          const r=72*(1-(phase*2+i*.17)%1),a=i*2.4;
          curve(p.x+r*Math.cos(a),p.y-10+r*.35*Math.sin(a),p.x+(r+7)*Math.cos(a),p.y-10+(r+7)*.35*Math.sin(a),.18,'#F2CF78',2.4);
        }
        if(!compact)label('+'+COMBO_RULES.muster.extraTroops,p.x,p.y-57*rise);
      }else{
        const from=start??{x:p.x+(p.x<w/2?140:-140),y:p.y-56};
        const dx=from.x-p.x,dy=from.y-p.y;
        if(hit<1)for(let i=0;i<3;i++){
          const side=i-1,offset=side*32*Math.sin(hit*Math.PI);
          const x=p.x+dx*(1-hit)+offset,y=p.y+dy*(1-hit)-14-74*hit*(1-hit);
          curve(from.x,from.y-12,x,y,side*.32,side?'#90E8FF':'#FFF4BE',3.5-Math.abs(side));
        }
        if(hit===1){
          ring('#8AD4D8',30+65*(phase-.5),2.4);
          if(fx.kind==='return'&&!compact){
            const travel=Math.min(1,(phase-.5)*2.7);
            const x=p.x+(w/2-p.x)*travel,y=p.y-32+(bottom-p.y+13)*travel;
            curve(x,y-24,x,y,.12,'#F5D88A',2.4);
            label('−'+COMBO_RULES.return.refundMs/1000+'s',x+26,y);
          }
        }
      }
      c.restore();c.restore();
    }

    // Slam into the clear strip below the standings. Keep the timer readable.
    const width=Math.min(310,w-16),height=decisiveBanner?20:40;
    const cx=w/2,cy=top+(decisiveBanner?90:83),x=cx-width/2,y=cy-height/2;
    const slam=reduced||decisiveBanner?1:1+.22*Math.exp(-age/85)*Math.cos(age/42);
    c.globalAlpha*=alpha;
    c.translate(cx,cy);c.scale(slam,slam);c.translate(-cx,-cy);
    const ribbon=c.createLinearGradient(x,0,x+width,0);
    ribbon.addColorStop(0,'#42140900');ribbon.addColorStop(.15,'#581B09F2');
    ribbon.addColorStop(.5,'#280D06FA');ribbon.addColorStop(.85,'#581B09F2');ribbon.addColorStop(1,'#42140900');
    const trim=c.createLinearGradient(x,0,x+width,0);
    trim.addColorStop(0,'#DFB26200');trim.addColorStop(.22,fx.accent);trim.addColorStop(.5,'#FFF6BB');trim.addColorStop(.78,fx.accent);trim.addColorStop(1,'#DFB26200');
    c.fillStyle=ribbon;c.fillRect(x,y,width,height);
    c.fillStyle=trim;c.fillRect(x,y,width,1.5);c.fillRect(x,y+height-1.5,width,1.5);
    if(!decisiveBanner)drawArt(c,'prop-drum',cx-114,cy-19,38,38);
    const tx=cx+(decisiveBanner?0:12),title='【'+fx.title+'】';
    c.font='900 '+(decisiveBanner?16:27)+'px '+displayFont();c.textBaseline='middle';c.textAlign='center';
    c.lineWidth=3;c.strokeStyle='#240C05';c.strokeText(title,tx,cy);
    c.shadowBlur=reduced?0:7;c.shadowColor=fx.accent;
    const ink=c.createLinearGradient(0,y,0,y+height);
    ink.addColorStop(.22,'#FFFEDE');ink.addColorStop(.8,'#FFBE45');
    c.fillStyle=ink;c.fillText(title,tx,cy);
    c.restore();
  }
}
