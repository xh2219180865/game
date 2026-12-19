import { applyBattleAction, factionOf } from '../src/core/battle.ts';
import { barrageLoss, campCapacity, mobilizeCapacity } from '../src/core/config.ts';
import type { Profile } from '../src/core/progress.ts';
import type { ActionResult, Battle, BattleAction, Faction, FactionId, Tier } from '../src/core/types.ts';

export const BOATS={completed:6,durationMs:6000,cooldownMs:35000,limit:6} as const;
export const boatRules=`布置后 ${BOATS.durationMs/1000} 秒内，守军箭雨损失减半，抵消数向下取整。按抵消数补兵，最多 ${BOATS.limit} 兵，满营即止。冷却 ${BOATS.cooldownMs/1000} 秒。`;
export function boatsUnlocked(p:Pick<Profile,'formalCompleted'>){
  return Number.isSafeInteger(p.formalCompleted)&&p.formalCompleted>=BOATS.completed;
}

interface Hit {
  id:number; atMs:number; before:number; tier:Tier;
  blocked:number; deaths:number; converted:number;
}
interface Deployment {
  id:number; faction:FactionId; targetId:string; atMs:number; capturedAt?:number; hits:Hit[];
}
export interface Boats {
  ready:Partial<Record<FactionId,number>>;
  casts:Deployment[];
}
const expires=(d:Deployment)=>d.atMs+BOATS.durationMs;
export const activeBoat=(boats:Boats,targetId:string,now:number)=>boats.casts.find(d=>
  d.targetId===targetId&&d.atMs<=now&&now<(d.capturedAt??expires(d)));
export const quota=(d:Deployment)=>BOATS.limit-d.hits.reduce((n,h)=>n+h.converted,0);
export function boatStats(boats:Boats,now:number,faction:FactionId='P'){
  const casts=boats.casts.filter(d=>d.faction===faction);
  const hits=casts.flatMap(d=>d.hits);
  const unused=casts.filter(d=>!d.hits.length&&(d.capturedAt!==undefined||expires(d)<=now)).length;
  let blocked=0,deaths=0,converted=0;
  for(const h of hits){blocked+=h.blocked;deaths+=h.deaths;converted+=h.converted;}
  return {casts:casts.length,unused,blocked,deaths,converted,net:deaths-converted};
}

export function deploy(b:Battle,boats:Boats,actor:Faction,targetId:string,sequence:number):ActionResult {
  const faction=actor.id,atMs=b.gameMs;
  if(b.camps.find(c=>c.id===targetId)?.owner!==faction)return {ok:false,reason:'请选择己城',events:[]};
  if(activeBoat(boats,targetId,atMs))return {ok:false,reason:'草船已布置',events:[]};
  if((boats.ready[faction]??Infinity)>atMs)return {ok:false,reason:'草船借箭正在冷却',events:[]};
  actor.lastActionSequence=sequence;
  boats.ready[faction]=atMs+BOATS.cooldownMs;
  const id=b.nextEventId++;
  boats.casts.push({id,faction,targetId,atMs,hits:[]});
  return {ok:true,events:[{id,atMs,type:'card',reason:'strawBoats',targetId,faction}]};
}

function split(loss:number,before:number,capacity:number,left:number){
  const blocked=Math.floor(loss/2),deaths=loss-blocked;
  const converted=Math.min(blocked,Math.max(0,capacity-(before-deaths)),left);
  return {blocked,deaths,converted};
}

// Native resolution owns range, targeting, cooldowns, army casualties and combos.
// Positive city damage stays positive. Only adjust the city amounts and attacker's kill count.
export function barrage(b:Battle,boats:Boats,a:BattleAction):ActionResult {
  const result=applyBattleAction(b,a);
  const d=activeBoat(boats,a.targetId,b.gameMs);
  const loss=result.events.find(e=>e.type==='garrison-loss');
  if(!result.ok||!d||!loss?.amount)return result;
  const city=b.camps.find(c=>c.id===a.targetId)!;
  const before=city.garrison+loss.amount;
  const hit=split(loss.amount,before,campCapacity(city,factionOf(b,city.owner)),quota(d));
  const card=result.events.find(e=>e.type==='card')!;
  d.hits.push({id:card.id,atMs:b.gameMs,before,tier:city.tier,...hit});
  city.garrison=before-hit.deaths+hit.converted;
  loss.amount=card.amount=hit.deaths;
  if(a.faction==='P'&&b.strategyStats)b.strategyStats.barrage-=hit.blocked;
  if(hit.converted)result.events.push({id:b.nextEventId++,atMs:b.gameMs,type:'garrison-change',
    targetId:a.targetId,faction:d.faction,amount:hit.converted,reason:'strawBoats'});
  return result;
}

export function validateBoats(b:Battle,boats:Boats,completed:number){
  function invalid():never {throw new Error('草船试验记录异常');}
  const time=(n:number)=>Number.isSafeInteger(n)&&n>=0&&n<=b.gameMs;
  if(!boats||!boats.ready||typeof boats.ready!=='object'||Array.isArray(boats.ready)||!Array.isArray(boats.casts))invalid();
  const ids=new Set<number>();
  function checkId(id:number){
    if(!Number.isSafeInteger(id)||id<1||id>=b.nextEventId||ids.has(id))invalid();
    ids.add(id);
  }
  const active=new Set<string>();
  let previous=0;
  for(const d of boats.casts){
    checkId(d.id);
    const city=b.camps.find(c=>c.id===d.targetId);
    if(!city||d.id<=previous||!time(d.atMs)||!Object.hasOwn(boats.ready,d.faction)||!Array.isArray(d.hits))invalid();
    previous=d.id;
    if(d.capturedAt!==undefined){
      if(!time(d.capturedAt)||d.capturedAt<d.atMs||d.capturedAt>=expires(d))invalid();
    }else if(expires(d)>b.gameMs){
      if(active.has(d.targetId)||city.owner!==d.faction)invalid();
      active.add(d.targetId);
    }
    let left:number=BOATS.limit,lastId=d.id,lastMs=d.atMs;
    for(const h of d.hits){
      checkId(h.id);
      const capacity=campCapacity(h);
      if(h.id<=lastId||!time(h.atMs)||h.atMs<lastMs||h.atMs>=(d.capturedAt??expires(d))||
        ![1,2,3].includes(h.tier)||!Number.isSafeInteger(h.before)||h.before<1||h.before>mobilizeCapacity(capacity))invalid();
      const base=barrageLoss(b,h.before);
      const ok=[base,Math.min(h.before,base+4)].some(dmg=>{
        const expected=split(dmg,h.before,capacity,left);
        return h.blocked===expected.blocked&&h.deaths===expected.deaths&&h.converted===expected.converted;
      });
      if(!ok)invalid();
      left-=h.converted;lastId=h.id;lastMs=h.atMs;
    }
  }
  for(const [id,ready] of Object.entries(boats.ready)){
    if(id!=='P'&&id!=='E1'||id==='P'&&!boatsUnlocked({formalCompleted:completed}))invalid();
    const f=factionOf(b,id)!;
    const casts=boats.casts.filter(d=>d.faction===id),last=casts.at(-1);
    const slot=id==='P'?'recall':'supply';
    if(f.orders!.readyAt[slot]||id==='P'&&b.maneuverUses?.recall||casts.length>f.lastActionSequence||
      !Number.isSafeInteger(ready)||(last?ready<=last.atMs||ready>last.atMs+BOATS.cooldownMs:ready!==0))invalid();
  }
}
