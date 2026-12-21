import {AMBUSH,FEINT,MOBILIZE,RAMPART} from './config.ts';
import {distance,travelTime} from './geometry.ts';
import {roadEndpoints,roadId} from './maneuvers.ts';
import type {ActiveCardId,Army,Battle,BattleEvent,Camp,FactionId} from './types.ts';

export const COMBO_WINDOW_MS = 6000;
export const COMBO_RULES = {
  firestorm: { extraDamage: 4, extendMs: 2000 },
  raid: { extraCharge: 4 },
  fortress: { extraTroops: 4, extendMs: 2000, backlash: 2 },
  muster: { extraTroops: 5, extendMs: 2000 },
  cutoff: { extraDamage: 4 },
  return: { refundMs: 4000, extendMs: 2000 },
  mutiny: { extraPercent: 8, extraMax: 2, windowMs: 3500 },
  sweeping: { extraTroops: 5, refundMs: 4000 },
  ruin: { extraDamage: 5 },
  bulwark: { extraTroops: 4, extendMs: 2000 },
  flank: { extraCharge: 4 },
  pierce: { extraCharge: 3 },
} as const;

export const COMBOS={
  firestorm:['火矢焚天',`火攻接箭雨，额外穿透伤 ${COMBO_RULES.firestorm.extraDamage} 兵并延长火势 ${COMBO_RULES.firestorm.extendMs/1000} 秒`],
  raid:['烈焰奇袭',`火攻接急行，趁火急行突击敌城额外 +${COMBO_RULES.raid.extraCharge} 伤`],
  fortress:['金城汤池',`驰援接铁壁，再补 ${COMBO_RULES.fortress.extraTroops} 兵并延长护盾 ${COMBO_RULES.fortress.extendMs/1000} 秒`],
  muster:['百万雄师',`征兵接驰援，瞬间爆兵 +${COMBO_RULES.muster.extraTroops}（可短时超容）`],
  cutoff:['伏矢齐发',`伏兵接箭雨，伏箭齐射重创过路敌军 +${COMBO_RULES.cutoff.extraDamage} 伤`],
  return:['神兵天降',`急行接收兵，极速回防并返还 ${COMBO_RULES.return.refundMs/1000} 秒冷却`],
  mutiny:['四面楚歌',`伏兵${COMBO_RULES.mutiny.windowMs/1000}秒内接倒戈，策反比例 +${COMBO_RULES.mutiny.extraPercent}%（上限 +${COMBO_RULES.mutiny.extraMax} 兵）`],
  sweeping:['势如破竹',`招降接急行，急行破城额外收编 +${COMBO_RULES.sweeping.extraTroops} 兵并返还 ${COMBO_RULES.sweeping.refundMs/1000} 秒冷却`],
  ruin:['城毁人亡',`拆城接箭雨，对残垣敌城追加 +${COMBO_RULES.ruin.extraDamage} 穿透伤害`],
  bulwark:['稳如泰山',`铁壁与收兵联动，额外 +${COMBO_RULES.bulwark.extraTroops} 守军并延长护盾 ${COMBO_RULES.bulwark.extendMs/1000} 秒`],
  flank:['趁虚而入',`伏兵接急行，沿伏击路急行突袭敌城额外 +${COMBO_RULES.flank.extraCharge} 伤`],
  pierce:['破阵斩将',`箭雨接急行，急行攻打刚遭箭雨的敌城无视铁卫/木垒减伤并 +${COMBO_RULES.pierce.extraCharge} 伤`],
  relief:['千里驰援','急行增援，守住城池'],
} as const;
export type ComboId=keyof typeof COMBOS;

export const COMBO_RECIPES: readonly { id: Exclude<ComboId,'relief'>; first: ActiveCardId; second: ActiveCardId; name: string; detail: string }[] = [
  { id: 'firestorm', first: 'feint', second: 'barrage', name: COMBOS.firestorm[0], detail: COMBOS.firestorm[1] },
  { id: 'raid', first: 'feint', second: 'march', name: COMBOS.raid[0], detail: COMBOS.raid[1] },
  { id: 'fortress', first: 'supply', second: 'rampart', name: COMBOS.fortress[0], detail: COMBOS.fortress[1] },
  { id: 'muster', first: 'mobilize', second: 'supply', name: COMBOS.muster[0], detail: COMBOS.muster[1] },
  { id: 'cutoff', first: 'ambush', second: 'barrage', name: COMBOS.cutoff[0], detail: COMBOS.cutoff[1] },
  { id: 'return', first: 'march', second: 'recall', name: COMBOS.return[0], detail: COMBOS.return[1] },
  { id: 'mutiny', first: 'ambush', second: 'defection', name: COMBOS.mutiny[0], detail: COMBOS.mutiny[1] },
  { id: 'sweeping', first: 'surrender', second: 'march', name: COMBOS.sweeping[0], detail: COMBOS.sweeping[1] },
  { id: 'ruin', first: 'breach', second: 'barrage', name: COMBOS.ruin[0], detail: COMBOS.ruin[1] },
  { id: 'bulwark', first: 'rampart', second: 'recall', name: COMBOS.bulwark[0], detail: COMBOS.bulwark[1] },
  { id: 'flank', first: 'ambush', second: 'march', name: COMBOS.flank[0], detail: COMBOS.flank[1] },
  { id: 'pierce', first: 'barrage', second: 'march', name: COMBOS.pierce[0], detail: COMBOS.pierce[1] },
];

/** Read-only live hints for glowing combo cards and camp countdown rings. */
export function activeComboHints(b:Battle){
  const equipped=b.factions.find(f=>f.id==='P')?.orders?.equipped;
  const cards=new Map<ActiveCardId,{combo:ComboId;untilMs:number}>();
  const targets=new Map<string,{untilMs:number;durationMs:number;combo:ComboId}>();
  const now=b.gameMs;
  const hint=(card:ActiveCardId,combo:ComboId,start:number,end:number,id?:string,windowMs=COMBO_WINDOW_MS)=>{
    const untilMs=Math.min(start+windowMs,end);
    if(!equipped?.includes(card)||start>now||untilMs<=now)return;
    if((cards.get(card)?.untilMs??0)<untilMs)cards.set(card,{combo,untilMs});
    if(id&&!targets.has(id))targets.set(id,{combo,untilMs,durationMs:windowMs});
  };
  for(const c of b.camps){
    const fire=c.playerFire?.[0];
    if(c.owner&&c.owner!=='P'&&fire!==undefined){
      hint('barrage','firestorm',fire,c.feintUntil,c.id);
      hint('march','raid',fire,c.feintUntil,c.id,FEINT.durationMs);
    }
    if(c.owner&&c.owner!=='P'){
      if(c.surrenderFaction==='P'&&(c.surrenderUntil??0)>now){
        hint('march','sweeping',now,c.surrenderUntil!,c.id);
      }
      if(c.comboTag?.card==='breach'){
        hint('barrage','ruin',c.comboTag.atMs,c.comboTag.atMs+COMBO_WINDOW_MS,c.id);
      }
      if((c.barrageUntil??0)>now){
        hint('march','pierce',c.barrageUntil!-COMBO_WINDOW_MS,c.barrageUntil!,c.id);
      }
    }
    if(c.owner!=='P')continue;
    const wall=c.rampartUntil??0;
    if(c.comboTag?.card==='supply'){
      if(wall<=now&&c.feintUntil<=now)hint('rampart','fortress',c.comboTag.atMs,Infinity,c.id);
      if(c.mobilizeUntil<=now&&c.feintUntil<=now)hint('mobilize','muster',c.comboTag.atMs,Infinity,c.id);
    }
    if(wall>now){
      hint('supply','fortress',wall-RAMPART.durationMs,wall,c.id);
      if(b.armies.some(a=>a.faction==='P'&&!a.maneuver?.returning&&a.sourceId===c.id&&a.remainingCount>0)){
        hint('recall','bulwark',wall-RAMPART.durationMs,wall,c.id,RAMPART.durationMs);
      }
    }else if(c.feintUntil<=now&&((c.recallUntil??0)>now||b.armies.some(a=>a.faction==='P'&&a.maneuver?.returning&&a.targetId===c.id&&a.remainingCount>0))){
      hint('rampart','bulwark',now,Math.max(c.recallUntil??0,now+COMBO_WINDOW_MS),c.id);
    }
    if(c.mobilizeUntil>now)hint('supply','muster',c.mobilizeUntil-MOBILIZE.durationMs,c.mobilizeUntil,c.id);
  }
  for(const z of b.ambushes??[])if(z.faction==='P'&&z.untilMs>now){
    const start=z.untilMs-AMBUSH.durationMs;
    for(const id of roadEndpoints(b,z.roadId)??[]){
      const camp=b.camps.find(c=>c.id===id);
      if(camp?.owner&&camp.owner!=='P'){
        hint('barrage','cutoff',start,z.untilMs,id);
        hint('march','flank',start,z.untilMs,id);
      }
    }
    if(b.armies.some(a=>a.faction!=='P'&&a.remainingCount>0&&roadId(a.sourceId,a.targetId)===z.roadId)){
      hint('defection','mutiny',start,z.untilMs,undefined,COMBO_RULES.mutiny.windowMs);
    }
  }
  for(const a of b.armies)if(a.faction==='P'&&a.charging&&!a.maneuver?.returning&&a.remainingCount>0)
    hint('recall','return',a.departedAtMs,a.arrivalAtMs);
  return {cards,targets};
}

// Suppression includes its start, while a burn at a boundary closes the preceding cast.
export function playerFireAt(c:Camp,ms:number,burn=false):boolean{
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
