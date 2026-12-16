import type { BattleEvent, Camp, Point } from '../core/types.ts';
import { drawArt } from './assets.ts';
import { FEINT, SUPPLY_CAP } from '../core/config.ts';

export const tacticImpactDuration=(reason:string|undefined):number=>reason==='rampart'?420:reason==='supply'?700:reason==='mobilize'||reason==='barrage'?1100:1050;
export const validSupply=(amount:number|undefined)=>Number.isSafeInteger(amount)&&amount!>0&&amount!<=SUPPLY_CAP;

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
  const t=reduced?.4:age/duration,r=(supply?42-24*t:28)*scale;
  c.save();c.globalAlpha*=.7*(1-t);c.strokeStyle=supply?'#b9ef93':event.reason==='feint'?'#ca7643':'#d8c38b';c.lineWidth=2;
  c.beginPath();c.ellipse(p.x,p.y+8*scale,r,r*.44,0,0,Math.PI*2);c.stroke();c.restore();
}

// The roof is a city status sprite. Only a committed cast can trigger the initial flare.
export function drawRoofFire(c:CanvasRenderingContext2D,p:Point,roof:number,top:number,scale:number,clock:number,age:number|undefined,reduced:boolean):void{
  const flare=!reduced&&age!==undefined&&age>=0&&age<300?Math.sin(Math.PI*age/300):0;
  const sway=reduced?0:Math.sin(clock/132+p.x)*.1+Math.sin(clock/79+p.y)*.06;
  const base=Math.min(p.y-3,Math.max(top+14*scale,roof+12*scale));
  const height=Math.min(base-top,(23+14*flare)*scale);
  if(height<=0)return;
  c.save();c.translate(p.x,base);
  c.globalAlpha*=reduced?.72:.9+.1*flare;
  const width=(19+9*flare)*scale;
  drawArt(c,'fx-flame',-width*.72,-height*(1-Math.abs(sway)),width,height*(1-Math.abs(sway)),'stretch');
  c.scale(-1,1);
  drawArt(c,'fx-flame',-width*.82,-height*(.72+sway),width*.84,height*(.72+sway),'stretch');
  c.restore();
}

export function drawFireReflection(c:CanvasRenderingContext2D,p:Point,scale:number,clock:number):void{
  c.save();c.translate(p.x,p.y+9*scale);c.scale(scale,-scale);
  c.globalAlpha*=.62;
  for(const side of [-1,1]){
    drawArt(c,'fx-flame',side*28-12,-21,24,20+2*Math.sin(clock/160+side),'stretch');
  }
  c.restore();
}

const fireGlows=new WeakMap<CanvasRenderingContext2D,CanvasGradient>();
export function drawFireGround(c:CanvasRenderingContext2D,p:Point,scale:number,clock:number,reduced:boolean):void{
  c.save();c.translate(p.x,p.y+5*scale);c.scale(scale,scale*.44);
  c.globalAlpha*=reduced?.42:.8+.12*Math.sin(clock/240+p.x);
  let glow=fireGlows.get(c);
  if(!glow){
    glow=c.createRadialGradient(0,0,10,0,0,39);
    glow.addColorStop(0,'#c13b1388');glow.addColorStop(.46,'#fc4b17aa');glow.addColorStop(1,'#e3420e00');
    fireGlows.set(c,glow);
  }
  c.fillStyle=glow;c.fillRect(-39,-39,78,78);c.restore();
}

/** Persistent status is derived only from authoritative expiry fields. */
export function drawTacticWindow(c:CanvasRenderingContext2D,p:Point,camp:Camp,clock:number,reduced:boolean,scale=1,fireDuration:number=FEINT.durationMs,top=-Infinity,width=Infinity):void{
  const burning=camp.feintUntil>clock,shield=(camp.rampartUntil??0)>clock;
  if(!burning&&!shield&&camp.mobilizeUntil<=clock)return;
  c.save();c.translate(p.x,p.y);c.scale(scale,scale);c.setLineDash([]);
  const pulse=reduced?.5:(Math.sin(clock/220)+1)/2;
  if(shield){
    c.save();c.translate(0,-7);
    const fade=reduced?1:Math.min(1,(camp.rampartUntil!-clock)/450);
    c.globalAlpha*=fade*(burning?.46:1);
    if(burning)c.setLineDash([5,4]);
    c.fillStyle='#CFA15D15';c.strokeStyle='#d4c798';c.lineWidth=1.4;
    c.beginPath();c.ellipse(0,0,35,38,0,0,Math.PI*2);c.fill();c.stroke();
    c.rotate(reduced?0:clock/1350);c.globalAlpha*=.75+.25*pulse;
    for(let i=0;!burning&&i<4;i++){
      c.rotate(Math.PI/2);
      c.beginPath();c.arc(0,0,38,-.58*fade,.58*fade);c.lineWidth=1.5;c.strokeStyle='#f5db97';c.stroke();
    }
    c.restore();
  }
  if(burning){
    // Keep the roof and troop count legible under suppression.
    const side=p.x+37*scale>width?-1:1;
    c.translate(side*27,Math.max(-23,(top-p.y)/scale+10));c.fillStyle='#654638';c.beginPath();c.arc(0,0,9,0,Math.PI*2);c.fill();
    c.strokeStyle='#CEAB72';c.lineWidth=1.4;c.beginPath();
    c.arc(0,0,9,-Math.PI/2,Math.PI*(2*Math.min(1,(camp.feintUntil-clock)/fireDuration)-.5));c.stroke();
    c.fillStyle='#ead5ae';c.font='600 11px serif';c.textAlign='center';c.textBaseline='middle';c.fillText('封',0,0);
  }else if(!shield){
    c.strokeStyle='#d5b77c88';c.lineWidth=1.5;c.beginPath();c.ellipse(0,12,32,13,0,0,Math.PI*2);c.stroke();
  }
  c.restore();
}
