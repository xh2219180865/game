import type {BattleResult} from '../core/types.ts';
import {drawWarmCard} from './warm-card.ts';
import {displayFont} from './typography.ts';
import {factionColor} from './faction-palette.ts';

type Standing=BattleResult['stats'][number];
export interface VictoryHighlight {title:string;own:Standing;rival:Standing}
/** Read final standings, never decide ranks or rewards here. */
export function resultHighlight(r:BattleResult,lateReversal=false):VictoryHighlight|null{
  if(r.independentWinner!=='P'||r.playerRank!==1)return null;
  const own=r.stats.find(s=>s.faction==='P'),rival=r.stats.filter(s=>s.faction!=='P').sort((a,b)=>b.camps-a.camps||b.troops-a.troops)[0];
  if(!own||!rival)return null;
  if(lateReversal)return {title:'最后十秒 · 逆势夺冠',own,rival};
  if(r.reason==='deadline'&&own.camps===rival.camps&&own.troops>rival.troops)return {title:'同城争锋 · 兵力险胜',own,rival};
  return null;
}
export function highlightProgress(elapsed:number,reduced:boolean):number{return reduced?1:1-Math.pow(1-Math.max(0,Math.min(1,elapsed/900)),3);}
/** Two paired bars use the same scale per metric; exact numbers stay visible throughout. */
export function drawVictoryHighlight(c:CanvasRenderingContext2D,x:number,y:number,w:number,g:VictoryHighlight,elapsed:number,reduced:boolean,tight=false):void{
  c.save();drawWarmCard(c,x,y,w,tight?132:150);
  const glow=c.createLinearGradient(x,y,x+w,y);glow.addColorStop(0,'#9E572B20');glow.addColorStop(.5,'#C79A4F45');glow.addColorStop(1,'#9E572B20');c.fillStyle=glow;c.fillRect(x+2,y+2,w-4,42);
  c.fillStyle='#F6D58D';c.font=`600 ${w<280?18:21}px ${displayFont()}`;c.textAlign='center';c.textBaseline='middle';c.fillText(g.title,x+w/2,y+23);
  c.font=`400 12px ${displayFont()}`;c.fillStyle='#EAD5B2';
  const names:Record<string,string>={E:'蓝方',E1:'蓝方',E2:'绿方',E3:'黄方'};
  c.fillText(`我方  /  ${names[g.rival.faction]??'对手'}`,x+w/2,y+(tight?47:51));
  const progress=highlightProgress(elapsed,reduced),barWidth=w-28;
  for(const [i,key,label]of [[0,'camps','城池'],[1,'troops','总兵力']] as const){
    const yy=y+(tight?63:74)+i*(tight?36:40),maximum=Math.max(1,g.own[key],g.rival[key]);
    c.textAlign='left';c.fillStyle='#ECD6AE';c.fillText(`${label}  ${g.own[key]} / ${g.rival[key]}`,x+14,yy);
    c.fillStyle='#100E0CCC';c.fillRect(x+14,yy+9,barWidth,13);
    c.fillStyle='#E7BC68';c.fillRect(x+14,yy+9,barWidth*g.own[key]/maximum*progress,5);
    c.fillStyle=factionColor(g.rival.faction);c.fillRect(x+14,yy+17,barWidth*g.rival[key]/maximum*progress,5);
  }
  c.restore();
}
