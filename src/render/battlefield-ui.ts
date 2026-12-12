import { factionColor } from './faction-palette.ts';
import type { FactionId } from '../core/types.ts';
import { displayFont } from './typography.ts';
import { drawMobileIcon } from './mobile-icons.ts';

/** Keep the board and its input anchors fixed; tall screens lend unused lower ground to the orders. */
export function fieldOrderLift(height:number,top:number,bottom:number):number{
  return Math.max(0,Math.min(12,(height-top-bottom-540)*.2));
}

/** Ink, timber and cloth replace boxed dashboard controls. All text is live battle data. */
export function drawFieldHeader(c:CanvasRenderingContext2D,w:number,top:number,clock:string,standing:string,mapName:string,pressed:boolean,stats:readonly {faction:FactionId;camps:number;troops?:number}[]=[],ending=false,decisive?:{clock:number;reduced:boolean}):void{
  c.save();c.setLineDash([]);c.lineJoin='round';
  const shade=c.createLinearGradient(0,0,0,top+92);
  shade.addColorStop(0,'#181D1CD9');shade.addColorStop(.55,'#181C1AC9');shade.addColorStop((top+78)/(top+92),'#1B1A15B9');shade.addColorStop(1,'#20272100');
  c.fillStyle=shade;c.fillRect(0,0,w,top+92);
  const y=top+8+(pressed?1:0);
  c.fillStyle='#251F18';c.beginPath();c.moveTo(18,y);c.lineTo(47,y-1);c.lineTo(50,y+30);c.lineTo(16,y+32);c.closePath();c.fill();
  c.strokeStyle='#A38A61';c.lineWidth=.8;c.stroke();
  drawMobileIcon(c,33,y+16,16,'pause','#E6D3AA');
  c.fillStyle='#EAE0C8';c.textAlign='center';c.textBaseline='middle';
  if(decisive){const pulse=decisive.reduced?.5:(Math.sin(decisive.clock/320)+1)/2;c.fillStyle=`rgb(${Math.round(217+23*pulse)},${Math.round(124+72*pulse)},${Math.round(87+38*pulse)})`;c.shadowColor='#BB6F2E';c.shadowBlur=decisive.reduced?0:2+pulse*4;}
  c.font=`500 ${clock.startsWith('练兵')?(w<340?14:17):29}px Georgia, "Songti SC", serif`;c.fillText(clock,w/2,top+24);c.shadowBlur=0;
  c.textAlign='right';c.font=`400 11px ${displayFont()}`;c.fillStyle=ending?'#FFE09A':'#F0E3C5';c.fillText(ending?'城多者胜':'城数优先',w-12,top+24);
  const total=stats.reduce((n,s)=>n+s.camps,0),barWidth=Math.min(240,w-40),left=(w-barWidth)/2;
  c.fillStyle='#15191F';c.fillRect(left-1,top+42,barWidth+2,7);
  let offset=left;
  for(const id of ['P','E1','E2','E3'] as const){
    const camps=stats.filter(s=>s.faction===id||(id==='E1'&&s.faction==='E')).reduce((n,s)=>n+s.camps,0);
    const span=total?barWidth*camps/total:0;if(!span)continue;
    c.fillStyle=factionColor(id);c.fillRect(offset,top+43,span,5);offset+=span;
  }
  // Fixed legend slots keep eliminated factions readable even when their bar vanishes.
  const slot=(w-24)/4,labels=['我','蓝','绿','黄'];
  for(const [i,id]of (['P','E1','E2','E3'] as const).entries()){
    const count=stats.filter(s=>s.faction===id||(id==='E1'&&s.faction==='E')).reduce((n,s)=>n+s.camps,0);
    const x=w/2+(i-1.5)*slot;
    c.fillStyle=factionColor(id);c.fillRect(x-slot/2+2,top+54,5,8);
    c.textAlign='center';c.font='600 11px sans-serif';c.fillStyle='#FFF1D4';
    c.fillText(`${labels[i]} ${count} 城`,x+3,top+58);
  }
  if(stats.some(s=>s.troops!==undefined))for(const [i,id]of (['P','E1','E2','E3'] as const).entries()){
    const troops=stats.filter(s=>s.faction===id||(id==='E1'&&s.faction==='E')).reduce((n,s)=>n+(s.troops??0),0);
    c.fillStyle='#E4D5B8';c.font='500 10px sans-serif';c.fillText(`${troops} 兵`,w/2+(i-1.5)*slot+3,top+72);
  }
  if(ending){
    const sorted=[...stats].sort((a,b)=>b.camps-a.camps||(b.troops??0)-(a.troops??0)),first=sorted[0];
    const tied=first?sorted.filter(s=>s.camps===first.camps&&(s.troops??0)===(first.troops??0)):[];
    const names:Record<string,string>={P:'我方',E:'蓝方',E1:'蓝方',E2:'绿方',E3:'黄方'};
    c.fillStyle='#302416E8';c.fillRect(55,top+4,w-110,12);c.fillStyle='#FFE09A';c.font='600 10px sans-serif';c.textAlign='center';
    c.fillText(tied.length>1?'当前并列领先':first?`当前领先：${names[first.faction]}`:'城多者胜',w/2,top+10);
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
