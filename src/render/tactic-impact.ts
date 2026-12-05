import type { BattleEvent, Camp, Point } from '../core/types.ts';
import { CAMP_CONFIG } from '../core/config.ts';
import { factionColor, marchingSoldier } from './art.ts';

export const tacticImpactDuration=(reason:string|undefined):number=>reason==='supply'?1250:reason==='mobilize'||reason==='barrage'?1100:1050;

/** Committed orders have distinct local silhouettes; no cosmetic hit changes the simulation. */
export function drawTacticImpact(c:CanvasRenderingContext2D,p:Point,camp:Camp,event:BattleEvent,age:number,reduced:boolean):void{
  const duration=tacticImpactDuration(event.reason);
  if(event.type!=='card'||!['supply','mobilize','feint','rampart'].includes(event.reason??'')||!event.faction||![p.x,p.y,age].every(Number.isFinite)||age<0||age>=duration)return;
  if(event.reason==='supply'&&(!Number.isSafeInteger(event.amount)||(event.amount??0)<=0))return;
  const t=reduced?.45:age/duration;c.save();c.translate(p.x,p.y);
  const opacity=c.globalAlpha;c.lineCap='round';
  if(event.reason==='supply'){
    // Two files gather, pass the foreground, and join the gate. The displayed count remains exact.
    if(!reduced)for(let i=0;i<Math.min(8,event.amount!);i++){
      const progress=Math.max(0,Math.min(1,(t-i*.037)/.72)),side=i%2?1:-1,row=Math.floor(i/2);
      const ease=progress*progress*(3-2*progress),x=side*(45-40*ease),y=30+row*5-(21+row*5)*ease;
      c.save();c.globalAlpha*=Math.min(1,progress*9,(1-progress)*8);
      c.fillStyle='#3B2B2355';c.beginPath();c.ellipse(x,y+5,6,2,0,0,Math.PI*2);c.fill();
      marchingSoldier(c,x,y,CAMP_CONFIG[camp.type].troop,event.faction,1.08,Math.sin(age/65+i),0,-side,Math.floor(age/65+i)%6);c.restore();
    }
    // Raised shield at the gate reads as reinforcement, rather than another expanding spell circle.
    c.globalAlpha=opacity*Math.min(1,(1-t)*4);const lift=reduced?0:Math.sin(Math.PI*t)*4;
    c.fillStyle=factionColor(event.faction);c.strokeStyle='#F4D79A';c.lineWidth=1.5;
    c.beginPath();c.moveTo(-7,18-lift);c.lineTo(7,18-lift);c.lineTo(6,29-lift);c.lineTo(0,34-lift);c.lineTo(-6,29-lift);c.closePath();c.fill();c.stroke();
    c.beginPath();c.moveTo(0,21-lift);c.lineTo(0,29-lift);c.moveTo(-4,25-lift);c.lineTo(4,25-lift);c.stroke();
  }else if(event.reason==='feint'){
    if(!reduced)for(let i=0;i<3;i++){
      const local=age-i*85,flight=Math.max(0,Math.min(1,local/340));if(local<0)continue;
      const landingX=18+i*6,landingY=8+i%2*3;
      c.save();
      if(flight<1){
        const x=landingX-(1-flight)*(48+i*8),y=landingY-72*(1-flight)-Math.sin(flight*Math.PI)*20;
        c.strokeStyle='#A64B2755';c.lineWidth=5;c.beginPath();c.moveTo(x-10,y-15);c.lineTo(x,y);c.stroke();
        c.strokeStyle='#F5C075';c.lineWidth=1.5;c.stroke();c.fillStyle='#683725';c.strokeStyle='#E7AE61';c.lineWidth=1;
        c.beginPath();c.ellipse(x,y,3.6,4.5,-.5,0,Math.PI*2);c.fill();c.stroke();
      }else{
        const burst=Math.max(0,Math.min(1,(local-340)/400));c.globalAlpha*=1-burst;
        const glow=c.createRadialGradient(landingX,landingY,0,landingX,landingY,17);glow.addColorStop(0,'#FFC77B99');glow.addColorStop(1,'#D8581600');c.fillStyle=glow;c.fillRect(landingX-17,landingY-17,34,34);
        c.strokeStyle='#E7AD5C';c.lineWidth=1.5;
        for(const direction of [-1,1]){c.beginPath();c.moveTo(landingX+direction*(4+burst*10),landingY-3-burst*12);c.lineTo(landingX+direction*(2+burst*8),landingY-burst*10);c.stroke();}
      }c.restore();
    }
  }else if(event.reason==='rampart'){
    const lift=reduced?0:(1-Math.min(1,t*3))*18;c.globalAlpha*=Math.min(1,(1-t)*5);c.fillStyle='#946E44';c.strokeStyle='#4D3826';c.lineWidth=1.2;
    for(let i=0;i<7;i++){const x=-27+i*9,y=22+lift;c.beginPath();c.moveTo(x-2,y);c.lineTo(x-2,y-14);c.lineTo(x,y-18);c.lineTo(x+3,y-14);c.lineTo(x+3,y);c.closePath();c.fill();c.stroke();}
    c.strokeStyle='#D5B680';c.lineWidth=2;c.beginPath();c.moveTo(-30,16+lift);c.lineTo(31,16+lift);c.stroke();
  }else{
    // A rising command pennant and drum waves mark the start of sustained recruitment.
    const rise=reduced?1:Math.min(1,t/.24),fade=reduced?1:Math.min(1,(1-t)*4),x=-32,y=22-rise*33;
    c.globalAlpha*=fade;c.strokeStyle='#5E4530';c.lineWidth=2;c.beginPath();c.moveTo(x,23);c.lineTo(x,y-3);c.stroke();
    c.fillStyle=factionColor(event.faction);c.strokeStyle='#D8B879';c.lineWidth=1;
    c.beginPath();c.moveTo(x,y);c.lineTo(x+14,y+3);c.lineTo(x+10,y+9);c.lineTo(x,y+8);c.closePath();c.fill();c.stroke();
    for(let i=0;i<2;i++){const phase=reduced?.35:(t*1.5+i*.5)%1;c.globalAlpha=opacity*fade*(1-phase)*.65;c.strokeStyle='#D8B879';c.lineWidth=1.6;c.beginPath();c.ellipse(-23,11,9+phase*24,4+phase*10,0,0,Math.PI*2);c.stroke();}
  }
  c.restore();
}

/** Remaining windows are tied to actual deadlines. Suppression takes precedence over recruitment. */
export function drawTacticWindow(c:CanvasRenderingContext2D,p:Point,camp:Camp,clock:number,reduced:boolean):void{
  const burning=camp.feintUntil>clock,until=burning?camp.feintUntil:(camp.rampartUntil??0)>clock?camp.rampartUntil!:camp.mobilizeUntil;
  if(until<=clock)return;
  const left=Math.min(1,(until-clock)/6000);c.save();c.translate(p.x,p.y+12);c.scale(1,.48);
  c.strokeStyle='#211B1466';c.lineWidth=5;c.beginPath();c.arc(0,0,35,0,Math.PI*2);c.stroke();
  c.strokeStyle=burning?'#B98C55':'#BDA577';c.lineWidth=1.5;c.beginPath();c.arc(0,0,35,-Math.PI/2,-Math.PI/2+Math.PI*2*left);c.stroke();
  if(!reduced){c.globalAlpha*=.12+.06*Math.sin(clock/240);c.lineWidth=3;c.stroke();}
  c.restore();
}
