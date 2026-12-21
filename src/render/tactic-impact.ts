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
    c.strokeStyle='#D7B67E';c.lineWidth=2.1-1.1*t;
    c.beginPath();c.ellipse(0,3,34+9*t,17+6*t,0,0,Math.PI*2);c.stroke();c.restore();
    return;
  }
  const t=reduced?.4:age/duration,r=(supply?46-24*t:26+18*t)*scale;
  c.save();c.globalAlpha*=.78*(1-t*.9);
  c.strokeStyle=supply?'#B7B67B':event.reason==='feint'?'#A95030':'#CDA16A';c.lineWidth=1.9-t;
  c.beginPath();c.ellipse(p.x,p.y+8*scale,r,r*.45,0,0,Math.PI*2);c.stroke();
  c.strokeStyle='#D3BA8A';c.lineWidth=.9;
  c.beginPath();c.ellipse(p.x,p.y+8*scale,r*.72,r*.32,0,0,Math.PI*2);c.stroke();c.restore();
}

// The roof is a city status sprite. Only a committed cast can trigger the initial flare.
export function drawRoofFire(c:CanvasRenderingContext2D,p:Point,roof:number,top:number,scale:number,clock:number,age:number|undefined,reduced:boolean):void{
  const flare=!reduced&&age!==undefined&&age>=0&&age<300?Math.sin(Math.PI*age/300):0;
  const sway=reduced?0:Math.sin(clock/167+p.x)*.07+Math.sin(clock/103+p.y)*.045;
  const base=Math.min(p.y-3,Math.max(top+14*scale,roof+12*scale));
  const height=Math.min(base-top,(20+11*flare)*scale);
  if(height<=0)return;
  c.save();c.translate(p.x,base);
  c.globalAlpha*=reduced?.58:.71+.09*flare;
  const width=(17+7*flare)*scale;
  for(const side of [-1,1]){
    const x=side*24*scale,h=height*(.8+sway*side);
    drawArt(c,'fx-flame',x-width/2,-h,width,h,'stretch');
  }
  c.restore();
}

export function drawFireReflection(c:CanvasRenderingContext2D,p:Point,scale:number,clock:number):void{
  c.save();c.translate(p.x,p.y+9*scale);c.scale(scale,-scale);
  c.globalAlpha*=.27;
  for(const side of [-1,1]){
    drawArt(c,'fx-flame',side*28-12,-21,24,20+2*Math.sin(clock/160+side),'stretch');
  }
  c.restore();
}

const fireGlows=new WeakMap<CanvasRenderingContext2D,CanvasGradient>();
export function drawFireGround(c:CanvasRenderingContext2D,p:Point,scale:number,clock:number,reduced:boolean):void{
  c.save();c.translate(p.x,p.y+5*scale);c.scale(scale,scale*.44);
  c.globalAlpha*=reduced?.35:.56+.06*Math.sin(clock/290+p.x);
  let glow=fireGlows.get(c);
  if(!glow){
    glow=c.createRadialGradient(0,0,10,0,0,39);
    glow.addColorStop(0,'#24130CCD');glow.addColorStop(.53,'#39170CDB');glow.addColorStop(.71,'#9C3519CC');glow.addColorStop(.8,'#B65230');glow.addColorStop(1,'#8E392100');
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
  ring(wall,RAMPART.durationMs,'#D3B273','card-rampart');
  ring(recall,RECALL.guardMs,'#93B6A9','card-recall');
  ring(muster,MOBILIZE.durationMs,'#AABA7D','card-mobilize');
  ring(fire,fireDuration,'#BF5D39','fx-flame');
  c.restore();
}
