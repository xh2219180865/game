import type { ActiveCardId, Battle, BattleEvent } from '../core/types.ts';
import { ALL_ACTIVE_IDS, equippedOrders, tacticCooldown } from '../core/tactics.ts';

type Kind='ring'|'spark'|'smoke'|'beam'|'shield'|'hit'|'refund';
type Particle={active:boolean;kind:Kind;city:string;owner:string|null;at:number;life:number;slot:number;seed:number};
export const STRATEGY_PARTICLE_LIMIT=128;

/** Presentation-only, bounded storage. All lifetimes use the pausable battle clock. */
export class StrategyFeedback {
  private readonly pool:Particle[]=Array.from({length:STRATEGY_PARTICLE_LIMIT},()=>({active:false,kind:'ring',city:'',owner:null,at:0,life:0,slot:0,seed:0}));
  private readonly ready=new Float64Array(6);
  private ids:readonly ActiveCardId[]=ALL_ACTIVE_IDS;
  private initialized=false;
  private smokeTick=-1;
  private readonly drumEnds=new Map<string,number>();
  private readonly drumTicks=new Map<string,number>();
  reset():void{for(const p of this.pool)p.active=false;this.ready.fill(0);this.initialized=false;this.ids=ALL_ACTIVE_IDS;this.smokeTick=-1;this.drumTicks.clear();this.drumEnds.clear();}
  observe(b:Battle):void{this.ids=equippedOrders(b,b.factions.find(f=>f.id==='P')!);const orders=b.factions.find(f=>f.id==='P')?.orders;for(let i=0;i<6;i++)this.ready[i]=orders?.readyAt[this.ids[i]!]??0;this.initialized=true;}
  private spawn(kind:Kind,city:string,owner:string|null,at:number,life:number,slot=0,seed=0):void{
    // Refunds have reserved capacity; ambient smoke cannot starve card receipts.
    const start=kind==='refund'?96:0,end=kind==='refund'?128:96;
    for(let i=start;i<end;i++){const p=this.pool[i]!;if(p.active&&p.at+p.life>at)continue;
      p.active=true;p.kind=kind;p.city=city;p.owner=owner;p.at=at;p.life=life;p.slot=slot;p.seed=seed;return;}
  }
  consume(b:Battle,e:BattleEvent,reduced:boolean):void{
    if(!Number.isFinite(e.atMs)||e.atMs<0)return;
    const city=b.camps.find(c=>c.id===e.targetId);
    if(e.faction==='P'&&(e.type==='card'||e.type==='dispatch'&&e.reason==='march')){
      const i=this.ids.indexOf(e.reason as ActiveCardId);if(i>=0)this.ready[i]=e.atMs+tacticCooldown(b,this.ids[i]!);
    }
    if(e.type==='capture'&&e.faction==='P'&&b.ruleRevision==='1.8'&&b.engagementVersion===1&&(e.cooldownRefundMs??0)>0&&city){
      const orders=b.factions.find(f=>f.id==='P')?.orders;
      for(let i=0;i<6;i++){
        const deadline=this.initialized?this.ready[i]!:(orders?.readyAt[this.ids[i]!]??0);
        if(deadline>e.atMs||!this.initialized&&deadline===e.atMs&&deadline>0){this.spawn('refund',city.id,city.owner,e.atMs,reduced?850:1450,i,reduced?1:0);this.ready[i]=Math.max(e.atMs,deadline-4000);}
      }
    }
    if(!city||reduced)return;
    if(e.type==='card'){
      if(e.reason==='supply'&&(e.amount??0)>0){this.spawn('beam',city.id,city.owner,e.atMs,350);this.spawn('ring',city.id,city.owner,e.atMs,500);}
      if(e.reason==='rampart')this.spawn('shield',city.id,city.owner,e.atMs,450);
      if(e.reason==='mobilize'){this.drumTicks.set(city.id,e.atMs);this.drumEnds.set(city.id,city.mobilizeUntil);}
    }
    if(e.type==='production'&&Math.max(city.mobilizeUntil,this.drumEnds.get(city.id)??0)>=e.atMs&&e.atMs>0&&city.feintUntil<=e.atMs&&(e.amount??0)>0){
      const last=this.drumTicks.get(city.id)??city.mobilizeUntil-6000;
      if(e.atMs>last){const at=last+Math.ceil((e.atMs-last)/1000)*1000;this.drumTicks.set(city.id,at);this.spawn('ring',city.id,city.owner,at,700,1);for(let i=0;i<3;i++)this.spawn('spark',city.id,city.owner,at,750,0,i);}
    }
    if((city.rampartUntil??0)>e.atMs&&((e.type==='arrival'&&e.reason==='enemy')||e.type==='garrison-loss'))this.spawn('hit',city.id,city.owner,e.atMs,300);
  }
  draw(c:CanvasRenderingContext2D,b:Battle,bx:number,by:number,k:number,width:number,slotY:number,reduced:boolean,clipTop:number):void{
    const now=b.gameMs,tick=Math.floor(now/240);
    if(tick!==this.smokeTick){this.smokeTick=tick;if(!reduced)for(const city of b.camps)if(city.feintUntil>now){this.spawn('smoke',city.id,city.owner,now,1000,0,tick%5);if(tick%2===0)this.spawn('spark',city.id,city.owner,now,700,1,tick%3);}}
    c.save();c.beginPath();c.rect(0,clipTop,width,Math.max(0,slotY-clipTop));c.clip();
    for(const p of this.pool){
      if(!p.active)continue;const age=now-p.at;if(age<0)continue;if(age>=p.life){p.active=false;continue;}
      if(reduced&&p.kind!=='refund'){p.active=false;continue;}
      const city=b.camps.find(city=>city.id===p.city);if(!city||p.kind!=='refund'&&city.owner!==p.owner){p.active=false;continue;}
      if((p.kind==='ring'&&p.slot===1||p.kind==='spark'&&p.slot===0)&&city.feintUntil>now){p.active=false;continue;}
      if(p.kind==='smoke'&&city.feintUntil<=now){p.active=false;continue;}
      const x=bx+city.x*k,y=by+city.y*k,t=age/p.life;
      c.save();c.globalAlpha*=1-t;c.strokeStyle='#E8BF69';c.fillStyle='#FFE2A0';c.lineWidth=1.8;
      if(p.kind==='refund'){
        if(!reduced&&p.seed===0&&age<600){const u=age/600,ex=8+(p.slot+.5)*(width-16)/6,ey=slotY,cx=x+(ex-x)*.25+(p.slot-2.5)*12,cy=Math.min(y,ey)-65;
          c.globalAlpha=1;c.strokeStyle='#EBC66C';c.beginPath();
          for(let j=0;j<=8;j++){const v=Math.max(0,u-j*.012),xx=(1-v)*(1-v)*x+2*(1-v)*v*cx+v*v*ex,yy=(1-v)*(1-v)*y+2*(1-v)*v*cy+v*v*ey;if(j===0)c.moveTo(xx,yy);else c.lineTo(xx,yy);}c.stroke();
          const xx=(1-u)*(1-u)*x+2*(1-u)*u*cx+u*u*ex,yy=(1-u)*(1-u)*y+2*(1-u)*u*cy+u*u*ey;
          c.globalAlpha=.22;c.beginPath();c.arc(xx,yy,7,0,Math.PI*2);c.fill();c.globalAlpha=1;c.beginPath();c.arc(xx,yy,2.5,0,Math.PI*2);c.fill();
        }
      }else if(p.kind==='beam'){c.globalAlpha*=.3;c.fillRect(x-9,y-84,18,98);c.globalAlpha*=.6;c.fillRect(x-19,y-84,38,98);
      }else if(p.kind==='smoke'){c.globalAlpha*=.28;c.fillStyle='#302B28';c.beginPath();c.ellipse(x+(p.seed-2)*5+Math.sin(t*3+p.seed)*5,y-50-t*42,6+t*10,9+t*13,0,0,Math.PI*2);c.fill();
      }else if(p.kind==='spark'){c.fillStyle=p.slot?'#F49A42':'#FFE2A0';c.beginPath();c.arc(x+(p.seed-1)*13,y+(p.slot?-25:10)-t*28,1.4,0,Math.PI*2);c.fill();
      }else if(p.kind==='hit'){c.strokeStyle='#C9D9B0';c.lineWidth=3;c.beginPath();c.ellipse(x,y-7,35+t*5,38+t*5,0,-Math.PI*.9,Math.PI*.7);c.stroke();
      }else {const r=p.kind==='shield'?48-18*t:22+23*t;c.strokeStyle=p.kind==='shield'?'#B9B78A':'#E8BF69';c.beginPath();c.ellipse(x,y+14,r,r*.4,0,0,Math.PI*2);c.stroke();
        if(p.kind==='shield')for(let i=0;i<6;i++){const a=i*Math.PI/3,xx=x+Math.cos(a)*r,yy=y+14+Math.sin(a)*r*.4;c.beginPath();c.moveTo(xx-3,yy-5);c.lineTo(xx+3,yy-5);c.lineTo(xx+3,yy);c.lineTo(xx,yy+4);c.lineTo(xx-3,yy);c.closePath();c.stroke();}}
      c.restore();
    }c.restore();
    // Receipts share the battlefield effect layer, so city labels always win overlaps.
    for(let i=0;i<6;i++)this.drawSlot(c,this.ids[i]!,now,8+i*(width-16)/6,slotY,(width-16)/6,0,reduced,true);
  }
  drawSlot(c:CanvasRenderingContext2D,id:ActiveCardId,now:number,x:number,y:number,w:number,h:number,reduced:boolean,labelsOnly=false):void{
    let strength=0;for(const p of this.pool){if(!p.active||p.kind!=='refund'||this.ids[p.slot]!==id)continue;const age=now-p.at-(reduced||p.seed===1?0:600);if(age>=0&&age<850)strength=Math.max(strength,1-age/850);}
    if(!strength)return;c.save();c.globalAlpha*=strength*(reduced?.5:1);c.strokeStyle='#FFE1A0';c.lineWidth=reduced?1:2;if(!labelsOnly){c.strokeRect(x+3,y+2,w-6,h-4);c.restore();return;}
    c.font='600 12px sans-serif';c.textAlign='center';c.textBaseline='middle';const yy=y-42-(reduced?0:(1-strength)*9);c.fillStyle='#30271F';c.fillRect(x+w/2-14,yy-8,28,16);c.fillStyle='#FFE1A0';c.fillText('-4s',x+w/2,yy);c.restore();
  }
}
