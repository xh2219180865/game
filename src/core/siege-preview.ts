import { cloneBattle, publicSnapshot } from './ai.ts';
import { advanceBattle, applyBattleAction, factionOf } from './battle.ts';
import type { Battle, BattleEvent } from './types.ts';

export type SiegeEstimate = {
  result:'优势'|'险胜'|'相抵'|'不足'|'未抵达'|'援防'|'遭拦截';
  hit?: NonNullable<BattleEvent['siege']>;
  waves:number;
};

/** Replay visible orders only. No AI decisions, hidden traps or changes to the live battle. */
export function forecastSiege(live:Battle,sourceIds:readonly string[],targetId:string,march:boolean,
  route:{directOnly:boolean;viaId?:string}):SiegeEstimate|null {
  const b=cloneBattle(publicSnapshot(live,'P'));
  const target=b.camps.find(c=>c.id===targetId);
  const friendly=()=>target?.owner==='P';
  if(!target||friendly()||!sourceIds.length)return null;
  const player=factionOf(b,'P')!,pending=new Set<string>();
  for(const [i,sourceId] of sourceIds.entries()){
    const order=applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:player.lastActionSequence+1,
      sourceId,targetId,march:i===0&&march,directOnly:i>0||route.directOnly,viaId:i===0?route.viaId:undefined});
    if(!order.ok)return null;
    pending.add(b.armies[b.armies.length-1]!.id);
  }
  // A road change preserves the army ID. Follow new legs and visible oil delays.
  let hit:SiegeEstimate['hit'],waves=0,arrived=false;
  while(b.status==='running'){
    let next=Infinity;
    for(const a of b.armies)if(pending.has(a.id))next=Math.min(next,a.arrivalAtMs);
    if(!Number.isFinite(next)||next<=b.gameMs)break;
    const events=advanceBattle(b,next);
    const wave=events.find(e=>e.targetId===targetId&&e.arrivalArmyId&&pending.has(e.arrivalArmyId));
    if(!wave)continue;
    arrived=true;
    if(wave.reason==='friendly')continue;
    waves++;
    hit=events.find(e=>e.atMs===wave.atMs&&e.targetId===targetId&&e.faction==='P'&&e.siege)?.siege;
    if(friendly())break;
  }
  if(!hit)return {result:!arrived?'未抵达':friendly()?'援防':'遭拦截',waves};
  const {damage,defenders}=hit;
  const result=damage<defenders?'不足':damage===defenders?'相抵':damage>=defenders*1.2?'优势':'险胜';
  return {result,hit,waves};
}
