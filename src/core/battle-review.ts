import type {ActiveCardId,Battle,BattleEvent,BattleResult} from './types.ts';
import {ALL_ACTIVE_IDS} from './tactics.ts';

export interface BattleReview {version:1;lastEventId:number;peakCamps:number;oneCampAfterExpansion:boolean;casts:number;kinds:ActiveCardId[]}
export function newBattleReview(b:Battle):BattleReview{return {version:1,lastEventId:b.nextEventId-1,peakCamps:b.camps.filter(c=>c.owner==='P').length,oneCampAfterExpansion:false,casts:0,kinds:[]};}
/** Fold committed events only. No RNG, simulation clocks or combat state are changed. */
export function observeReview(review:BattleReview|undefined,owners:Map<string,string|null>,events:readonly BattleEvent[]):void{
  if(!review)return;
  for(const e of events){
    if(e.id<=review.lastEventId)continue;review.lastEventId=e.id;
    if(e.type==='capture'&&e.targetId){owners.set(e.targetId,e.faction??null);const camps=[...owners.values()].filter(v=>v==='P').length;review.peakCamps=Math.max(review.peakCamps,camps);if(camps===1&&review.peakCamps>=2)review.oneCampAfterExpansion=true;}
    if(e.faction==='P'&&(e.type==='card'||e.type==='dispatch'&&e.reason==='march')&&ALL_ACTIVE_IDS.includes(e.reason as ActiveCardId)){
      review.casts++;const id=e.reason as ActiveCardId;if(!review.kinds.includes(id))review.kinds.push(id);
    }
  }
}
export function validReview(v:unknown):v is BattleReview{
  if(!v||typeof v!=='object'||Array.isArray(v))return false;const r=v as BattleReview;
  return r.version===1&&[r.lastEventId,r.peakCamps,r.casts].every(n=>Number.isSafeInteger(n)&&n>=0)&&r.peakCamps<=12&&typeof r.oneCampAfterExpansion==='boolean'&&(!r.oneCampAfterExpansion||r.peakCamps>=2)&&Array.isArray(r.kinds)&&r.kinds.length<=r.casts&&new Set(r.kinds).size===r.kinds.length&&r.kinds.every(k=>ALL_ACTIVE_IDS.includes(k));
}
export function highlightTags(r:BattleResult,review?:BattleReview):{title:string;detail:string}[]{
  const out:{title:string;detail:string}[]=[],p=r.stats.find(s=>s.faction==='P'),won=r.independentWinner==='P';if(!p)return out;
  if(won&&r.reason==='deadline'&&r.stats.some(s=>s.rank===2&&s.troops>p.troops&&s.camps<p.camps))out.push({title:'以弱胜强',detail:'兵少于第二名，凭占城数夺冠'});
  if(won&&review?.oneCampAfterExpansion)out.push({title:'百战余生',detail:'扩张后曾退至一城，最终翻盘'});
  if(won&&r.reason==='last-camp'&&r.atMs<180000)out.push({title:'闪电破局',detail:'三分钟内占尽对手城池'});
  if(review&&review.casts>=12&&review.kinds.length===6)out.push({title:'谋略大师',detail:`六策皆用，累计施策 ${review.casts} 次`});
  if(!out.length)out.push(won?{title:'独占鳌头',detail:'本局独立冠军'}:p.camps>0?{title:'寸土必争',detail:`终局坚守 ${p.camps} 城`}:{title:'战至最后',detail:`坚持 ${Math.floor(r.atMs/1000)} 秒`});
  return out.slice(0,2);
}
export function victoryReason(r:BattleResult):string{
  if(r.reason!=='deadline')return r.reason==='last-camp'?'夺冠原因：最后仍持有城池的一方获胜。':'本局我方末城失守；终局排名以战报为准。';
  const top=r.stats.filter(s=>s.rank===1),next=r.stats.filter(s=>s.rank!==1).sort((a,b)=>b.camps-a.camps||b.troops-a.troops)[0];
  if(top.length>1)return '城数、总兵力均相同：并列第一，无独立冠军。';
  const first=top[0];return first?`夺冠原因：${first.camps} 城${next&&first.camps===next.camps?`持平，凭 ${first.troops} 总兵力胜出`:'领先，兵力较少也可获胜'}。`:'先比占城数，再比总兵力。';
}
