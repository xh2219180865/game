import {battlefield,generateTopology,sideCount,TEMPLATE_MAPS} from '../src/core/topology.ts';
import {matchedField} from '../src/core/conquest.ts';
import { createBattle, applyBattleAction, battleStats, factionOf } from '../src/core/battle.ts';
import { advanceSimulation, chooseAiAction } from '../src/core/ai.ts';

// Observation limit only. A game that is still running has no outcome.
const fields=[2,3,4].flatMap(n=>[11,22,33].map(seed=>battlefield(n,seed)));
const limitMs=600000;
const cases=[];
for(const topology of fields)for(const player of ['idle','ai-every-5s','ai-every-2s']){
  const id=TEMPLATE_MAPS[topology.template];
  const start=player==='ai-every-2s'?2000:8000,interval=player==='ai-every-2s'?2000:5000;
  const b=createBattle(id,{id:`audit:${id}:${player}`,topology});
  const captures=Object.fromEntries(b.factions.map(f=>[f.id,0])),tiers=new Map(b.camps.map(c=>[c.id,c.tier]));
  let firstCapture=null,secondCapture=null,firstThirdUpgrade=null,firstOwnedThird=null,firstHundred=null,at60=null,at120=null;
  for(let at=250;at<=limitMs&&b.status==='running';at+=250){
    const events=advanceSimulation(b,at);
    for(const e of events){
      if(e.type==='upgrade'){const tier=(tiers.get(e.targetId)??1)+1;tiers.set(e.targetId,tier);if(e.faction!=='P'&&tier===3)firstThirdUpgrade??=e.atMs;}
      if(e.type==='capture'&&e.faction!=='P'){firstCapture??=e.atMs;if(++captures[e.faction]===2)secondCapture??=e.atMs;}
    }
    const enemies=b.camps.filter(c=>c.owner&&c.owner!=='P');
    if(enemies.some(c=>c.tier===3))firstOwnedThird??=b.gameMs;
    if(enemies.some(c=>c.garrison>=100))firstHundred??=b.gameMs;
    if(at===60000)at60=battleStats(b);if(at===120000)at120=battleStats(b);
    if(player!=='idle'&&at>=start&&(at-start)%interval===0&&b.status==='running'){
      const action=chooseAiAction(b,'P');if(action)applyBattleAction(b,{...action,sequence:factionOf(b,'P').lastActionSequence+1});
    }
  }
  cases.push({id,topology,sides:b.factions.length,player,firstCapture,secondCapture,firstOwnedThird,firstThirdUpgrade,firstHundred,at60,at120,observedMs:b.gameMs,result:b.result});
}

// Compare the same seed and side count across supported pools. Each pool
// still applies its own city count, neutral garrisons and opponent settings.
const pools=['relaxed','standard','challenge'];
const firstInputMs=8000,intervalMs=5000;
function poolRun(topology){
  const id=TEMPLATE_MAPS[topology.template];
  const b=createBattle(id,{id:`pool:${id}:${topology.seed}:${topology.pool}`,topology,strategyLoadout:['feint']});
  const firstDecisionMs=Math.min(...b.factions.filter(f=>f.id!=='P').map(f=>f.nextAiAtMs));
  let firstEnemyActionMs=null,firstEnemyCaptureMs=null,firstEnemyUpgradeMs=null,firstPlayerCaptureMs=null,firstPlayerUpgradeMs=null;
  for(let at=firstInputMs;b.status==='running';at+=intervalMs){
    for(const e of advanceSimulation(b,Math.min(at,limitMs))){
      if(e.faction&&e.faction!=='P'&&['dispatch','upgrade','card'].includes(e.type))firstEnemyActionMs??=e.atMs;
      if(e.type==='upgrade'&&e.faction!=='P')firstEnemyUpgradeMs??=e.atMs;
      if(e.type==='capture'){
        if(e.faction==='P')firstPlayerCaptureMs??=e.atMs;
        else firstEnemyCaptureMs??=e.atMs;
      }
    }
    if(b.status!=='running'||at>=limitMs)break;
    const action=chooseAiAction(b,'P');
    if(!action)continue;
    const result=applyBattleAction(b,action);
    if(!result.ok)throw new Error(`${b.id} at ${at}: ${result.reason}`);
    if(action.kind==='upgrade')firstPlayerUpgradeMs??=at;
  }
  const outcome=!b.result?'timeout':b.result.independentWinner==='P'?'win':'loss';
  return {topology,cities:b.camps.length,firstDecisionMs,firstEnemyActionMs,firstEnemyCaptureMs,firstEnemyUpgradeMs,
    firstPlayerCaptureMs,firstPlayerUpgradeMs,fireCasts:b.maneuverUses?.feint??0,observedMs:b.gameMs,outcome,result:b.result};
}

// Sample the actual matchmaking draw separately from the forced pairings.
const sampleSize=4096;
function distribution(pool){
  const bySidesAndCities={};
  for(let seed=0;seed<sampleSize;seed++){
    const topology=matchedField(seed,pool),cities=generateTopology(topology).camps.length;
    const counts=bySidesAndCities[sideCount(topology)]??={};
    counts[cities]=(counts[cities]??0)+1;
  }
  return {pool,bySidesAndCities};
}
const matching={
  firstInputMs,intervalMs,limitMs,
  limitations:'Fixed automated player with Fire Attack. Same seeds and side counts, with pool-specific boards. Timeouts have null results. No human win-rate estimate.',
  distribution:{firstSeed:0,sampleSize,counts:pools.map(distribution)},
  pairs:fields.map(topology=>{
    const sides=sideCount(topology),seed=topology.seed;
    const supported=pools.filter(pool=>pool!=='relaxed'||sides!==4);
    return {seed,sides,runs:supported.map(pool=>poolRun(battlefield(sides,seed,pool)))};
  }),
};
console.log(JSON.stringify({limitations:'Three seeds for each faction count. Idle or automated player without cards, observed for up to ten minutes. No human win-rate estimate.',cases,matching},null,2));
