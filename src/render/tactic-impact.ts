import type { BattleEvent, Camp, Point } from '../core/types.ts';
import { drawArt } from './assets.ts';
import { FEINT, MOBILIZE, RAMPART, RECALL, SUPPLY_CAP } from '../core/config.ts';
import { COMBO_RULES } from '../core/strategy-combos.ts';

export const tacticImpactDuration=(reason:string|undefined):number=>reason==='rampart'?420:reason==='supply'?700:reason==='mobilize'||reason==='barrage'?1100:1050;
export const validSupply=(amount:number|undefined)=>Number.isSafeInteger(amount)&&amount!>0&&amount!<=SUPPLY_CAP+COMBO_RULES.muster.extraTroops+1;

/** Simple light and rings, never drawn props or a second gameplay resolution. */
export function drawTacticImpact(c:CanvasRenderingContext2D,p:Point,camp:Camp,event:BattleEvent,age:number,reduced:boolean,scale=1):void{
  const duration=tacticImpactDuration(event.reason);
  if(event.type!=='card'||!event.faction||!['supply','mobilize','feint','rampart'].includes(event.reason??'')||!Number.isFinite(age)||age<0||age>=duration)return;
  const supply=event.reason==='supply';
  if(supply&&(!validSupply(event.amount)||camp.owner!==event.faction))return;
  if(event.reason==='mobilize'&&(camp.owner!==event.faction||camp.feintUntil>event.atMs+age))return;
  if(event.reason==='rampart'){
    const now=event.atMs+age;
    if(reduced||camp.owner!==event.faction||(camp.rampartUntil??0)<=now||camp.feintUntil>now)return;
    const t=age/duration;
    c.save();c.translate(p.x,p.y);c.scale(scale,scale);c.globalAlpha*=1-t*t;
    c.strokeStyle='#fff0b5';c.shadowColor='#ffbf58';c.shadowBlur=7;c.lineWidth=3-2*t;
    c.beginPath();c.ellipse(0,-7,35+9*t,38+9*t,0,0,Math.PI*2);c.stroke();c.restore();
    return;
  }
  const t=reduced?.4:age/duration,r=(supply?46-24*t:26+18*t)*scale;
  c.save();c.globalAlpha*=.92*(1-t*.82);
  c.shadowColor=supply?'#7CE875':event.reason==='feint'?'#FF6426':'#FFD166';c.shadowBlur=6;
  c.strokeStyle=supply?'#b9ef93':event.reason==='feint'?'#f08042':'#f2d38a';c.lineWidth=3.2-1.4*t;
  c.beginPath();c.ellipse(p.x,p.y+8*scale,r,r*.45,0,0,Math.PI*2);c.stroke();
  c.shadowBlur=0;c.strokeStyle='#fff0c2';c.lineWidth=1.3;
  c.beginPath();c.ellipse(p.x,p.y+8*scale,r*.72,r*.32,0,0,Math.PI*2);c.stroke();c.restore();
}

// The roof is a city status sprite. Only a committed cast can trigger the initial flare.
export function drawRoofFire(c:CanvasRenderingContext2D,p:Point,roof:number,top:number,scale:number,clock:number,age:number|undefined,reduced:boolean):void{
  const flare=!reduced&&age!==undefined&&age>=0&&age<300?Math.sin(Math.PI*age/300):0;
  const sway=reduced?0:Math.sin(clock/132+p.x)*.1+Math.sin(clock/79+p.y)*.06;
  const base=Math.min(p.y-3,Math.max(top+14*scale,roof+12*scale));
  const height=Math.min(base-top,(20+11*flare)*scale);
  if(height<=0)return;
  c.save();c.translate(p.x,base);
  c.globalAlpha*=reduced?.68:.84+.12*flare;
  const width=(17+7*flare)*scale;
  for(const side of [-1,1]){
    const x=side*24*scale,h=height*(.8+sway*side);
    drawArt(c,'fx-flame',x-width/2,-h,width,h,'stretch');
  }
  c.restore();
}

export function drawFireReflection(c:CanvasRenderingContext2D,p:Point,scale:number,clock:number):void{
  c.save();c.translate(p.x,p.y+9*scale);c.scale(scale,-scale);
  c.globalAlpha*=.52;
  for(const side of [-1,1]){
    drawArt(c,'fx-flame',side*28-12,-21,24,20+2*Math.sin(clock/160+side),'stretch');
  }
  c.restore();
}

const fireGlows=new WeakMap<CanvasRenderingContext2D,CanvasGradient>();
export function drawFireGround(c:CanvasRenderingContext2D,p:Point,scale:number,clock:number,reduced:boolean):void{
  c.save();c.translate(p.x,p.y+5*scale);c.scale(scale,scale*.44);
  c.globalAlpha*=reduced?.38:.68+.1*Math.sin(clock/240+p.x);
  let glow=fireGlows.get(c);
  if(!glow){
    glow=c.createRadialGradient(0,0,10,0,0,39);
    glow.addColorStop(0,'#24130CCD');glow.addColorStop(.53,'#39170CDB');glow.addColorStop(.71,'#FF671ACC');glow.addColorStop(.8,'#FFBB58');glow.addColorStop(1,'#e3420e00');
    fireGlows.set(c,glow);
  }
  c.fillStyle=glow;c.fillRect(-39,-39,78,78);c.restore();
}

/** Persistent status is derived only from authoritative expiry fields. */
export function drawTacticWindow(c:CanvasRenderingContext2D,p:Point,camp:Camp,clock:number,reduced:boolean,scale=1,fireDuration:number=FEINT.durationMs,top=-Infinity,width=Infinity):void{
  const fire=camp.feintUntil-clock,wall=(camp.rampartUntil??0)-clock;
  const muster=camp.mobilizeUntil-clock-Math.max(0,fire),recall=(camp.recallUntil??0)-clock;
  if(Math.max(fire,wall,muster,recall)<=0)return;
  c.save();c.setLineDash([]);c.lineWidth=3;c.lineCap='round';
  let index=0;
  const ring=(remaining:number,total:number,color:string,art:'card-rampart'|'card-mobilize'|'fx-flame'|'card-recall')=>{
    if(remaining<=0)return;
    const angle=Math.PI*2*Math.min(1,remaining/total),pad=index*4;
    c.strokeStyle=color;c.beginPath();
    c.ellipse(p.x,p.y+7,30*scale+pad,16*scale+pad,0,-Math.PI/2,-Math.PI/2+angle);c.stroke();
    const x=Math.max(1,Math.min(width-17,p.x+(index%2?22:-22)*scale-8));
    drawArt(c,art,x,Math.max(top,p.y-35*scale+Math.floor(index/2)*17),16,16);
    index++;
  };
  ring(wall,RAMPART.durationMs,'#69C9FC','card-rampart');
  ring(recall,RECALL.guardMs,'#8ADCD9','card-recall');
  ring(muster,MOBILIZE.durationMs,'#D8DE68','card-mobilize');
  ring(fire,fireDuration,'#FF6929','fx-flame');
  c.restore();
}
