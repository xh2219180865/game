import type {ActiveCardId,Battle,BattleEvent,BattleResult} from './types.ts';
import {SELECTABLE_ACTIVE_IDS} from './tactics.ts';
import {COMBOS,type ComboId} from './strategy-combos.ts';

/** Actual outcomes only. Timings count completed trips and elapsed fire, never future effects. */
export function emptyStrategyStats(){
  return {recruits:0,marchMs:0,charge:0,supplied:0,burned:0,fireMs:0,barrage:0,blocked:0,ambush:0,delayMs:0,returned:0,guarded:0};
}
export type StrategyStats=ReturnType<typeof emptyStrategyStats>;
const statKeys=Object.keys(emptyStrategyStats()) as (keyof StrategyStats)[];
export function validStrategyStats(v:unknown):v is StrategyStats{
  if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==statKeys.length)return false;
  const s=v as StrategyStats;
  return statKeys.every(k=>Number.isSafeInteger(s[k])&&s[k]>=0);
}
export interface ComboRecord {id:ComboId;count?:number;eventId:number;targetId:string;atMs:number}
export interface BattleReview {version:1;lastEventId:number;peakCamps:number;oneCampAfterExpansion:boolean;casts:number;kinds:ActiveCardId[];trailing:boolean;reversed:boolean;combos?:ComboRecord[]}
export function newBattleReview(b:Battle):BattleReview{return {version:1,lastEventId:b.nextEventId-1,peakCamps:b.camps.filter(c=>c.owner==='P').length,oneCampAfterExpansion:false,casts:0,kinds:[],trailing:false,reversed:false};}
/** Fold committed events only. No RNG, simulation clocks or combat state are changed. */
export function observeReview(review:BattleReview|undefined,owners:Map<string,string|null>,events:readonly BattleEvent[]):void{
  if(!review)return;
  for(const e of events){
    if(e.id<=review.lastEventId)continue;review.lastEventId=e.id;
    // Defensive combos are recorded on the incoming enemy army’s arrival.
    if(e.combo&&e.targetId){
      // Keep the latest occurrence of each kind, in event order.
      const combos=review.combos??=[];
      const previous=combos.findIndex(item=>item.id===e.combo);
      const prior=previous>=0?combos.splice(previous,1)[0]:undefined;
      combos.push({id:e.combo,...(prior?{count:(prior.count??1)+1}:{}),eventId:e.id,targetId:e.targetId,atMs:e.atMs});
    }
    if(e.type==='capture'&&e.targetId){owners.set(e.targetId,e.faction??null);const camps=[...owners.values()].filter(v=>v==='P').length;review.peakCamps=Math.max(review.peakCamps,camps);if(camps===1&&review.peakCamps>=2)review.oneCampAfterExpansion=true;}
    if(e.faction==='P'&&(e.type==='card'||e.type==='dispatch'&&e.reason==='march')&&SELECTABLE_ACTIVE_IDS.includes(e.reason as ActiveCardId)){
      review.casts++;const id=e.reason as ActiveCardId;if(!review.kinds.includes(id))review.kinds.push(id);
    }
  }
}
export function validReview(v:unknown,until=Infinity):v is BattleReview{
  if(!v||typeof v!=='object'||Array.isArray(v))return false;const r=v as BattleReview;
  if(r.combos!==undefined){
    const items=r.combos;
    if(!Array.isArray(items)||items.length>Object.keys(COMBOS).length||!items.every((item,i)=>
      item&&typeof item.id==='string'&&Object.prototype.hasOwnProperty.call(COMBOS,item.id)&&
      items.findIndex(x=>x.id===item.id)===i&&typeof item.targetId==='string'&&item.targetId.length>0&&item.targetId.length<=200&&
      (item.count===undefined||Number.isSafeInteger(item.count)&&item.count>0&&item.count<=item.eventId)&&
      Number.isSafeInteger(item.eventId)&&item.eventId>(items[i-1]?.eventId??0)&&item.eventId<=r.lastEventId&&
      Number.isSafeInteger(item.atMs)&&item.atMs>=(items[i-1]?.atMs??0)&&item.atMs<=until))return false;
  }
  if(typeof r.trailing!=='boolean'||typeof r.reversed!=='boolean'||r.reversed&&!r.trailing)return false;
  return r.version===1&&[r.lastEventId,r.peakCamps,r.casts].every(n=>Number.isSafeInteger(n)&&n>=0)&&r.peakCamps<=12&&typeof r.oneCampAfterExpansion==='boolean'&&(!r.oneCampAfterExpansion||r.peakCamps>=2)&&Array.isArray(r.kinds)&&r.kinds.length<=r.casts&&new Set(r.kinds).size===r.kinds.length&&r.kinds.every(k=>SELECTABLE_ACTIVE_IDS.includes(k));
}
export const HIGHLIGHTS={
  diversion:'围魏救赵',sharpshooter:'箭无虚发',ironWall:'铜墙铁壁',sweep:'秋风扫落叶',
  reversal:'最后十秒 · 逆势夺冠',tiebreak:'同城争锋 · 兵力险胜',
} as const;
export type HighlightId=keyof typeof HIGHLIGHTS;
export type BattleHighlight={id:'ironWall';blocked:number}|{id:'sharpshooter';armies:number}|
  {id:'diversion'|'sweep'|'reversal'|'tiebreak'};
export const HIGHLIGHT_RULES={blocked:25,armies:2,sweepMs:120000,finaleMs:10000} as const;

export function standingHighlight(r:BattleResult,lateReversal:boolean):BattleHighlight|undefined{
  if(r.independentWinner!=='P'||r.playerRank!==1)return;
  if(lateReversal)return {id:'reversal'};
  const own=r.stats.find(s=>s.faction==='P');
  if(own&&r.reason==='deadline'&&r.stats.some(s=>s.rank===2&&s.camps===own.camps&&s.troops<own.troops))return {id:'tiebreak'};
}
/** Prefer a last-city rescue, then a single precision cast, defence, speed and standings. */
export function selectHighlight(r:BattleResult,evidence?:Battle['highlights'],lateReversal=false):BattleHighlight|undefined{
  const won=r.independentWinner==='P'&&r.playerRank===1;
  if(won&&evidence?.diversion)return {id:'diversion'};
  if(evidence&&evidence.barrageArmies>=HIGHLIGHT_RULES.armies)return {id:'sharpshooter',armies:evidence.barrageArmies};
  if(!won)return;
  if(evidence&&evidence.blocked>=HIGHLIGHT_RULES.blocked)return {id:'ironWall',blocked:evidence.blocked};
  if(r.reason==='last-camp'&&r.atMs>=0&&r.atMs<HIGHLIGHT_RULES.sweepMs)return {id:'sweep'};
  return standingHighlight(r,lateReversal);
}

export function highlightTags(r:BattleResult,review?:BattleReview):{title:string;detail:string}[]{
  const out:{title:string;detail:string}[]=[],p=r.stats.find(s=>s.faction==='P'),won=r.independentWinner==='P';if(!p)return out;
  if(won&&r.reason==='deadline'&&r.stats.some(s=>s.rank===2&&s.troops>p.troops&&s.camps<p.camps))out.push({title:'以弱胜强',detail:'兵少于第二名，凭占城数夺冠'});
  if(won&&review?.oneCampAfterExpansion)out.push({title:'百战余生',detail:'扩张后曾退至一城，最终翻盘'});
  if(won&&r.reason==='last-camp'&&r.atMs<180000)out.push({title:'闪电破局',detail:'三分钟内占尽对手城池'});
  if(review&&review.casts>=12&&review.kinds.length===6)out.push({title:'谋略大师',detail:`六策皆用，累计施策 ${review.casts} 次`});
  if(!out.length)out.push(won?{title:'独占鳌头',detail:'本局独胜'}:p.camps>0?{title:'寸土必争',detail:`终局坚守 ${p.camps} 城`}:{title:'战至最后',detail:`坚持 ${Math.floor(r.atMs/1000)} 秒`});
  return out.slice(0,2);
}
export function victoryReason(r:BattleResult):string{
  if(r.reason!=='deadline')return r.reason==='last-camp'?'夺冠原因：最后仍持有城池的一方获胜。':'本局我方末城失守；终局排名以战报为准。';
  const top=r.stats.filter(s=>s.rank===1),next=r.stats.filter(s=>s.rank!==1).sort((a,b)=>b.camps-a.camps||b.troops-a.troops)[0];
  if(top.length>1)return '城数、总兵力均相同：并列第一，无独胜。';
  const first=top[0];return first?`夺冠原因：${first.camps} 城${next&&first.camps===next.camps?`持平，凭 ${first.troops} 总兵力胜出`:'领先，兵力较少也可获胜'}。`:'先比占城数，再比总兵力。';
}
