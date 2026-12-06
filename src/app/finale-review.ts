import type {Battle} from '../core/types.ts';
import {battleStats} from '../core/battle.ts';

/** Session-only presentation evidence. Missing history after a reload is never invented. */
export class FinaleReview {
  matchId:string|null=null;
  reversed=false;
  private trailing=false;
  reset():void{this.matchId=null;this.trailing=false;this.reversed=false;}
  observe(b:Battle):void{
    if(this.matchId!==b.id){this.reset();this.matchId=b.id;}
    if(b.deadlineMs===null||b.gameMs<b.deadlineMs-10000||b.gameMs>b.deadlineMs)return;
    const stats=battleStats(b),own=stats.find(s=>s.faction==='P');if(!own||own.camps===0)return;
    const rivals=stats.filter(s=>s.faction!=='P'&&s.camps>0);
    const ahead=rivals.some(s=>s.camps>own.camps||s.camps===own.camps&&s.troops>own.troops);
    const leading=rivals.every(s=>own.camps>s.camps||own.camps===s.camps&&own.troops>s.troops);
    if(ahead){this.trailing=true;this.reversed=false;}
    else if(leading&&this.trailing)this.reversed=true;
  }
}
