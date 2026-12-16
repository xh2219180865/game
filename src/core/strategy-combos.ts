import {FEINT} from './config.ts';
import {distance,travelTime} from './geometry.ts';
import {roadId} from './maneuvers.ts';
import type {Army,Battle,BattleEvent,Camp,FactionId} from './types.ts';

export const COMBOS={
  raid:['奇袭破城','火攻未熄，急行夺城'],
  cutoff:['断援夺城','伏兵拖慢援军，抢先夺城'],
  firestorm:['火箭齐发','灼烧与箭雨都击中守军'],
  fortress:['固若金汤','驰援补兵，铁壁挡住攻势'],
  return:['回师救主','收兵回防，守住原城'],
  relief:['千里驰援','急行增援，守住城池'],
} as const;
export type ComboId=keyof typeof COMBOS;

// Suppression includes its start, while a burn at a boundary closes the preceding cast.
function playerFireAt(c:Camp,ms:number,burn=false):boolean{
  const from=c.playerFire?.[0];
  return from!==undefined&&(burn?from<ms&&ms<=from+FEINT.durationMs:from<=ms&&ms<from+FEINT.durationMs);
}

export function fireLoss(c:Camp,e:BattleEvent,kind:'burn'|'arrows'):void{
  if(!e.amount||!playerFireAt(c,e.atMs,kind==='burn'))return;
  const first=c.fireHit;
  if(!first)c.fireHit={kind,eventId:e.id};
  else if(first.kind!=='both'&&first.kind!==kind){
    first.kind='both';
    e.combo='firestorm';
  }
}

export function markThreats(b:Battle,c:Camp,key:'suppliedAgainst'|'rushedAgainst',eventId:number):void{
  for(const a of b.armies)if(a.targetId===c.id&&a.faction!=='P'&&a.remainingCount>0)a[key]=eventId;
}

function delayed(b:Battle,c:Camp,a:Army):boolean{
  if(a.targetId!==c.id||a.faction!==c.owner||!a.remainingCount||!a.maneuver||a.maneuver.returning||
    a.targetChanged||a.arrivalAtMs<=b.gameMs||a.departedAtMs+travelTime(a.from,a.to,a.speed)>b.gameMs)return false;
  // Speed already includes march, troop and pace bonuses. Decline ambiguous
  // roads and rounding-only delays at segment boundaries.
  const road=roadId(a.sourceId,a.targetId);
  let ours=false;
  for(const z of b.ambushes??[]){
    if(z.roadId!==road||z.faction===a.faction||z.untilMs<=a.departedAtMs)continue;
    if(z.faction!=='P')return false;
    ours=true;
  }
  return ours&&a.maneuver.segments.some(s=>s.atMs<b.gameMs&&
    s.untilMs-s.atMs>Math.ceil(distance(s.from,s.to)*1000/a.speed-1e-9));
}

/** Read the old flag and the still-live reinforcements before the capture clears effects. */
export function captureCombo(b:Battle,c:Camp,charged:boolean):ComboId|undefined{
  if(!c.owner||!b.strategyVersion)return;
  if(charged&&playerFireAt(c,b.gameMs))return 'raid';
  if(b.armies.some(a=>delayed(b,c,a)))return 'cutoff';
}

/** Each incoming army has one arrival event in the same order at the end of events. */
export function heldCity(b:Battle,c:Camp,incoming:Army[],attacker:FactionId|undefined,overflow:number,events:BattleEvent[]):void{
  const first=events.length-incoming.length;
  let rushed=0,rushEvent=0,receipt:BattleEvent|undefined;
  for(const [i,a] of incoming.entries()){
    const e=events[first+i]!;
    if(e.defenderLoss!==undefined)receipt=e;
    if(a.faction!=='P'||a.targetChanged)continue;
    if(a.maneuver?.returning)c.returnEvent=e.id;
    else if(a.charging){rushed+=a.remainingCount;rushEvent=e.id;}
  }
  // Overflow is applied after combat. Only retained troops can aid a later wave.
  if(rushed>overflow)markThreats(b,c,'rushedAgainst',rushEvent);
  if(!attacker||!receipt)return;
  if(receipt.rampartBlocked&&incoming.some(a=>a.faction===attacker&&a.suppliedAgainst))receipt.combo='fortress';
  else if(c.returnEvent)receipt.combo='return';
  else if(rushed||incoming.some(a=>a.faction===attacker&&a.rushedAgainst))receipt.combo='relief';
}
