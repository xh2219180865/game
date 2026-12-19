import type { FieldProjection } from './field-projection.ts';
import type { ActiveCardId, Battle, BattleEvent } from '../core/types.ts';
import { ALL_ACTIVE_IDS, equippedOrders } from '../core/tactics.ts';

import { validSupply } from './tactic-impact.ts';
import { VFX_LIMITS } from './vfx-budget.ts';
import { rampartHit } from './combat-feedback.ts';

type Kind='ring'|'spark'|'smoke'|'supply'|'hit'|'refund';
type Particle={active:boolean;kind:Kind;city:string;owner:string|null;at:number;life:number;slot:number;seed:number;refundMs:number;trails?:number};
export const STRATEGY_PARTICLE_LIMIT=VFX_LIMITS.strategy;
const REFUND_START=STRATEGY_PARTICLE_LIMIT-ALL_ACTIVE_IDS.length;
const FLIGHT_MS=350,RECEIPT_MS=850;

/** Presentation-only, bounded storage. All lifetimes use the pausable battle clock. */
export class StrategyFeedback {
  private readonly pool:Particle[]=Array.from({length:STRATEGY_PARTICLE_LIMIT},()=>({active:false,kind:'ring',city:'',owner:null,at:0,life:0,slot:0,seed:0,refundMs:0}));
  private ids:readonly ActiveCardId[]=ALL_ACTIVE_IDS;
  private initialized=false;
  private smokeTick=-1;
  private lastRefund=0;
  private readonly drumEnds=new Map<string,number>();
  private readonly drumTicks=new Map<string,number>();
  reset():void{for(const p of this.pool)p.active=false;this.initialized=false;this.ids=ALL_ACTIVE_IDS;this.smokeTick=-1;this.lastRefund=0;this.drumTicks.clear();this.drumEnds.clear();}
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
    for(let i=0;i<REFUND_START;i++){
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
          const refund=e.orderRefunds[id];
          if(!refund||!Number.isSafeInteger(refund)||refund<0||refund>e.cooldownRefundMs!)continue;
          // Each card owns one reserved slot. Sum same-tick awards and flights
          // that have yet to display their first receipt, never a prior receipt.
          this.lastRefund=e.id;
          const p=this.pool[REFUND_START+slot]!;
          const pending=p.active&&(p.at===e.atMs||p.seed===0&&e.atMs<p.at+FLIGHT_MS);
          p.trails=recipients.length===1?2:recipients.indexOf(id)<3?1:0;
          p.refundMs=refund+(pending?p.refundMs:0);
          p.active=true;p.kind='refund';p.city=city.id;p.owner=e.faction;p.slot=slot;
          p.at=e.atMs;p.life=RECEIPT_MS+(reduced?0:FLIGHT_MS);p.seed=reduced?1:0;
        }
      }
      this.drumTicks.delete(city.id);this.drumEnds.delete(city.id);
      for(const p of this.pool)if(p.active&&p.city===city.id){
        if(p.kind!=='refund'){
          if(p.owner!==e.faction||p.kind==='smoke'||p.kind==='spark')p.active=false;
        }else if(p.owner!==e.faction&&p.seed===0&&e.atMs<p.at+FLIGHT_MS){
          // A lost city cannot keep sending a trail. Its earned discount still stands.
          p.seed=1;p.life=RECEIPT_MS;
        }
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
  draw(c:CanvasRenderingContext2D,b:Battle,bx:number,by:number,k:number,width:number,slotY:number,reduced:boolean,clipTop:number,project?:FieldProjection):void{
    const now=b.gameMs,tick=Math.floor(now/240);
    if(tick!==this.smokeTick){
      this.smokeTick=tick;
      if(!reduced)for(const city of b.camps)if(city.feintUntil>now){
        this.spawn('smoke',city.id,city.owner,tick*240,1000,0,tick%5);
        this.spawn('spark',city.id,city.owner,tick*240,700,1,tick%3);
      }
    }
    c.save();c.beginPath();c.rect(0,clipTop,width,Math.max(0,slotY-clipTop));c.clip();
    for(const p of this.pool){
      if(!p.active)continue;
      if(reduced&&p.kind!=='refund'){p.active=false;continue;}
      const age=now-p.at;if(age<0)continue;if(age>=p.life){p.active=false;continue;}
      if(reduced&&p.kind==='refund'&&p.seed===0){
        // Switching motion off settles an in-flight receipt without replay on resume.
        p.at+=Math.min(age,FLIGHT_MS);p.life=RECEIPT_MS;p.seed=1;continue;
      }
      const city=b.camps.find(city=>city.id===p.city);if(!city||p.kind!=='refund'&&city.owner!==p.owner){p.active=false;continue;}
      // At natural expiry the last wisps finish their flight, without new emissions.
      if(p.kind==='spark'&&city.feintUntil<=now||p.kind==='ring'&&city.feintUntil>now||p.kind==='hit'&&(city.rampartUntil??0)<=now){p.active=false;continue;}
      const center=project?.(city.x,city.y);
      const x=center?.x??bx+city.x*k,y=center?.y??by+city.y*k,t=age/p.life;
      c.save();c.globalAlpha*=1-t;c.strokeStyle='#E8BF69';c.fillStyle='#FFE2A0';c.lineWidth=1.8;
      if(p.kind==='refund'){
        if(!reduced&&p.seed===0&&age<FLIGHT_MS){
          const u=age/FLIGHT_MS,step=(width-16)/Math.max(3,this.ids.length);
          const ex=width/2+(p.slot+.5-this.ids.length/2)*step,ey=slotY;
          for(let i=0;i<(p.trails??0);i++){
            const bend=p.trails===2?(i?38:-38):(p.slot-2.5)*14;
            const cx=x+(ex-x)*.35+bend,cy=Math.max(clipTop,Math.min(y,ey)-72);
            c.shadowColor='#FFB334';c.shadowBlur=6;
            for(let j=0;j<9;j++){
              const v=Math.max(0,u-j*.017),tail=Math.max(0,v-.018);
              c.globalAlpha=1-j/9;c.lineWidth=2.5-j*.23;c.strokeStyle='#FFE689';
              c.beginPath();
              c.moveTo((1-v)**2*x+2*(1-v)*v*cx+v*v*ex,(1-v)**2*y+2*(1-v)*v*cy+v*v*ey);
              c.lineTo((1-tail)**2*x+2*(1-tail)*tail*cx+tail*tail*ex,(1-tail)**2*y+2*(1-tail)*tail*cy+tail*tail*ey);
              c.stroke();
            }
            c.globalAlpha=1;c.fillStyle='#FFF5BF';c.beginPath();
            c.arc((1-u)**2*x+2*(1-u)*u*cx+u*u*ex,(1-u)**2*y+2*(1-u)*u*cy+u*u*ey,2.8,0,Math.PI*2);c.fill();
          }
        }
      }else if(p.kind==='supply'){
        const angle=p.seed*Math.PI/3+t*.65,r=(44-37*t)*k;
        c.fillStyle='#e3ffac';c.shadowColor='#94ed63';c.shadowBlur=6;
        c.beginPath();c.arc(x+Math.cos(angle)*r,y+8*k+Math.sin(angle)*r*.57,2.6-t,0,Math.PI*2);c.fill();
      }else if(p.kind==='smoke'){
        c.globalAlpha*=.28;c.fillStyle='#302722';c.shadowColor='#36251db0';c.shadowBlur=6*k;c.beginPath();
        c.ellipse(x+(t*14+Math.sin(t*4+p.seed)*6)*k,y-(20+t*44)*k,(4+t*9)*k,(6+t*10)*k,-.24,0,Math.PI*2);c.fill();
      }else if(p.kind==='spark'){
        const dx=(p.seed-1)*9+Math.sin(t*7+p.seed)*5;
        c.fillStyle='#FFA237';c.beginPath();c.arc(x+dx*k,y-(18+t*46)*k,1.9-t,0,Math.PI*2);c.fill();
      }else if(p.kind==='hit'){
        const scale=Math.max(.75,Math.min(1.12,k));
        c.translate(x,y);c.scale(scale*p.slot,scale);
        c.translate(32+16*t,-19+18*p.seed*t+9*t*t);c.rotate(p.seed*.95+t*.4);
        c.strokeStyle='#fff1ba';c.shadowColor='#ed9b31';c.shadowBlur=4;
        c.beginPath();c.moveTo(0,0);c.lineTo(11*(1-t),0);c.stroke();
      }else{
        const r=22+23*t;c.beginPath();c.ellipse(x,y+14,r*k,r*.4*k,0,0,Math.PI*2);c.stroke();
      }
      c.restore();
    }c.restore();
  }

  digitScale(id:ActiveCardId,now:number,reduced:boolean):number{
    const slot=this.ids.indexOf(id),p=this.pool[REFUND_START+slot];
    if(reduced||slot<0||!p?.active||p.seed)return 1;
    const progress=(now-p.at-FLIGHT_MS)/260;
    return progress>0&&progress<1?1+.35*Math.sin(progress*Math.PI):1;
  }

  /** The order rack has a bottom gutter even on the shortest usable board. */
  drawSlot(c:CanvasRenderingContext2D,id:ActiveCardId,now:number,x:number,y:number,w:number,h:number,reduced:boolean):void{
    const slot=this.ids.indexOf(id);
    if(slot<0||slot>=ALL_ACTIVE_IDS.length)return;
    const p=this.pool[REFUND_START+slot]!;
    if(!p.active)return;
    const age=now-p.at-(reduced||p.seed===1?0:FLIGHT_MS);
    if(age<0||age>=RECEIPT_MS)return;
    const text=`-${p.refundMs/1000}s`,yy=y+14;
    c.save();c.globalAlpha*=reduced?1:Math.min(1,(RECEIPT_MS-age)/200);
    if(!reduced){c.shadowColor='#FFB330';c.shadowBlur=10*Math.max(0,1-age/350);}
    c.strokeStyle='#FFE1A0';c.lineWidth=reduced?1:2;c.strokeRect(x+3,y+2,w-6,h-4);
    c.shadowBlur=0;c.fillStyle='#241207';c.fillRect(x+4,y+4,w-8,19);c.font='700 15px sans-serif';c.textAlign='center';c.textBaseline='middle';
    c.strokeStyle='#241208';c.lineWidth=1.5;c.strokeText(text,x+w/2,yy,w-2);
    c.fillStyle='#FFE1A0';c.fillText(text,x+w/2,yy,w-2);c.restore();
  }
}
