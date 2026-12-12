import type { BattleEvent, Camp, Point } from '../core/types.ts';
import { FEINT } from '../core/config.ts';

export const tacticImpactDuration=(reason:string|undefined):number=>reason==='supply'?1250:reason==='mobilize'||reason==='barrage'?1100:1050;

/** Simple light and rings, never drawn props or a second gameplay resolution. */
export function drawTacticImpact(c:CanvasRenderingContext2D,p:Point,camp:Camp,event:BattleEvent,age:number,reduced:boolean):void{
  const duration=tacticImpactDuration(event.reason);
  if(event.type!=='card'||!event.faction||!['supply','mobilize','feint','rampart'].includes(event.reason??'')||!Number.isFinite(age)||age<0||age>=duration)return;
  if(event.reason==='supply'&&(event.amount??0)<=0)return;
  const t=reduced?.4:age/duration;c.save();c.globalAlpha*=.6*(1-t);c.strokeStyle=event.reason==='feint'?'#ca7643':'#d8c38b';c.lineWidth=2;
  c.beginPath();c.ellipse(p.x,p.y+8,20+t*25,10+t*14,0,0,Math.PI*2);c.stroke();c.restore();
}

/** Persistent status is derived only from authoritative expiry fields. */
export function drawTacticWindow(c:CanvasRenderingContext2D,p:Point,camp:Camp,clock:number,reduced:boolean,scale=1,fireDuration:number=FEINT.durationMs):void{
  const burning=camp.feintUntil>clock,shield=(camp.rampartUntil??0)>clock;
  if(!burning&&!shield&&camp.mobilizeUntil<=clock)return;
  c.save();c.translate(p.x,p.y);c.scale(scale,scale);c.setLineDash([]);
  const pulse=reduced?.5:(Math.sin(clock/220)+1)/2;
  if(shield){
    c.save();c.translate(0,-7);
    c.fillStyle='#CFA15D15';c.strokeStyle='#d4c798';c.lineWidth=1.4;
    c.beginPath();c.ellipse(0,0,35,38,0,0,Math.PI*2);c.fill();c.stroke();
    c.rotate(reduced?0:clock/1350);c.globalAlpha*=.75+.25*pulse;
    for(let i=0;i<4;i++){
      c.rotate(Math.PI/2);
      c.beginPath();c.arc(0,0,38,-.58,.58);c.lineWidth=1.5;c.strokeStyle='#DDC697';c.stroke();
    }
    c.restore();
  }
  if(burning){
    // Keep the roof and troop count legible under suppression.
    c.translate(27,-23);c.fillStyle='#654638';c.beginPath();c.arc(0,0,9,0,Math.PI*2);c.fill();
    c.strokeStyle='#CEAB72';c.lineWidth=1.4;c.beginPath();
    c.arc(0,0,9,-Math.PI/2,Math.PI*(2*Math.min(1,(camp.feintUntil-clock)/fireDuration)-.5));c.stroke();
    c.fillStyle='#ead5ae';c.font='600 11px serif';c.textAlign='center';c.textBaseline='middle';c.fillText('封',0,0);
  }else if(!shield){
    c.strokeStyle='#d5b77c88';c.lineWidth=1.5;c.beginPath();c.ellipse(0,12,32,13,0,0,Math.PI*2);c.stroke();
  }
  c.restore();
}
