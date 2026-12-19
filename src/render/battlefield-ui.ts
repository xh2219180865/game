import { factionColor } from './faction-palette.ts';
import type { BattleResult, FactionId } from '../core/types.ts';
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

type FieldScore={faction:FactionId;camps:number;troops?:number};
function gap(player:FieldScore,rival:FieldScore,cutoff=false):string{
  const cities=player.camps-rival.camps,diff=cities||((player.troops??0)-(rival.troops??0));
  return diff?`${cutoff?'距第二名差':diff>0?'我领先':'我落后'} ${Math.abs(diff)} ${cities?'城':'兵'}`:'我方并列第一';
}

/** A finished match uses awarded ranks, including early elimination and shared first place. */
export function finalMargin(r:BattleResult):string{
  const own=r.stats.find(s=>s.faction==='P');
  if(!own)return '';
  if(!own.camps)return '末城失守';
  if(r.reason==='last-camp')return '夺下末城';
  const rival=r.stats.find(s=>s.faction!=='P'&&s.rank===(r.independentWinner==='P'?2:1));
  return rival?gap(own,rival):'';
}

/** Ink, timber and cloth replace boxed dashboard controls. All text is live battle data. */
export function drawFieldHeader(c:CanvasRenderingContext2D,w:number,top:number,clock:string,standing:string,mapName:string,pressed:boolean,stats:readonly FieldScore[]=[],ending=false,decisive?:{clock:number;reduced:boolean;remainingMs?:number;entryAge?:number|null},mid=false,aiming=false,final?:BattleResult|null,stageGoal?:{topTwo:boolean;dispatched:boolean}):void{
  c.save();c.setLineDash([]);c.lineJoin='round';
  const shade=c.createLinearGradient(0,0,0,top+94);
  shade.addColorStop(0,'#120B07EC');shade.addColorStop(.58,'#19110CD9');shade.addColorStop((top+80)/(top+94),'#18110BA8');shade.addColorStop(1,'#18110B00');
  c.fillStyle=shade;c.fillRect(0,0,w,top+94);
  if(!final){
    const y=top+1+(pressed?1:0),px=16,ps=32;
    c.fillStyle='#100805B8';c.fillRect(px+1,y+3,ps,ps);
    const pb=c.createLinearGradient(0,y,0,y+ps);pb.addColorStop(0,'#3D2B1E');pb.addColorStop(1,'#1B120C');
    c.fillStyle=pb;c.fillRect(px,y,ps,ps);
    c.strokeStyle='#B58E55';c.lineWidth=1.2;c.strokeRect(px+.6,y+.6,ps-1.2,ps-1.2);
    c.fillStyle='#FFE9B545';c.fillRect(px+2,y+1.5,ps-4,1);
    drawMobileIcon(c,px+ps/2,y+ps/2,15,'pause','#F3DFB4');
  }
  c.fillStyle='#F5E7C8';c.textAlign='center';c.textBaseline='middle';
  c.shadowColor='#0E0602CC';c.shadowBlur=4;c.shadowOffsetY=1.5;
  const left=decisive?.remainingMs??Infinity,lastTen=left>0&&left<=10000;
  const beat=lastTen&&!decisive?.reduced?Math.max(0,1-((10000-left)%1000)/320)**2:0;
  if(decisive){
    const pulse=decisive.reduced?.5:lastTen?beat:(Math.sin(decisive.clock/320)+1)/2;
    const flash=decisive.reduced||decisive.entryAge==null?0:Math.max(0,1-decisive.entryAge/320);
    c.fillStyle=`rgb(${Math.round(225+22*pulse+8*flash)},${Math.round(84+42*pulse+88*flash)},${Math.round(56+25*pulse+53*flash)})`;
    c.shadowColor='#BB6F2E';c.shadowBlur=decisive.reduced?0:3+pulse*5+flash*6;
  }
  const tutorial=clock.startsWith('练兵');
  c.font=`700 ${tutorial?16:22}px Georgia, "Songti SC", serif`;
  if(beat){
    c.save();c.translate(w/2,top+17);c.scale(1+.14*beat,1+.14*beat);c.fillText(clock,0,0,80);c.restore();
  }else c.fillText(clock,w/2,top+17,tutorial?w-176:82);
  c.shadowBlur=0;c.shadowOffsetY=0;
  const rank=standing.match(/第\s*(\d+)/)?.[1];
  const goal=final?finalMargin(final):(tutorial?(stats.find(s=>s.faction==='E')?.camps===1?'夺下蓝方末城':'夺下全部蓝城'):
    (stageGoal?.topTwo?'进前二':'城数优先')+(rank?' · 现第'+rank:''));
  c.textAlign='right';c.font=`600 11px ${displayFont()}`;c.fillStyle='#F3DBA1';
  c.fillText(goal,w-10,top+18,w/2-(tutorial?64:48));
  const total=stats.reduce((n,s)=>n+s.camps,0),barWidth=w-28;
  let offset=14;
  const sides=stats.length===2&&stats.some(s=>s.faction==='E')?['P','E'] as const:['P','E1','E2','E3'] as const;
  const slot=barWidth/sides.length;
  for(const [i,id]of sides.entries()){
    const side=stats.find(s=>s.faction===id||id==='E1'&&s.faction==='E'),count=side?.camps??0;
    const span=total?barWidth*count/total:0;
    c.fillStyle=factionColor(id);if(span)c.fillRect(offset,top+35,span,4);offset+=span;
    const label=FIELD_SIDE[id][0]+' '+(count?`${count}城·${side?.troops??0}`:'淘汰');
    c.font=`${id==='P'?700:500} 11px "Courier New", sans-serif`;
    const slotLeft=14+i*slot;
    if(id==='P'&&count){
      c.fillStyle='#5A1E13A8';c.fillRect(slotLeft+1,top+42,slot-3,15);
      c.strokeStyle='#DFB26288';c.lineWidth=1;c.strokeRect(slotLeft+1.5,top+42.5,slot-4,14);
    }
    const max=slot-12,x=slotLeft+slot/2-(Math.min(max,c.measureText(label).width)+9)/2;
    c.fillStyle=count?factionColor(id):'#8D8983';
    c.fillRect(x,top+46,6,7);
    c.strokeStyle='#140B06CC';c.lineWidth=.8;c.strokeRect(x,top+46,6,7);
    c.fillStyle=!count?'#B6ACA1':id==='P'?'#FFE8AC':'#F2E7D1';c.textAlign='left';
    c.fillText(label,x+9,top+50,max);
  }
  c.restore();
}

/** A receding lower edge lets the suspended orders belong to the field, not an opaque toolbar. */
export function drawFieldOrderRack(c:CanvasRenderingContext2D,w:number,y:number,bottom:number):void{
  c.save();
  const shade=c.createLinearGradient(0,y-22,0,bottom);
  shade.addColorStop(0,'#140D0900');shade.addColorStop(.28,'#1B120CE0');shade.addColorStop(1,'#100906FA');
  c.fillStyle=shade;c.fillRect(0,y-22,w,bottom-y+22);
  // Heavy forged bronze war-table rail separating battlefield and order deck
  c.fillStyle='#0C0604CC';c.fillRect(6,y+5,w-12,3);
  const rail=c.createLinearGradient(0,y-1,0,y+5);
  rail.addColorStop(0,'#4B3220');rail.addColorStop(1,'#1F130C');
  c.fillStyle=rail;c.fillRect(8,y-1,w-16,6);
  c.fillStyle='#D4AD69D6';c.fillRect(9,y-1,w-18,1.2);
  c.fillStyle='#7D5C3488';c.fillRect(9,y+4,w-18,1);
  c.restore();
}
