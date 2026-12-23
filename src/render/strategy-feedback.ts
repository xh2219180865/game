import type { FieldProjection } from './field-projection.ts';
import type { ActiveCardId, Battle, BattleEvent } from '../core/types.ts';
import { ALL_ACTIVE_IDS, MAX_STRATEGIES, equippedOrders } from '../core/tactics.ts';

import { validSupply } from './tactic-impact.ts';
import { VFX_LIMITS } from './vfx-budget.ts';
import { rampartHit } from './combat-feedback.ts';
import { cooldownCenter, cooldownRadius } from './order-card.ts';

type Kind='ring'|'spark'|'smoke'|'supply'|'hit'|'refund';
type Particle={active:boolean;kind:Kind;city:string;owner:string|null;at:number;life:number;slot:number;seed:number;refundMs:number;trails?:number};
export const STRATEGY_PARTICLE_LIMIT=VFX_LIMITS.strategy;
export const STRATEGY_REFUND_LIMIT=VFX_LIMITS.strategyRefund;
export const ORDER_VISIBLE_COUNT=5;
const ORDER_GAP=5,ORDER_PADDING=10;
export function orderCardWidth(width:number):number{
  return Math.floor((Math.min(width,480)-2*ORDER_PADDING-(ORDER_VISIBLE_COUNT-1)*ORDER_GAP)/ORDER_VISIBLE_COUNT);
}
export function orderCardHeight(width:number,usableHeight:number):number{
  // Reserve room for the map on short phones, independent of the inventory.
  return Math.min(86,Math.round(orderCardWidth(width)*86/70),60+Math.floor(Math.max(0,usableHeight-394)/6));
}
export interface OrderTrackMetrics{cardWidth:number;gap:number;step:number;startX:number;totalWidth:number;maxScroll:number;scrollable:boolean;}
export function orderTrackMetrics(width:number,count:number):OrderTrackMetrics{
  const cardWidth=orderCardWidth(width),gap=ORDER_GAP,step=cardWidth+gap;
  const visible=Math.min(count,ORDER_VISIBLE_COUNT);
  const span=visible*cardWidth+Math.max(0,visible-1)*gap;
  const maxScroll=(count-visible)*step;
  return {cardWidth,gap,step,startX:(width-span)/2,totalWidth:maxScroll?width+maxScroll:span,maxScroll,scrollable:maxScroll>0};
}
export const orderColumns=(count:number)=>count;
export const orderWidth=(width:number,count:number)=>orderTrackMetrics(width,count).cardWidth;
export function orderCenterX(width:number,count:number,index:number,scrollX=0){
  const m=orderTrackMetrics(width,count);
  return m.startX+index*m.step+m.cardWidth/2-scrollX;
}
const FLIGHT_MS=350,RECEIPT_MS=850;
const makeParticle=():Particle=>({active:false,kind:'ring',city:'',owner:null,at:0,life:0,slot:0,seed:0,refundMs:0});

/** Presentation-only, bounded storage. All lifetimes use the pausable battle clock. */
export class StrategyFeedback {
  private readonly pool:Particle[]=Array.from({length:STRATEGY_PARTICLE_LIMIT},makeParticle);
  private readonly refundPool:Particle[]=Array.from({length:STRATEGY_REFUND_LIMIT},makeParticle);
  private ids:readonly ActiveCardId[]=ALL_ACTIVE_IDS;
  private initialized=false;
  private smokeTick=-1;
  private lastRefund=0;
  private readonly drumEnds=new Map<string,number>();
  private readonly drumTicks=new Map<string,number>();
  reset():void{
    for(const p of this.pool)p.active=false;
    for(const p of this.refundPool)p.active=false;
    this.initialized=false;this.ids=ALL_ACTIVE_IDS;this.smokeTick=-1;this.lastRefund=0;this.drumTicks.clear();this.drumEnds.clear();
  }
  observe(b:Battle):void{
    const player=b.factions.find(f=>f.id==='P')!;
    this.ids=equippedOrders(b,player);
    // A resumed match may start on the last tick before the simulation clears the deadline.
    if(!this.initialized)for(const city of b.camps)if(city.mobilizeUntil>b.gameMs)this.drumEnds.set(city.id,city.mobilizeUntil);
    this.initialized=true;
  }
  boosted(b:Battle,e:BattleEvent):boolean{
    if(e.type!=='production'||e.atMs<=0||e.atMs>b.gameMs||!Number.isSafeInteger(e.amount)||!(e.amount!>0))return false;
    const camp=b.camps.find(c=>c.id===e.targetId);
    return !!camp&&camp.feintUntil<=e.atMs&&Math.max(camp.mobilizeUntil,this.drumEnds.get(camp.id)??0)>=e.atMs;
  }
  private spawn(kind:Exclude<Kind,'refund'>,city:string,owner:string|null,at:number,life:number,slot=0,seed=0,delay=0):void{
    for(let i=0;i<this.pool.length;i++){
      const p=this.pool[i]!;
      if(p.active&&p.at+p.life>at)continue;
      p.active=true;p.kind=kind;p.city=city;p.owner=owner;p.at=at+delay;p.life=life;p.slot=slot;p.seed=seed;return;
    }
  }
  consume(b:Battle,e:BattleEvent,reduced:boolean,delay=0):void{
    if(!Number.isSafeInteger(e.atMs)||e.atMs<0)return;
    const city=b.camps.find(c=>c.id===e.targetId);
    if(!city)return;
    if(e.type==='capture'){
      if(!e.faction||e.atMs>b.gameMs||!Number.isSafeInteger(e.id))return;
      if(e.faction==='P'&&b.engagementVersion===1&&e.orderRefunds&&Number.isSafeInteger(e.cooldownRefundMs)&&e.cooldownRefundMs!>0){
        if(e.id<=this.lastRefund)return;
        this.ids=equippedOrders(b,b.factions.find(f=>f.id==='P')!);
        const recipients=this.ids.filter(id=>!!e.orderRefunds![id]);
        for(const [slot,id] of this.ids.entries()){
          if(slot>=this.refundPool.length)break;
          const refund=e.orderRefunds[id];
          if(!refund||!Number.isSafeInteger(refund)||refund<0||refund>e.cooldownRefundMs!)continue;
          // Each card owns one reserved slot in the dedicated refund pool.
          this.lastRefund=e.id;
          const p=this.refundPool[slot]!;
          const pending=p.active&&p.kind==='refund'&&(p.at===e.atMs||p.seed===0&&e.atMs<p.at+FLIGHT_MS);
          p.trails=recipients.length===1?2:recipients.indexOf(id)<3?1:0;
          p.refundMs=refund+(pending?p.refundMs:0);
          p.active=true;p.kind='refund';p.city=city.id;p.owner=e.faction;p.slot=slot;
          p.at=e.atMs;p.life=RECEIPT_MS+(reduced?0:FLIGHT_MS);p.seed=reduced?1:0;
        }
      }
      this.drumTicks.delete(city.id);this.drumEnds.delete(city.id);
      for(const p of this.pool)if(p.active&&p.city===city.id){
        if(p.owner!==e.faction||p.kind==='smoke'||p.kind==='spark')p.active=false;
      }
      for(const p of this.refundPool)if(p.active&&p.city===city.id&&p.owner!==e.faction&&p.seed===0&&e.atMs<p.at+FLIGHT_MS){
        // A lost city cannot keep sending a trail. Its earned discount still stands.
        p.seed=1;p.life=RECEIPT_MS;
      }
    }
    if((e.type==='fire-spread'||e.type==='card'&&(e.reason==='mobilize'||e.reason==='feint'))&&city.mobilizeUntil>e.atMs){
      this.drumTicks.delete(city.id);
      this.drumEnds.set(city.id,city.mobilizeUntil);
    }
    if(reduced)return;
    if(e.type==='card'&&e.reason==='supply'&&e.faction===city.owner&&validSupply(e.amount)&&e.atMs<=b.gameMs){
      for(let i=0;i<6;i++)this.spawn('supply',city.id,city.owner,e.atMs,460+i*40,0,i);
    }
    if(this.boosted(b,e)){
      // Pulse on the first actual gain of each recruitment second, including the final boundary.
      const tick=Math.floor(((this.drumEnds.get(city.id)??city.mobilizeUntil)-e.atMs)/1000);
      if(this.drumTicks.get(city.id)!==tick){
        this.drumTicks.set(city.id,tick);
        this.spawn('ring',city.id,city.owner,e.atMs,650);
      }
    }
    if(rampartHit(e)&&city.owner&&e.atMs<=b.gameMs&&(city.rampartUntil??0)>Math.max(b.gameMs,e.atMs+delay)){
      const side=(b.camps.find(c=>c.id===e.sourceId)?.x??e.position?.x??city.x)>=city.x?1:-1;
      for(let i=-1;i<=1;i++)this.spawn('hit',city.id,city.owner,e.atMs,300,side,i,delay);
    }
  }
  draw(c:CanvasRenderingContext2D,b:Battle,bx:number,by:number,k:number,width:number,slotY:number,reduced:boolean,clipTop:number,project?:FieldProjection,scrollX=0):void{
    const now=b.gameMs,tick=Math.floor(now/240);
    if(tick!==this.smokeTick){
      this.smokeTick=tick;
      if(!reduced)for(const city of b.camps)if(city.feintUntil>now){
        this.spawn('smoke',city.id,city.owner,tick*240,1000,0,tick%5);
        this.spawn('spark',city.id,city.owner,tick*240,700,1,tick%3);
      }
    }
    c.save();c.beginPath();c.rect(0,clipTop,width,Math.max(0,slotY-clipTop));c.clip();
    const render=(p:Particle)=>{
      if(!p.active)return;
      if(reduced&&p.kind!=='refund'){p.active=false;return;}
      const age=now-p.at;if(age<0)return;if(age>=p.life){p.active=false;return;}
      if(reduced&&p.kind==='refund'&&p.seed===0){
        // Switching motion off settles an in-flight receipt without replay on resume.
        p.at+=Math.min(age,FLIGHT_MS);p.life=RECEIPT_MS;p.seed=1;return;
      }
      const city=b.camps.find(city=>city.id===p.city);if(!city||p.kind!=='refund'&&city.owner!==p.owner){p.active=false;return;}
      // At natural expiry the last wisps finish their flight, without new emissions.
      if(p.kind==='spark'&&city.feintUntil<=now||p.kind==='ring'&&city.feintUntil>now||p.kind==='hit'&&(city.rampartUntil??0)<=now){p.active=false;return;}
      const center=project?.(city.x,city.y);
      const x=center?.x??bx+city.x*k,y=center?.y??by+city.y*k,t=age/p.life;
      c.save();c.globalAlpha*=1-t;c.strokeStyle='#CEAD76';c.fillStyle='#E6CB92';c.lineWidth=1.4;
      if(p.kind==='refund'){
        if(!reduced&&p.seed===0&&age<FLIGHT_MS){
          const u=age/FLIGHT_MS,alpha=c.globalAlpha;
          const ex=Math.max(12,Math.min(width-12,orderCenterX(width,this.ids.length,p.slot,scrollX))),ey=slotY;
          for(let i=0;i<(p.trails??0);i++){
            const bend=p.trails===2?(i?38:-38):(p.slot-2.5)*14;
            const cx=x+(ex-x)*.35+bend,cy=Math.max(clipTop,Math.min(y,ey)-72);
            for(let j=0;j<5;j++){
              const v=Math.max(0,u-j*.017),tail=Math.max(0,v-.018);
              c.globalAlpha=alpha*(1-j/5);c.lineWidth=1.8-j*.25;c.strokeStyle='#EAD099';
              c.beginPath();
              c.moveTo((1-v)**2*x+2*(1-v)*v*cx+v*v*ex,(1-v)**2*y+2*(1-v)*v*cy+v*v*ey);
              c.lineTo((1-tail)**2*x+2*(1-tail)*tail*cx+tail*tail*ex,(1-tail)**2*y+2*(1-tail)*tail*cy+tail*tail*ey);
              c.stroke();
            }
            c.globalAlpha=alpha;c.fillStyle='#F8DDAA';c.beginPath();
            c.arc((1-u)**2*x+2*(1-u)*u*cx+u*u*ex,(1-u)**2*y+2*(1-u)*u*cy+u*u*ey,2,0,Math.PI*2);c.fill();
          }
        }
      }else if(p.kind==='supply'){
        const angle=p.seed*Math.PI/3+.3,r=(43-36*t)*k;
        const dx=Math.cos(angle),dy=Math.sin(angle)*.48;
        c.lineCap='round';c.strokeStyle='#E6C27E';c.lineWidth=1.8-t;
        c.beginPath();c.moveTo(x+dx*(r+8*k),y+8*k+dy*(r+8*k));c.lineTo(x+dx*r,y+8*k+dy*r);c.stroke();
      }else if(p.kind==='smoke'){
        c.globalAlpha*=.3;c.fillStyle='#302722';c.beginPath();
        c.ellipse(x+((p.seed%2?17:-17)+t*12+Math.sin(t*4+p.seed)*4)*k,y-(20+t*37)*k,(5+t*7)*k,(6+t*9)*k,-.24,0,Math.PI*2);c.fill();
      }else if(p.kind==='spark'){
        const dx=(p.seed%2?20:-20)+Math.sin(t*7+p.seed)*4;
        c.globalAlpha*=.84;c.fillStyle='#FFA237';c.beginPath();c.arc(x+dx*k,y-(18+t*40)*k,1.35-t,0,Math.PI*2);c.fill();
      }else if(p.kind==='hit'){
        const scale=Math.max(.75,Math.min(1.12,k));
        c.translate(x,y);c.scale(scale*p.slot,scale);
        c.translate(32+16*t,-19+18*p.seed*t+9*t*t);c.rotate(p.seed*.95+t*.4);
        c.strokeStyle='#E6BE7D';
        c.beginPath();c.moveTo(0,0);c.lineTo(11*(1-t),0);c.stroke();
      }else{
        const r=22+23*t;c.beginPath();c.ellipse(x,y+14,r*k,r*.4*k,0,0,Math.PI*2);c.stroke();
      }
      c.restore();
    };
    for(const p of this.pool)render(p);
    for(const p of this.refundPool)render(p);
    c.restore();
  }

  digitScale(id:ActiveCardId,now:number,reduced:boolean):number{
    const slot=this.ids.indexOf(id),p=slot>=0?this.refundPool[slot]:undefined;
    if(reduced||slot<0||!p?.active||p.kind!=='refund'||p.seed)return 1;
    const progress=(now-p.at-FLIGHT_MS)/260;
    return progress>0&&progress<1?1+.08*Math.sin(progress*Math.PI):1;
  }

  /** Highlight the arc actually gained, leaving the authoritative countdown visible. */
  drawSlot(c:CanvasRenderingContext2D,id:ActiveCardId,now:number,x:number,y:number,w:number,h:number,reduced:boolean,left=0,total=0):void{
    const slot=this.ids.indexOf(id);
    if(slot<0||slot>=Math.min(MAX_STRATEGIES,this.refundPool.length))return;
    const p=this.refundPool[slot]!;
    if(!p.active||p.kind!=='refund')return;
    const age=now-p.at-(reduced||p.seed===1?0:FLIGHT_MS);
    if(age<0||age>=RECEIPT_MS)return;
    // Multiple receipts align directly under their countdowns.
    const text=`-${p.refundMs/1000}s`,wide=this.ids.length===1&&w>=70;
    const cx=x+w/2,yy=y+h-9,band=w-6;
    const still=reduced||p.seed===1,flash=still?0:Math.max(0,1-age/430);
    c.save();c.setLineDash([]);c.globalAlpha*=still?1:Math.min(1,(RECEIPT_MS-age)/200);
    if(flash){
      c.strokeStyle='#40F99A55';c.lineWidth=3.5;c.strokeRect(x+1.5,y+.5,w-3,h-1);
    }
    c.strokeStyle='#6AF5AE';c.lineWidth=1.5+flash;
    c.strokeRect(x+2,y+1,w-4,h-2);
    if(!still&&total>0&&left>=0&&left<total){
      const end=Math.PI*(1.5-2*left/total),gain=Math.PI*2*Math.min(p.refundMs,total-left)/total;
      const sweep=1-Math.max(0,1-age/280)**3;
      c.lineCap='round';c.strokeStyle='#FFE795';c.lineWidth=2.5+flash;
      c.beginPath();c.arc(cx,cooldownCenter(y,h),cooldownRadius(w,h),end-gain,end-gain*(1-sweep));c.stroke();
    }
    c.fillStyle='#092D20';c.fillRect(cx-band/2,yy-7,band,14);
    c.textAlign='center';c.textBaseline='middle';
    if(wide){
      c.font='600 12px sans-serif';c.fillStyle='#FFF0B2';c.fillText('冷却',cx-band/2+15,yy);
    }
    const space=band-(wide?30:3);
    c.font='800 '+Math.min(12,space/(text.length*.57))+'px Arial, sans-serif';
    c.fillStyle='#8DFFBA';c.fillText(text,cx+(wide?14:0),yy,space);c.restore();
  }
}
