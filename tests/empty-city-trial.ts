import { activeBoat, barrage, boatsUnlocked, deploy, validateBoats, type Boats } from './straw-boats.ts';
import { validateBattle } from '../src/app/validation.ts';
import { chooseAiAction, cloneBattle } from '../src/core/ai.ts';
import { counterBoats, defend, reroute } from './trial-ai.ts';
import { AI_CONFIG, aiInterval } from '../src/core/ai-config.ts';
import { advanceBattle, applyBattleAction, createBattle, factionOf } from '../src/core/battle.ts';
import { weaponInterval } from '../src/core/city-abilities.ts';
import { ENGAGEMENT_V1, NEUTRAL_REFUND_MS } from '../src/core/config.ts';
import type { Profile } from '../src/core/progress.ts';
import type { ActionResult, Battle, BattleAction, BattleEvent, FactionId } from '../src/core/types.ts';

export const EMPTY_CITY = { completed:4, durationMs:5000, cooldownMs:35000 } as const;
export const description = `持续 ${EMPTY_CITY.durationMs/1000} 秒，本城不能出兵，敌军不能新派兵来攻。在途部队、来援、收兵、火攻和箭雨照常。冷却 ${EMPTY_CITY.cooldownMs/1000} 秒。`;
export function unlocked(p:Pick<Profile,'formalCompleted'>) {
  return Number.isSafeInteger(p.formalCompleted) && p.formalCompleted>=EMPTY_CITY.completed;
}

type TrialCard<Id> = {kind:'card';cardId:Id;targetId:string;faction:FactionId;sequence:number};
export type TrialAction = BattleAction | TrialCard<'emptyCity'> | TrialCard<'strawBoats'>;
interface Seal { faction:FactionId; targetId:string; until:number }
export interface Trial {
  battle:Battle;
  completed:number;
  ready:Partial<Record<FactionId,number>>;
  seals:Seal[];
  boats:Boats;
}
export const front='A01-N4', home='A01-P1', enemy='A01-E1';

// Fixed duel within the full map. Orders and progress in the live game stay untouched.
// The optional enemy copy lets a human test the other direction, including relay targets.
export function createTrial(completed:number,equip=false,enemyCopy=false):Trial {
  if(!Number.isSafeInteger(completed)||completed<0||equip&&!unlocked({formalCompleted:completed}))throw new RangeError('空城尚未解锁');
  const battle=createBattle('A01',{id:'empty-city-trial',topology:{version:4,template:'radial',seed:101},
    // Pin the scripted duel to its original 8 s opening.
    pace:{version:1,durationMs:180000},ai:{version:2,difficulty:'normal'},
    strategyLoadout:['mobilize','march','recall','feint','barrage','rampart']});
  battle.factions.filter(f=>f.id!=='P').forEach((f,i)=>{f.nextAiAtMs=AI_CONFIG.normal.firstAt+i*AI_CONFIG.normal.stagger;});
  const outpost=battle.camps.find(c=>c.id===front)!;
  Object.assign(outpost,{owner:'P',nextShotAtMs:weaponInterval('stone',outpost.tier)});
  return {battle,completed,ready:{...(equip?{P:0}:{}),...(enemyCopy?{E1:0}:{})},seals:[],boats:{ready:{},casts:[]}};
}

// Only the trial swaps slots. Both candidates can be equipped independently.
export function equipBoats(t:Trial,id:'P'|'E1'='P'){
  if(t.battle.gameMs||t.battle.factions.some(f=>f.lastActionSequence)||id==='P'&&!boatsUnlocked({formalCompleted:t.completed}))
    throw new RangeError('草船未解锁或战局已开始');
  t.boats.ready[id]=0;
}
export function deck(t:Trial,id:FactionId) {
  return factionOf(t.battle,id)?.orders?.equipped.map(card=>
    card==='mobilize'&&t.ready[id]!==undefined?'emptyCity':
    card===(id==='P'?'recall':'supply')&&t.boats.ready[id]!==undefined?'strawBoats':card)??[];
}
function blocked(t:Trial,id:FactionId,source:string,target:string) {
  for(const seal of t.seals){
    if(seal.targetId===source)return '疑兵守城，本城暂不能出兵';
    if(seal.targetId===target&&id!==seal.faction)return '目标有疑兵，暂不能进攻';
  }
  return '';
}
const reject=(reason:string):ActionResult=>({ok:false,reason,events:[]});
export function act(t:Trial,a:TrialAction):ActionResult {
  const b=t.battle,actor=factionOf(b,a.faction);
  if(b.status!=='running'||!actor||actor.eliminated)return reject('当前不能行动');
  if(!Number.isSafeInteger(a.sequence)||a.sequence<=actor.lastActionSequence)return reject('重复或无效操作');
  if(a.kind==='dispatch'){
    const reason=blocked(t,a.faction,a.sourceId,a.targetId);
    if(reason)return reject(reason);
  }
  if(a.kind==='card'&&!deck(t,a.faction).includes(a.cardId))return reject('策略未上阵');
  if(a.kind==='card'&&a.cardId==='strawBoats')return deploy(b,t.boats,actor,a.targetId,a.sequence);
  if(a.kind==='card'&&a.cardId==='barrage')return barrage(b,t.boats,a);
  if(a.kind!=='card'||a.cardId!=='emptyCity')return applyBattleAction(b,a);
  if(b.camps.find(c=>c.id===a.targetId)?.owner!==a.faction)return reject('请选择己城');
  if(t.seals.some(s=>s.targetId===a.targetId))return reject('疑兵仍在守城');
  if(t.ready[a.faction]!>b.gameMs)return reject('空城疑兵正在冷却');
  actor.lastActionSequence=a.sequence;
  t.ready[a.faction]=b.gameMs+EMPTY_CITY.cooldownMs;
  t.seals.push({targetId:a.targetId,faction:a.faction,until:b.gameMs+EMPTY_CITY.durationMs});
  return {ok:true,events:[{id:b.nextEventId++,atMs:b.gameMs,type:'card',reason:a.cardId,targetId:a.targetId,faction:a.faction}]};
}
export function preview(t:Trial,a:TrialAction) {
  return act(structuredClone(t),a);
}
// Audit controls stay outside the saved trial and never change the default opponent.
interface AuditOptions {
  withholdDefense?:FactionId;
  incomingOnly?:boolean;
  onBlocked?:(side:'source'|'target',actor:FactionId,atMs:number)=>void;
}
export function aiOrder(t:Trial,id:FactionId,audit?:AuditOptions):TrialAction|null {
  const snapshot=cloneBattle(t.battle),actor=factionOf(snapshot,id);
  if(!actor?.orders||actor.eliminated||snapshot.status!=='running'||snapshot.awaitingFirstDispatch)return null;
  const equipped=deck(t,id);
  actor.orders.equipped=actor.orders.equipped.filter(card=>equipped.includes(card));
  let a:TrialAction|null=chooseAiAction(snapshot,id);
  if(a?.kind==='card'&&a.cardId==='barrage'&&activeBoat(t.boats,a.targetId,snapshot.gameMs)){
    a=counterBoats(t,actor,a.targetId,order=>preview(t,order));
    if(!a){
      // Keep the arrows for a later decision, without skipping this turn's other options.
      actor.orders.equipped=actor.orders.equipped.filter(card=>card!=='barrage');
      a=chooseAiAction(snapshot,id);
    }
  }
  if(a?.kind==='dispatch'&&blocked(t,id,a.sourceId,a.targetId)){
    const source=a.sourceId;
    audit?.onBlocked?.(t.seals.some(s=>s.targetId===source)?'source':'target',id,snapshot.gameMs);
    a=reroute(t,actor);
  }
  const defense=audit?.withholdDefense===id?null:defend(t,actor,a,audit?.incomingOnly);
  if(defense&&preview(t,defense).ok)return defense;
  return a&&preview(t,a).ok?a:null;
}

function resolve(t:Trial,at:number) {
  const owners=new Map(t.battle.camps.map(c=>[c.id,c.owner]));
  const events=advanceBattle(t.battle,at);
  for(const e of events){
    if(e.type!=='capture'||!e.faction)continue;
    t.seals=t.seals.filter(s=>s.targetId!==e.targetId);
    // No weekly passives in this fixture. Capturing either kind of city refunds all slots.
    const refund=owners.get(e.targetId!)===null?NEUTRAL_REFUND_MS:ENGAGEMENT_V1.captureCooldownMs;
    owners.set(e.targetId!,e.faction);
    const d=activeBoat(t.boats,e.targetId!,e.atMs);
    if(d)d.capturedAt=e.atMs;
    for(const slots of [t.ready,t.boats.ready]){
      const ready=slots[e.faction];
      if(ready!==undefined&&ready>e.atMs)slots[e.faction]=Math.max(e.atMs,ready-refund);
    }
  }
  t.seals=t.seals.filter(s=>s.until>t.battle.gameMs);
  return events;
}

export function advance(t:Trial,to:number,audit?:AuditOptions) {
  const b=t.battle,events:BattleEvent[]=[];
  if(!Number.isSafeInteger(to)||to<b.gameMs)throw new RangeError('无效时刻');
  while(b.gameMs<to&&b.status==='running'){
    const computers=b.factions.filter(f=>f.id!=='P'&&!f.eliminated);
    const relays=b.armies.filter(a=>a.relayTargetId);
    const next=Math.min(to,...computers.map(f=>f.nextAiAtMs),...relays.map(a=>a.arrivalAtMs));
    if(t.seals.length&&relays.some(a=>a.arrivalAtMs===next)){
      // Resolve simultaneous captures and expiry on a disposable copy. The native engine
      // then executes all surviving second legs in its own order, exactly once.
      const probe=structuredClone(t);
      for(const a of probe.battle.armies)delete a.relayTargetId;
      resolve(probe,next);
      for(const a of relays)if(a.arrivalAtMs===next&&blocked(probe,a.faction,a.targetId,a.relayTargetId!))delete a.relayTargetId;
    }
    events.push(...resolve(t,next));
    if(b.status!=='running')break;
    const due=computers.filter(f=>!f.eliminated&&f.nextAiAtMs===next);
    const actions=due.map(f=>aiOrder(t,f.id,audit));
    for(const f of due)f.nextAiAtMs+=aiInterval(b);
    for(const a of actions)if(a)events.push(...act(t,a).events);
  }
  return events;
}

export function restore(raw:string):Trial {
  const t:Trial=JSON.parse(raw);
  validateBattle(t.battle);
  const b=t.battle;
  if(b.id!=='empty-city-trial'||!Number.isSafeInteger(t.completed)||t.completed<0||
    !t.ready||typeof t.ready!=='object'||Array.isArray(t.ready)||!Array.isArray(t.seals))throw new Error('试验档异常');
  validateBoats(b,t.boats,t.completed);
  const expected=createTrial(t.completed,t.ready.P!==undefined,t.ready.E1!==undefined);
  if(b.mapId!==expected.battle.mapId||b.topology?.version!==expected.battle.topology?.version||
    b.topology?.seed!==expected.battle.topology?.seed||b.pace?.durationMs!==expected.battle.pace?.durationMs||
    b.ai?.version!==expected.battle.ai?.version||b.ai?.difficulty!==expected.battle.ai?.difficulty)throw new Error('试验地图或赛制异常');
  for(const f of b.factions){
    const orders=f.orders!;
    if(Object.values(f.passives).some(n=>n!==0)||JSON.stringify(orders.equipped)!==JSON.stringify(factionOf(expected.battle,f.id)?.orders?.equipped)||
      t.ready[f.id]!==undefined&&(orders.readyAt.mobilize!==0||f.id==='P'&&b.maneuverUses?.mobilize))throw new Error('试验卡槽异常');
  }
  for(const [key,ready] of Object.entries(t.ready)){
    if(!['P','E1'].includes(key)||!Number.isSafeInteger(ready)||ready<0||ready>b.gameMs+EMPTY_CITY.cooldownMs)throw new Error('空城冷却异常');
  }
  const seen=new Set<string>();
  for(const s of t.seals){
    const ready=t.ready[s.faction];
    if(!ready||seen.has(s.targetId)||b.camps.find(c=>c.id===s.targetId)?.owner!==s.faction||
      !Number.isSafeInteger(s.until)||s.until<=b.gameMs||s.until>b.gameMs+EMPTY_CITY.durationMs||
      ready>s.until-EMPTY_CITY.durationMs+EMPTY_CITY.cooldownMs||!factionOf(b,s.faction)?.lastActionSequence)throw new Error('空城状态异常');
    seen.add(s.targetId);
  }
  return t;
}
