import type {BattleResult} from '../core/types.ts';
import {HIGHLIGHTS,highlightTags,type BattleHighlight,type BattleReview} from '../core/battle-review.ts';
import {drawWarmCard} from './warm-card.ts';
import {displayFont} from './typography.ts';
import type {Profile,Settlement} from '../core/progress.ts';
import {conquestProgress,reportStage,stageDestination} from '../core/conquest.ts';
import {TOPOLOGY_NAMES} from '../core/topology.ts';
import {factionColor} from './faction-palette.ts';

type Standing=BattleResult['stats'][number];
export function conquestSummary(p:Profile,record:Settlement){
  const stage=reportStage(record),r=record.result;
  if(!stage||!r)return;
  const own=r.stats.find(s=>s.faction==='P')!;
  const won=r.independentWinner==='P',topTwo=stage==='radial',tie=!won&&r.playerRank===1;
  const progress=conquestProgress(p),target=stageDestination(p,stage,record);
  const action=!target?'挑选战役再战':target===stage?'再战'+TOPOLOGY_NAMES[stage]:
    (record.openedStage?'进军':'补征')+TOPOLOGY_NAMES[target];
  const rank=tie?'并列第一':`第 ${r.playerRank} 名`;
  const title=record.openedStage&&!won?'晋级':won&&record.playerDispatched?`征服${TOPOLOGY_NAMES[stage]}`:
    !record.playerDispatched?'未派兵':topTwo&&r.playerRank<=2?'进入前二':tie?'尚未独胜':topTwo?'未晋级':'败北';
  let difference='',tip='';
  if(!record.playerDispatched){
    difference='未计入征战进度';tip='从红城拖向相邻营地，派兵参战';
  }else if(won){
    const rival=r.stats.find(st=>st.rank===2);
    difference=r.reason==='last-camp'?'夺下末城':!rival?'独胜':own.camps===rival.camps?
      `同城数，领先 ${own.troops-rival.troops} 兵`:`${own.camps} 比 ${rival.camps} 城，领先 ${own.camps-rival.camps} 城`;
    tip=progress.complete?'六境皆定':progress.finished?`主线已走完 · 待征服${TOPOLOGY_NAMES[progress.recommended]}`:`已征服 ${progress.cleared} 处`;
  }else if(topTwo&&r.playerRank<=2){
    difference='已进前二 · 独胜可征服本关';tip='可继续征战，稍后再来争第一';
  }else if(!own.camps){
    difference='末城失守';tip='下次先增援前线，再向外扩张';
  }else if(tie){
    difference='城数与总兵力相同';tip='并列第一，不计独胜';
  }else{
    // A tie can skip second place. Never substitute the leader for a missing cutoff.
    const cutoff=r.stats.find(st=>st.rank===(topTwo?2:1)),name=topTwo?'第二名':'第一名';
    if(!cutoff)difference=topTwo?'目标 · 进入前二':'目标 · 独胜';
    else if(cutoff.camps===own.camps){
      difference=`同城数，比${name}少 ${cutoff.troops-own.troops} 兵`;
      tip='最后阶段尽量保住兵力';
    }else difference=`你 ${own.camps} 城，${name} ${cutoff.camps} 城`;
    if(!tip)tip=record.review?.oneCampAfterExpansion?'先增援前线，再向外扩张':'先抢守军少的邻城，再稳住前线';
  }
  if(record.openedStage)tip=`已开启 · ${TOPOLOGY_NAMES[record.openedStage]}`;
  const goal=won||record.openedStage?'':topTwo?'前二晋级':'需独胜';
  return {title,rank:[rank,goal].filter(Boolean).join(' · '),difference,tip,action};
}
export interface VictoryHighlight {title:string;detail?:string;own:Standing;rival:Standing}
/** Read final standings, never decide ranks or rewards here. */
export function resultHighlight(r:BattleResult,h?:BattleHighlight):VictoryHighlight|null{
  if(!h)return null;
  const own=r.stats.find(s=>s.faction==='P'),rival=r.stats.filter(s=>s.faction!=='P').sort((a,b)=>b.camps-a.camps||b.troops-a.troops)[0];
  if(!own||!rival)return null;
  const detail=h.id==='diversion'?'末城受袭时反夺敌城，逆转取胜':
    h.id==='sharpshooter'?`一轮箭雨命中守军和 ${h.armies} 支敌军`:
    h.id==='ironWall'?`守城累计抵挡 ${h.blocked} 点伤害`:
    h.id==='sweep'?`仅用 ${Math.floor(r.atMs/1000)} 秒全歼对手`:undefined;
  return {title:HIGHLIGHTS[h.id],detail,own,rival};
}
export function reportSummary(r:BattleResult,glory:VictoryHighlight|null,review?:BattleReview){
  const own=r.stats.find(st=>st.faction==='P')!;
  if(r.independentWinner==='P'){
    const highlight=glory??highlightTags(r,review)[0]!;
    const next=r.stats.find(st=>st.rank===2);
    if(!glory&&r.reason==='deadline'&&next&&own.camps>next.camps){
      return {title:highlight.title,detail:`比第二名多占 ${own.camps-next.camps} 城`};
    }
    return highlight;
  }
  const feat=glory?[glory.title,glory.detail].filter(Boolean).join(' · '):null;
  if(!own.camps)return {title:'最后一城失守',detail:feat??'在途部队已撤离'};
  if(r.playerRank===1)return {title:'城数与总兵力相同',detail:feat??'并列第一，不计独胜'};
  const leader=r.stats.find(st=>st.rank===1);
  if(!leader)return highlightTags(r,review)[0]!;
  const title=leader.camps>own.camps?`比第一名少 ${leader.camps-own.camps} 城`:`城数相同，少 ${leader.troops-own.troops} 兵`;
  return {title,detail:feat??`第一名占 ${leader.camps} 城，余 ${leader.troops} 兵`};
}
export function highlightProgress(elapsed:number,reduced:boolean):number{return reduced?1:1-Math.pow(1-Math.max(0,Math.min(1,elapsed/900)),3);}
/** Two paired bars use the same scale per metric; exact numbers stay visible throughout. */
export function drawVictoryHighlight(c:CanvasRenderingContext2D,x:number,y:number,w:number,g:VictoryHighlight,elapsed:number,reduced:boolean,tight=false):void{
  c.save();drawWarmCard(c,x,y,w,tight?132:150);
  const glow=c.createLinearGradient(x,y,x+w,y);glow.addColorStop(0,'#9E572B20');glow.addColorStop(.5,'#C79A4F45');glow.addColorStop(1,'#9E572B20');c.fillStyle=glow;c.fillRect(x+2,y+2,w-4,42);
  c.fillStyle='#F6D58D';c.font=`600 ${w<280?18:21}px ${displayFont()}`;c.textAlign='center';c.textBaseline='middle';c.fillText(g.title,x+w/2,y+23);
  c.font=`400 12px ${displayFont()}`;c.fillStyle='#EAD5B2';
  const names:Record<string,string>={E:'蓝方',E1:'蓝方',E2:'绿方',E3:'黄方'};
  const matchup=`我方 / ${names[g.rival.faction]??'对手'}`;
  c.fillText(g.detail??matchup,x+w/2,y+(tight?43:48),w-16);
  const progress=highlightProgress(elapsed,reduced),barWidth=w-28;
  for(const [i,key,label]of [[0,'camps','城池'],[1,'troops','总兵力']] as const){
    const yy=y+(tight?63:74)+i*(tight?36:40),maximum=Math.max(1,g.own[key],g.rival[key]);
    c.textAlign='left';c.fillStyle='#ECD6AE';c.fillText(`${label}  ${g.own[key]} / ${g.rival[key]}`,x+14,yy);
    if(g.detail&&i===0){c.textAlign='right';c.fillText(matchup,x+w-14,yy);}
    c.fillStyle='#100E0CCC';c.fillRect(x+14,yy+9,barWidth,13);
    c.fillStyle='#E7BC68';c.fillRect(x+14,yy+9,barWidth*g.own[key]/maximum*progress,5);
    c.fillStyle=factionColor(g.rival.faction);c.fillRect(x+14,yy+17,barWidth*g.rival[key]/maximum*progress,5);
  }
  c.restore();
}
