import { ENGAGEMENT_V1, FEINT } from '../src/core/config.ts';
import { DECISIVE_START_MS } from '../src/core/pace.ts';
import type { Battle, BattleEvent } from '../src/core/types.ts';
import type { GameView } from '../src/render/game.ts';
import { VFX_LIMITS } from '../src/render/vfx-budget.ts';

// A01 presentation stress only. Draw the previous owners before injecting the simultaneous transfers.
export function prepareFxOverlap(b:Battle,draw:()=>void){
  const start=DECISIVE_START_MS;
  b.gameMs=start-1;
  const orders=b.factions.find(f=>f.id==='P')!.orders!;
  for(const id of orders.equipped)orders.readyAt[id]=start+5000;
  draw();
  b.gameMs=start;
  const [home,first,second,third,captured]=b.camps;
  captured!.owner='P';
  first!.feintUntil=second!.feintUntil=start+FEINT.durationMs;
  const events:BattleEvent[]=[];
  const emit=(event:Omit<BattleEvent,'atMs'|'id'|'faction'>)=>events.push({...event,id:events.length+1,atMs:start,faction:'P'});
  for(const city of [home!,captured!])emit({type:'capture',targetId:city.id,cooldownRefundMs:city===home?ENGAGEMENT_V1.captureCooldownMs:1000,
    orderRefunds:Object.fromEntries(orders.equipped.map(id=>[id,city===home?ENGAGEMENT_V1.captureCooldownMs:1000]))});
  for(let i=0;i<3;i++)emit({type:'card',targetId:home!.id,reason:'supply',amount:5});
  for(const city of [first!,second!])emit({type:'card',targetId:city.id,reason:'feint'});
  // Newer orders win ties. Two captures, one barrage and one fire reserve 11+11+7+3.
  for(let i=0;i<2;i++)emit({type:'card',sourceId:home!.id,targetId:third!.id,reason:'barrage'});

  return {start,events};
}

// Inspect slots outside timed draws. Delayed and expired particles do not count as live.
// Field effects have no persistent pool, so always charge the entire field allowance.
export function fxSnapshot(view:GameView,at:number){
  const fx=view as unknown as {
    particles:{active(at:number):number;pool:{life:number}[]};
    crossScreen:{shots:{at:number;life:number}[]};
    strategyFeedback:{pool:{active:boolean;at:number;life:number}[];refundPool:{active:boolean;at:number;life:number}[]};
    effects:unknown[];seenEffects:Set<string>;
  };
  const live=(p:{at:number;life:number})=>p.at<=at&&at<p.at+p.life;
  const impacts=fx.particles.active(at),shots=fx.crossScreen.shots,strategy=fx.strategyFeedback.pool,refundPool=fx.strategyFeedback.refundPool;
  const projectiles=shots.filter(live).length,orders=strategy.filter(p=>p.active&&live(p)).length;
  const refunds=refundPool.filter(p=>p.active&&live(p)).length;
  const fixed=impacts+projectiles+orders;
  return {impacts,projectiles,orders,refunds,fixed,upperBound:fixed+VFX_LIMITS.field,
    occupied:fx.particles.pool.some(p=>p.life>0)||shots.some(p=>p.life>0)||strategy.some(p=>p.active)||refundPool.some(p=>p.active),
    effects:fx.effects.length,seen:fx.seenEffects.size};
}
