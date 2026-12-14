import { createBattle, applyBattleAction, battleStats, factionOf } from '../src/core/battle.ts';
import { advanceSimulation, chooseAiAction, cloneBattle } from '../src/core/ai.ts';
import { PRESET_SEEDS } from '../src/core/topology.ts';

// Paired current-version probes. No player-study or win-rate claim.
const cases=[];
for(const seed of [PRESET_SEEDS.radial,1,123])for(const player of ['idle','ai-every-5s'])for(const difficulty of ['baseline','beginner','normal']){
  const b=createBattle('A01',{id:`audit:${seed}:${player}`,ruleRevision:'1.8',firstDragCompleted:true,pace:{version:1,durationMs:180000},topology:{version:1,template:'radial',seed},
    ...(difficulty==='baseline'?{}:{ai:{version:2,difficulty}})});
  const captures={E1:0,E2:0,E3:0},tiers=new Map(b.camps.map(c=>[c.id,c.tier]));
  let firstCapture=null,secondCapture=null,firstThirdUpgrade=null,firstOwnedThird=null,firstHundred=null,at60=null,at120=null;
  for(let at=250;at<=b.deadlineMs&&b.status==='running';at+=250){
    const events=advanceSimulation(b,at);
    for(const e of events){
      if(e.type==='upgrade'){const tier=(tiers.get(e.targetId)??1)+1;tiers.set(e.targetId,tier);if(e.faction!=='P'&&tier===3)firstThirdUpgrade??=e.atMs;}
      if(e.type==='capture'&&e.faction!=='P'){firstCapture??=e.atMs;if(++captures[e.faction]===2)secondCapture??=e.atMs;}
    }
    const enemies=b.camps.filter(c=>c.owner&&c.owner!=='P');
    if(enemies.some(c=>c.tier===3))firstOwnedThird??=b.gameMs;
    if(enemies.some(c=>c.garrison>=100))firstHundred??=b.gameMs;
    if(at===60000)at60=battleStats(b);if(at===120000)at120=battleStats(b);
    if(player==='ai-every-5s'&&at>=8000&&(at-8000)%5000===0&&b.status==='running'){
      // Identical public player policy across difficulties, with no AI-only gates.
      const snapshot=cloneBattle(b);delete snapshot.ai;
      const action=chooseAiAction(snapshot,'P');if(action)applyBattleAction(b,{...action,sequence:factionOf(b,'P').lastActionSequence+1});
    }
  }
  cases.push({seed,player,difficulty,firstCapture,secondCapture,firstOwnedThird,firstThirdUpgrade,firstHundred,at60,at120,ended:b.gameMs,rank:b.result?.playerRank,winner:b.result?.independentWinner});
}
console.log(JSON.stringify({ruleRevision:'1.8',pace:{version:1,durationMs:180000},aiVersion:2,limitations:'Three radial seeds; idle or public AI player every 5s. Same initial state and policy per comparison. Not human win rates, other map balance, or device testing.',cases},null,2));
