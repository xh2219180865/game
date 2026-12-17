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
export function drawFieldHeader(c:CanvasRenderingContext2D,w:number,top:number,clock:string,standing:string,mapName:string,pressed:boolean,stats:readonly FieldScore[]=[],ending=false,decisive?:{clock:number;reduced:boolean;remainingMs?:number},mid=false,aiming=false,final?:BattleResult|null,puzzleGoal?:string,stageGoal?:{topTwo:boolean;dispatched:boolean}):void{
  c.save();c.setLineDash([]);c.lineJoin='round';
  const shade=c.createLinearGradient(0,0,0,top+92);
  shade.addColorStop(0,'#181D1CD9');shade.addColorStop(.55,'#181C1AC9');shade.addColorStop((top+78)/(top+92),'#1B1A15B9');shade.addColorStop(1,'#20272100');
  c.fillStyle=shade;c.fillRect(0,0,w,top+92);
  if(!final){
    const y=top+8+(pressed?1:0);
    c.fillStyle='#251F18';c.beginPath();c.moveTo(18,y);c.lineTo(47,y-1);c.lineTo(50,y+30);c.lineTo(16,y+32);c.closePath();c.fill();
    c.strokeStyle='#A38A61';c.lineWidth=.8;c.stroke();
    drawMobileIcon(c,33,y+16,16,'pause','#E6D3AA');
  }
  c.fillStyle='#EAE0C8';c.textAlign='center';c.textBaseline='middle';
  if(decisive){const pulse=decisive.reduced?.5:(Math.sin(decisive.clock/320)+1)/2;c.fillStyle=`rgb(${Math.round(217+23*pulse)},${Math.round(124+72*pulse)},${Math.round(87+38*pulse)})`;c.shadowColor='#BB6F2E';c.shadowBlur=decisive.reduced?0:2+pulse*4;}
  const tutorial=clock.startsWith('练兵');
  const remaining=decisive?.remainingMs??Infinity,urgent=remaining<=10000,last=remaining<=3000;
  const size=tutorial?(w<340?14:17):last?35:urgent?(w<310?28:33):w<310?24:29;
  c.font=`${urgent?700:500} ${size}px Georgia, "Songti SC", serif`;
  c.fillText(clock,w/2,top+(urgent?22:24),tutorial?w-144:w-(last?192:212));c.shadowBlur=0;
  c.textAlign='right';c.font=`500 11px ${displayFont()}`;c.fillStyle='#F0E3C5';
  const compare=!!stageGoal||mid||ending||!!decisive||!!final;
  const sorted=compare?[...stats].sort((a,b)=>b.camps-a.camps||(b.troops??0)-(a.troops??0)):[];
  const first=sorted[0],second=sorted[1];
  if(!compare&&!puzzleGoal)c.fillText(tutorial?(stats.find(s=>s.faction==='E')?.camps===1?'夺下蓝方末城':'夺下全部蓝城'):'城数优先',w-10,top+24);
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
    const x=12+(i+.5)*slot,label=`${labels[i]} ${side?.camps??0} 城`;
    c.font=compare?'500 12px sans-serif':'700 13px sans-serif';
    const maxText=Math.max(16,slot-12),tw=Math.min(maxText,c.measureText(label).width),startX=x-(9+tw)/2;
    c.fillStyle=factionColor(id);c.fillRect(startX,top+54,5,8);
    c.textAlign='left';c.fillStyle='#FFF1D4';
    c.fillText(label,startX+9,top+58,maxText);
    if(side?.troops!==undefined&&(!stageGoal||!!final)){
      const lead=first&&side.camps===first.camps&&side.troops===first.troops;
      c.textAlign='center';c.fillStyle=lead?'#FFDB83':id==='P'?'#FFE6A6':'#F2E7D1';
      c.font=compare?'700 14px sans-serif':'500 12px sans-serif';c.fillText(`${side.troops} 兵`,x+3,top+73,slot-10);
    }
  }
  if(stageGoal&&!final){
    const player=stats.find(s=>s.faction==='P');
    const behind=player&&second&&(player.camps<second.camps||player.camps===second.camps&&(player.troops??0)<(second.troops??0));
    const sharedLead=first&&second&&first.camps===second.camps&&first.troops===second.troops;
    const cutoff=stageGoal.topTwo&&behind&&!sharedLead;
    const rival=first===player||cutoff?second:first;
    const tied=sharedLead&&player?.camps===first.camps&&player?.troops===first.troops;
    const margin=player&&rival&&(!tied||ending)&&(decisive||player.camps===rival.camps)?gap(player,rival,cutoff):'';
    const goal=stageGoal.topTwo?(behind?'进前二':'保持前二'):'需独胜';
    c.fillStyle='#FFE09A';c.font='600 12px sans-serif';c.textAlign='right';
    c.fillText(standing,w-10,top+15,w/2-55);
    c.fillText(stageGoal.dispatched?goal:stageGoal.topTwo?'派兵进前二':'派兵独胜',w-10,top+30,w/2-55);
    c.textAlign='center';c.fillStyle='#FFF1CB';
    c.fillText(margin||'城多者胜 · 同城比兵',w/2,top+73,w-30);
    if(ending&&!aiming&&margin){
      c.textAlign='left';c.font='600 11px sans-serif';
      if(!last){c.fillText('城多者胜',58,top+16,w/2-105);c.fillText('同城比兵',58,top+30,w/2-105);}
    }
  }else if(puzzleGoal){
    c.fillStyle='#FFE09A';c.font='600 12px sans-serif';c.textAlign='right';
    c.fillText(puzzleGoal,w-10,top+24,w/2-53);
  }else if(final){
    c.fillStyle='#FFE09A';c.font='700 14px sans-serif';c.textAlign='right';
    c.fillText(finalMargin(final),w-10,top+24,w/2-54);
  }else if(first){
    const player=stats.find(s=>s.faction==='P'),rival=first===player?second:first;
    const tied=second&&second.camps===first.camps&&second.troops===first.troops;
    c.fillStyle='#FFE09A';c.font='600 11px sans-serif';c.textAlign='left';
    if(ending&&!aiming&&!last){c.fillText('城多者胜',58,top+16);c.fillText('同城比兵',58,top+30);}
    const shared=tied&&player?.camps===first.camps&&player?.troops===first.troops;
    const margin=decisive&&player&&rival&&(!shared||ending)?gap(player,rival):'';
    c.textAlign='right';
    if(!last)c.fillText(shared&&margin?'城数兵力相同':tied?'当前并列领先':`当前领先：${FIELD_SIDE[first.faction]}`,w-10,top+(margin?15:24));
    if(margin){
      c.font=last?'700 16px sans-serif':ending?'700 14px sans-serif':'700 13px sans-serif';
      c.fillStyle=ending?'#FFF1CB':'#FFE09A';
      c.fillText(margin,w-10,top+(last?24:31),w/2-(last?60:52));
    }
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
