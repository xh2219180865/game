import { factionColor } from './faction-palette.ts';
import type { FactionId } from '../core/types.ts';
import { displayFont } from './typography.ts';
import { drawMobileIcon } from './mobile-icons.ts';
import { formatTime } from './challenge-report.ts';

export function countdown(ms:number):string{
  return formatTime(Math.ceil(Math.max(0,ms)/1000)*1000);
}

export const FIELD_SIDE:Record<FactionId,string>={P:'我方',E:'蓝方',E1:'蓝方',E2:'绿方',E3:'黄方'};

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
  const tutorial=clock.startsWith('练兵');
  c.font=`500 ${tutorial?(w<340?14:17):w<310?24:29}px Georgia, "Songti SC", serif`;c.fillText(clock,w/2,top+24);c.shadowBlur=0;
  c.textAlign='right';c.font=`500 11px ${displayFont()}`;c.fillStyle='#F0E3C5';
  if(!ending)c.fillText(tutorial?(stats.find(s=>s.faction==='E')?.camps===1?'夺下蓝方末城':'夺下全部蓝城'):'城数优先',w-10,top+24);
  const total=stats.reduce((n,s)=>n+s.camps,0),barWidth=Math.min(240,w-40),left=(w-barWidth)/2;
  c.fillStyle='#15191F';c.fillRect(left-1,top+42,barWidth+2,7);
  let offset=left;
  for(const id of ['P','E1','E2','E3'] as const){
    const camps=stats.filter(s=>s.faction===id||(id==='E1'&&s.faction==='E')).reduce((n,s)=>n+s.camps,0);
    const span=total?barWidth*camps/total:0;if(!span)continue;
    c.fillStyle=factionColor(id);c.fillRect(offset,top+43,span,5);offset+=span;
  }
  // Fixed legend slots keep eliminated factions readable even when their bar vanishes.
  const sides=stats.length===2&&stats.some(s=>s.faction==='E')?['P','E'] as const:['P','E1','E2','E3'] as const;
  const slot=(w-24)/sides.length,labels=['我','蓝','绿','黄'];
  for(const [i,id]of sides.entries()){
    const side=stats.find(s=>s.faction===id||(id==='E1'&&s.faction==='E'));
    const x=12+(i+.5)*slot;
    c.fillStyle=factionColor(id);c.fillRect(x-slot/2+2,top+54,5,8);
    c.textAlign='center';c.font='600 13px sans-serif';c.fillStyle='#FFF1D4';
    c.fillText(`${labels[i]} ${side?.camps??0} 城`,x+3,top+58);
    if(side?.troops!==undefined){
      c.fillStyle=id==='P'?'#FFE6A6':'#F2E7D1';c.font=id==='P'?'700 13px sans-serif':'500 12px sans-serif';c.fillText(`${side.troops} 兵`,x+3,top+73,slot-10);
    }
  }
  if(ending){
    const sorted=[...stats].sort((a,b)=>b.camps-a.camps||(b.troops??0)-(a.troops??0)),first=sorted[0];
    const tied=first?sorted.filter(s=>s.camps===first.camps&&(s.troops??0)===(first.troops??0)):[];
    c.fillStyle='#FFE09A';c.font='600 11px sans-serif';c.textAlign='left';
    c.fillText('城多者胜',58,top+16);c.fillText('同城比兵',58,top+30);
    c.textAlign='right';c.fillText(tied.length>1?'当前并列领先':first?`当前领先：${FIELD_SIDE[first.faction]}`:'城多者胜',w-10,top+24);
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
