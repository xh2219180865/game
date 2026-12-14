import type { FieldProjection } from './field-projection.ts';
import type { ActiveCardId, Battle, BattleEvent } from '../core/types.ts';
import { ALL_ACTIVE_IDS, equippedOrders, tacticCooldown } from '../core/tactics.ts';

import { ENGAGEMENT_V1, MOBILIZE } from '../core/config.ts';
import { VFX_LIMITS } from './vfx-budget.ts';

type Kind='ring'|'spark'|'smoke'|'chevron'|'hit'|'refund';
type Particle={active:boolean;kind:Kind;city:string;owner:string|null;at:number;life:number;slot:number;seed:number;refundMs:number};
export const STRATEGY_PARTICLE_LIMIT=VFX_LIMITS.strategy;

/** Presentation-only, bounded storage. All lifetimes use the pausable battle clock. */
export class StrategyFeedback {
  private readonly pool:Particle[]=Array.from({length:STRATEGY_PARTICLE_LIMIT},()=>({active:false,kind:'ring',city:'',owner:null,at:0,life:0,slot:0,seed:0,refundMs:0}));
  private readonly ready=new Float64Array(6);
  private ids:readonly ActiveCardId[]=ALL_ACTIVE_IDS;
  private initialized=false;
  private smokeTick=-1;
  private readonly drumEnds=new Map<string,number>();
  private readonly drumTicks=new Map<string,number>();
  reset():void{for(const p of this.pool)p.active=false;this.ready.fill(0);this.initialized=false;this.ids=ALL_ACTIVE_IDS;this.smokeTick=-1;this.drumTicks.clear();this.drumEnds.clear();}
  observe(b:Battle):void{
    const player=b.factions.find(f=>f.id==='P')!;
    this.ids=equippedOrders(b,player);
    for(let i=0;i<this.ready.length;i++)this.ready[i]=player.orders?.readyAt[this.ids[i]!]??0;
    // A resumed match may start on the last tick before the simulation clears the deadline.
    if(!this.initialized)for(const city of b.camps)if(city.mobilizeUntil>b.gameMs)this.drumEnds.set(city.id,city.mobilizeUntil);
    this.initialized=true;
  }
  boosted(b:Battle,e:BattleEvent):boolean{
    if(e.type!=='production'||e.atMs<=0)return false;
    const camp=b.camps.find(c=>c.id===e.targetId);
    return !!camp&&camp.feintUntil<=e.atMs&&Math.max(camp.mobilizeUntil,this.drumEnds.get(camp.id)??0)>=e.atMs;
  }
  private muster(id:string,owner:string|null,at:number,drum:boolean):void{
    this.spawn('ring',id,owner,at,700,drum?1:0);
    for(const side of [-1,1]){
      this.spawn('chevron',id,owner,at,750,drum?1:0,side);
      this.spawn('spark',id,owner,at,620,drum?2:0,side);
    }
  }
  private spawn(kind:Kind,city:string,owner:string|null,at:number,life:number,slot=0,seed=0,refundMs=0):void{
    // Refunds have reserved capacity; ambient smoke cannot starve card receipts.
    const split=STRATEGY_PARTICLE_LIMIT-this.ready.length;
    const start=kind==='refund'?split:0,end=kind==='refund'?STRATEGY_PARTICLE_LIMIT:split;
    for(let i=start;i<end;i++){const p=this.pool[i]!;if(p.active&&p.at+p.life>at)continue;
      p.active=true;p.kind=kind;p.city=city;p.owner=owner;p.at=at;p.life=life;p.slot=slot;p.seed=seed;p.refundMs=refundMs;return;}
  }
  consume(b:Battle,e:BattleEvent,reduced:boolean):void{
    if(!Number.isFinite(e.atMs)||e.atMs<0)return;
    const city=b.camps.find(c=>c.id===e.targetId);
    if(e.faction==='P'&&(e.type==='card'||e.type==='dispatch'&&e.reason==='march')){
      const i=this.ids.indexOf(e.reason as ActiveCardId);if(i>=0)this.ready[i]=e.atMs+tacticCooldown(b,this.ids[i]!);
    }
    if(e.type==='capture'&&e.faction==='P'&&b.engagementVersion===1&&(e.cooldownRefundMs??0)>0&&city){
      const orders=b.factions.find(f=>f.id==='P')?.orders;
      for(let i=0;i<6;i++){
        const deadline=this.initialized?this.ready[i]!:(orders?.readyAt[this.ids[i]!]??0);
        const refund=e.orderRefunds?e.orderRefunds[this.ids[i]!]:deadline>e.atMs||!this.initialized&&deadline===e.atMs&&deadline>0?ENGAGEMENT_V1.captureCooldownMs:0;
        if(!refund)continue;
        this.spawn('refund',city.id,city.owner,e.atMs,reduced?850:1450,i,reduced?1:0,refund);
        if(this.initialized)this.ready[i]=Math.max(e.atMs,deadline-refund);
      }
    }
    if(!city)return;
    if(e.type==='capture'){this.drumTicks.delete(city.id);this.drumEnds.delete(city.id);}
    if(b.strategyVersion&&e.type==='card'&&e.reason==='feint'&&city.mobilizeUntil>e.atMs)
      this.drumEnds.set(city.id,city.mobilizeUntil);
    if(e.type==='card'&&e.reason==='mobilize'){
      this.drumTicks.set(city.id,e.atMs);this.drumEnds.set(city.id,city.mobilizeUntil);
      if(!reduced)this.muster(city.id,city.owner,e.atMs,true);
    }
    if(reduced)return;
    if(e.type==='card'&&e.reason==='supply'&&(e.amount??0)>0)this.muster(city.id,city.owner,e.atMs,false);
    if(this.boosted(b,e)&&(e.amount??0)>0){
      const last=this.drumTicks.get(city.id)??city.mobilizeUntil-MOBILIZE.durationMs;
      if(e.atMs>last){
        const at=last+Math.ceil((e.atMs-last)/1000)*1000;
        this.drumTicks.set(city.id,at);this.muster(city.id,city.owner,at,true);
      }
    }
    if((city.rampartUntil??0)>e.atMs&&e.reason!=='barrage'&&e.reason!=='feint'&&
      ((e.type==='arrival'&&e.reason==='enemy')||e.type==='garrison-loss'))this.spawn('hit',city.id,city.owner,e.atMs,300);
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
      if(!p.active)continue;const age=now-p.at;if(age<0)continue;if(age>=p.life){p.active=false;continue;}
      if(reduced&&p.kind!=='refund'){p.active=false;continue;}
      const city=b.camps.find(city=>city.id===p.city);if(!city||p.kind!=='refund'&&city.owner!==p.owner){p.active=false;continue;}
      const ember=p.kind==='smoke'||p.kind==='spark'&&p.slot===1;
      const recruiting=p.kind==='spark'&&p.slot===2||(p.kind==='ring'||p.kind==='chevron')&&p.slot===1;
      if(ember&&city.feintUntil<=now||recruiting&&city.feintUntil>now){p.active=false;continue;}
      const center=project?.(city.x,city.y);
      const x=center?.x??bx+city.x*k,y=center?.y??by+city.y*k,t=age/p.life;
      c.save();c.globalAlpha*=1-t;c.strokeStyle='#E8BF69';c.fillStyle='#FFE2A0';c.lineWidth=1.8;
      if(p.kind==='refund'){
        if(!reduced&&p.seed===0&&age<600){const u=age/600,ex=8+(p.slot+.5)*(width-16)/6,ey=slotY,cx=x+(ex-x)*.25+(p.slot-2.5)*12,cy=Math.min(y,ey)-65;
          c.globalAlpha=1;c.strokeStyle='#EBC66C';c.beginPath();
          for(let j=0;j<=8;j++){const v=Math.max(0,u-j*.012),xx=(1-v)*(1-v)*x+2*(1-v)*v*cx+v*v*ex,yy=(1-v)*(1-v)*y+2*(1-v)*v*cy+v*v*ey;if(j===0)c.moveTo(xx,yy);else c.lineTo(xx,yy);}c.stroke();
          const xx=(1-u)*(1-u)*x+2*(1-u)*u*cx+u*u*ex,yy=(1-u)*(1-u)*y+2*(1-u)*u*cy+u*u*ey;
          c.globalAlpha=.22;c.beginPath();c.arc(xx,yy,7,0,Math.PI*2);c.fill();c.globalAlpha=1;c.beginPath();c.arc(xx,yy,2.5,0,Math.PI*2);c.fill();
        }
      }else if(p.kind==='chevron'){
        const xx=x+p.seed*32*k,yy=y+9-t*42*k;
        c.beginPath();c.moveTo(xx-5,yy);c.lineTo(xx,yy-5);c.lineTo(xx+5,yy);
        c.strokeStyle='#9B581C';c.lineWidth=4;c.stroke();c.strokeStyle='#FFE694';c.lineWidth=2.4;c.stroke();
      }else if(p.kind==='smoke'){
        c.globalAlpha*=.48;c.fillStyle='#302722';c.beginPath();
        c.ellipse(x+(21-t*15+Math.sin(t*4+p.seed)*6)*k,y-(7+t*48)*k,(4+t*10)*k,(6+t*12)*k,-.24,0,Math.PI*2);c.fill();
      }else if(p.kind==='spark'){
        const dx=ember?19+p.seed*5+Math.sin(t*7+p.seed)*5:p.seed*(24+t*16);
        c.fillStyle=ember?'#FFA237':'#FFF59D';c.beginPath();c.arc(x+dx*k,y+((ember?-6:7)-t*46)*k,1.9-t,0,Math.PI*2);c.fill();
      }else if(p.kind==='hit'){
        c.strokeStyle='#FFE4A5';c.lineWidth=3;c.beginPath();c.ellipse(x,y-7,35+t*5,38+t*5,0,-Math.PI*.9,Math.PI*.7);c.stroke();
      }else{
        const r=22+23*t;c.beginPath();c.ellipse(x,y+14,r*k,r*.4*k,0,0,Math.PI*2);c.stroke();
      }
      c.restore();
    }c.restore();
    // Receipts share the battlefield effect layer, so city labels always win overlaps.
    for(let i=0;i<6;i++)this.drawSlot(c,this.ids[i]!,now,8+i*(width-16)/6,slotY,(width-16)/6,0,reduced,true);
  }
  drawSlot(c:CanvasRenderingContext2D,id:ActiveCardId,now:number,x:number,y:number,w:number,h:number,reduced:boolean,labelsOnly=false):void{
    let strength=0,refundMs=0;for(const p of this.pool){if(!p.active||p.kind!=='refund'||this.ids[p.slot]!==id)continue;const age=now-p.at-(reduced||p.seed===1?0:600);if(age>=0&&age<850&&1-age/850>strength){strength=1-age/850;refundMs=p.refundMs;}}
    if(!strength)return;c.save();c.globalAlpha*=strength*(reduced?.5:1);c.strokeStyle='#FFE1A0';c.lineWidth=reduced?1:2;if(!labelsOnly){c.strokeRect(x+3,y+2,w-6,h-4);c.restore();return;}
    const seconds=refundMs/1000,text=`-${seconds<.1?seconds:Number(seconds.toFixed(1))}s`;
    c.font='600 12px sans-serif';c.textAlign='center';c.textBaseline='middle';const yy=y-42-(reduced?0:(1-strength)*9);c.strokeStyle='#30271F';c.lineWidth=3;c.strokeText(text,x+w/2,yy);c.fillStyle='#FFE1A0';c.fillText(text,x+w/2,yy);c.restore();
  }
}
