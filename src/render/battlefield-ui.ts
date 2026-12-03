import { factionColor } from './faction-palette.ts';
import type { FactionId } from '../core/types.ts';
import { displayFont } from './typography.ts';
import { drawMobileIcon } from './mobile-icons.ts';

/** Keep the board and its input anchors fixed; tall screens lend unused lower ground to the orders. */
export function fieldOrderLift(height:number,top:number,bottom:number):number{
  return Math.max(0,Math.min(38,(height-top-bottom-540)*.2));
}

/** Ink, timber and cloth replace boxed dashboard controls. All text is live battle data. */
export function drawFieldHeader(c:CanvasRenderingContext2D,w:number,top:number,clock:string,standing:string,mapName:string,pressed:boolean,stats:readonly {faction:FactionId;camps:number}[]=[]):void{
  c.save();c.setLineDash([]);c.lineJoin='round';
  const shade=c.createLinearGradient(0,0,0,top+92);
  shade.addColorStop(0,'#181D1CD9');shade.addColorStop(.55,'#202721A0');shade.addColorStop(1,'#20272100');
  c.fillStyle=shade;c.fillRect(0,0,w,top+92);
  const y=top+8+(pressed?1:0);
  c.fillStyle='#251F18';c.beginPath();c.moveTo(18,y);c.lineTo(47,y-1);c.lineTo(50,y+30);c.lineTo(16,y+32);c.closePath();c.fill();
  c.strokeStyle='#A38A61';c.lineWidth=.8;c.stroke();
  drawMobileIcon(c,33,y+16,16,'pause','#E6D3AA');
  c.fillStyle='#EAE0C8';c.textAlign='center';c.textBaseline='middle';
  c.font='500 29px Georgia, "Songti SC", serif';c.fillText(clock,w/2,top+24);
  c.textAlign='right';c.font=`400 12px ${displayFont()}`;c.fillText('战况',w-17,top+13);
  c.font='500 11px sans-serif';c.fillStyle='#F0E3C5';c.fillText(standing,w-17,top+32);
  const total=stats.reduce((n,s)=>n+s.camps,0),barWidth=Math.min(132,w*.32),left=(w-barWidth)/2;
  c.fillStyle='#15191F';c.fillRect(left-1,top+42,barWidth+2,7);
  let offset=left;
  for(const id of ['P','E1','E2','E3'] as const){
    const camps=stats.filter(s=>s.faction===id||(id==='E1'&&s.faction==='E')).reduce((n,s)=>n+s.camps,0);
    const span=total?barWidth*camps/total:0;if(!span)continue;
    c.fillStyle=factionColor(id);c.fillRect(offset,top+43,span,5);offset+=span;
  }
  // Fixed legend slots keep eliminated factions readable even when their bar vanishes.
  const slot=Math.min(58,(w-24)/4),labels=['我','蓝','绿','紫'];
  for(const [i,id]of (['P','E1','E2','E3'] as const).entries()){
    const count=stats.filter(s=>s.faction===id||(id==='E1'&&s.faction==='E')).reduce((n,s)=>n+s.camps,0);
    const x=w/2+(i-1.5)*slot;
    c.fillStyle=factionColor(id);c.fillRect(x-slot/2+2,top+54,5,8);
    c.textAlign='center';c.font='600 11px sans-serif';c.fillStyle='#FFF1D4';
    c.fillText(`${labels[i]} ${count} 城`,x+3,top+58);
  }
  c.restore();
}

/** A receding lower edge lets the suspended orders belong to the field, not an opaque toolbar. */
export function drawFieldOrderRack(c:CanvasRenderingContext2D,w:number,y:number,bottom:number):void{
  c.save();
  const shade=c.createLinearGradient(0,y-20,0,bottom);
  shade.addColorStop(0,'#171C1700');shade.addColorStop(.3,'#2223199C');shade.addColorStop(1,'#191B17F5');
  c.fillStyle=shade;c.fillRect(0,y-20,w,bottom-y+20);
  c.fillStyle='#33291B';c.fillRect(11,y+2,w-22,5);
  c.fillStyle='#A28B5D';c.fillRect(12,y+2,w-24,1);
  c.fillStyle='#13150F80';c.fillRect(14,y+7,w-28,2);
  c.restore();
}
