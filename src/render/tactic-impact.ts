import type { BattleEvent, Camp, Point } from '../core/types.ts';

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
export function drawTacticWindow(c:CanvasRenderingContext2D,p:Point,camp:Camp,clock:number,reduced:boolean):void{
  const burning=camp.feintUntil>clock,shield=!burning&&(camp.rampartUntil??0)>clock;
  if(!burning&&!shield&&camp.mobilizeUntil<=clock)return;
  c.save();
  if(shield){
    const pulse=reduced?.5:(Math.sin(clock/600)+1)/2;
    c.fillStyle='#a1bda525';c.strokeStyle='#d4c798';c.lineWidth=1.2;c.globalAlpha*=.65+pulse*.15;
    c.beginPath();c.ellipse(p.x,p.y-7,35,38,0,0,Math.PI*2);c.fill();c.stroke();
    c.strokeStyle='#b7c8b066';c.beginPath();c.ellipse(p.x,p.y+15,35,12,0,0,Math.PI*2);c.stroke();
  }else if(burning){
    c.fillStyle='#682c23';c.fillRect(p.x+21,p.y+15,16,16);c.strokeStyle='#9a6c48';c.lineWidth=1;c.strokeRect(p.x+21.5,p.y+15.5,15,15);
    c.fillStyle='#ead5ae';c.font='600 12px serif';c.textAlign='center';c.textBaseline='middle';c.fillText('封',p.x+29,p.y+23);
  }else{
    c.strokeStyle='#d5b77c88';c.lineWidth=1.5;c.beginPath();c.ellipse(p.x,p.y+12,32,13,0,0,Math.PI*2);c.stroke();
  }
  c.restore();
}
