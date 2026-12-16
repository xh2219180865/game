import type {Battle} from '../core/types.ts';
import {battleStats} from '../core/battle.ts';
import {HIGHLIGHT_RULES,type BattleReview} from '../core/battle-review.ts';

/** Save both observations with the match so a pause cannot erase a late comeback. */
export function observeFinale(b:Battle,review:BattleReview|undefined):void{
  if(!review)return;
  if(b.deadlineMs===null||b.gameMs<b.deadlineMs-HIGHLIGHT_RULES.finaleMs||b.gameMs>b.deadlineMs)return;
  const stats=battleStats(b),own=stats.find(s=>s.faction==='P');if(!own||own.camps===0)return;
  const rivals=stats.filter(s=>s.faction!=='P'&&s.camps>0);
  const ahead=rivals.some(s=>s.camps>own.camps||s.camps===own.camps&&s.troops>own.troops);
  const leading=rivals.every(s=>own.camps>s.camps||own.camps===s.camps&&own.troops>s.troops);
  if(ahead){review.trailing=true;review.reversed=false;}
  else if(leading&&review.trailing)review.reversed=true;
}
