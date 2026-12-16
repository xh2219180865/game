import { cloneBattle } from '../src/core/ai.ts';
import { aiConfig } from '../src/core/ai-config.ts';
import { advanceBattle, applyBattleAction } from '../src/core/battle.ts';
import { barrageLoss } from '../src/core/config.ts';
import { battleMap, connected } from '../src/core/maps.ts';
import { orderReady } from '../src/core/tactics.ts';
import type { ActionResult, BattleAction, Faction } from '../src/core/types.ts';
import type { Trial, TrialAction } from './empty-city-trial.ts';
import { activeBoat, BOATS } from './straw-boats.ts';

const base=(actor:Faction)=>({faction:actor.id,sequence:actor.lastActionSequence+1});

// Only visible threats count. Never consult the enemy's loadout, timers or next order.
export function defend(t:Trial,actor:Faction,plan:BattleAction|null,incomingOnly=false):TrialAction|null {
  const b=t.battle,id=actor.id,now=b.gameMs;
  const seal=(t.ready[id]??Infinity)<=now, boats=(t.boats.ready[id]??Infinity)<=now;
  if(!seal&&!boats)return null;
  // Save a city already under attack before trying to prevent the next attack.
  if(plan?.kind==='card'&&(plan.cardId==='supply'||plan.cardId==='rampart')||
    plan?.kind==='dispatch'&&b.camps.some(c=>c.id===plan.targetId&&c.owner===id))return null;
  let best:TrialAction|null=null,priority=-Infinity;
  for(const city of b.camps){
    if(city.owner!==id)continue;
    const nearby=b.camps.filter(c=>c.owner&&c.owner!==id&&connected(b,c.id,city.id));
    const incoming=b.armies.filter(a=>a.faction!==id&&a.targetId===city.id&&a.arrivalAtMs<=now+BOATS.durationMs)
      .reduce((n,a)=>n+a.remainingCount,0);
    const wave=Math.max(0,...nearby.filter(c=>!t.seals.some(s=>s.targetId===c.id)).map(c=>Math.floor(c.garrison/2)));
    const margin=city.garrison-incoming;
    // A seal cannot stop an existing column. Don't lock a viable counterattack inside.
    if(seal&&wave>0&&margin>=0&&wave>margin&&!t.seals.some(s=>s.targetId===city.id)&&
      !(plan?.kind==='dispatch'&&plan.sourceId===city.id)&&wave-margin>priority){
      best={...base(actor),kind:'card',cardId:'emptyCity',targetId:city.id};
      priority=wave-margin;
    }
    const loss=barrageLoss(b,city.garrison);
    // A merely possible shot should not displace an actual attack. With a
    // column on the road, prefer boats only if a shot could swing the defense.
    const exposed=incoming>0?margin>=0&&margin<=loss:!incomingOnly&&!plan&&wave+loss>=city.garrison;
    if(boats&&exposed&&loss>=2&&!activeBoat(t.boats,city.id,now)&&
      nearby.some(c=>c.garrison>0&&c.feintUntil<=now)&&loss-Math.abs(margin)>priority){
      best={...base(actor),kind:'card',cardId:'strawBoats',targetId:city.id};
      priority=loss-Math.abs(margin);
    }
  }
  return best;
}

// The native planner can propose a sealed road. Check real arrivals on the
// remaining roads instead of retrying that order or changing the map.
export function reroute(t:Trial,actor:Faction):BattleAction|null {
  const b=t.battle,id=actor.id,map=battleMap(b),policy=aiConfig(b);
  const march=orderReady(b,actor,'march')&&b.gameMs>=(policy?.attackMarchAt??0);
  let best:BattleAction|null=null,remaining=map.aiMargin-1;
  for(const from of b.camps){
    if(from.owner!==id||from.garrison<map.aiMinimum||t.seals.some(s=>s.targetId===from.id))continue;
    for(const to of b.camps){
      if(to.owner===id||!connected(b,from.id,to.id)||t.seals.some(s=>s.targetId===to.id))continue;
      const action={...base(actor),kind:'dispatch',sourceId:from.id,targetId:to.id,march} as const;
      const trial=cloneBattle(b);
      if(!applyBattleAction(trial,action).ok)continue;
      const at=trial.armies.at(-1)!.arrivalAtMs;
      if(b.deadlineMs!==null&&at>b.deadlineMs)continue;
      advanceBattle(trial,at);
      const end=trial.camps.find(c=>c.id===to.id)!;
      if(end.owner!==id||end.garrison<=remaining||trial.camps.find(c=>c.id===from.id)!.owner!==id)continue;
      const idle=cloneBattle(b);
      advanceBattle(idle,at);
      if(idle.camps.find(c=>c.id===to.id)!.owner===id)continue;
      best=action;
      remaining=end.garrison;
    }
  }
  return best;
}

// Use trial resolution for each shot so the shared conversion quota, capacity,
// clipped army losses and suppressed supporting cities are all respected.
export function counterBoats(t:Trial,actor:Faction,targetId:string,probe:(a:BattleAction)=>ActionResult):BattleAction|null {
  const b=t.battle;
  let best:BattleAction|null=null,damage=0;
  for(const city of b.camps){
    if(!city.owner||city.owner===actor.id)continue;
    const shot={...base(actor),kind:'card',cardId:'barrage',targetId:city.id} as const;
    const result=probe(shot);
    if(!result.ok)continue;
    let net=0;
    for(const e of result.events){
      if(e.type==='army-loss'||e.type==='garrison-loss')net+=e.amount??0;
      if(e.type==='garrison-change'&&e.reason==='strawBoats')net-=e.amount??0;
    }
    if(net>damage||net===damage&&net>0&&city.id===targetId){best=shot;damage=net;}
  }
  return best;
}
