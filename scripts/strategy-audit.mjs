import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { build } from 'esbuild';
import { BASE_ACTIVE_IDS } from '../src/core/config.ts';
import { PRESET_SEEDS, PRESET_TOPOLOGY, TEMPLATE_MAPS, randomTopology } from '../src/core/topology.ts';
import { ambushRadius, recallReason, roadId } from '../src/core/maneuvers.ts';
import { armyPosition, distance } from '../src/core/geometry.ts';
import { orderReady } from '../src/core/tactics.ts';

// Put the experimental value inside the engine, including all cloned AI forecasts.
// Neither the game nor the player's save needs a tuning switch for this comparison.
async function engine(refundMs) {
  const {outputFiles}=await build({
    stdin:{resolveDir:import.meta.dirname,contents:`
      export * from '../src/core/ai.ts';
      export * from '../src/core/battle.ts';
      export {rewardCapture} from '../src/core/tactics.ts';
    `},
    bundle:true,platform:'node',format:'esm',write:false,
    plugins:[{name:'neutral-refund',setup(builder){
      builder.onLoad({filter:/[\\/]core[\\/]config\.ts$/},async ({path})=>{
        const source=await readFile(path,'utf8');
        const setting=/export const NEUTRAL_REFUND_MS\s*=\s*\d+;/;
        assert.match(source,setting);
        return {loader:'ts',contents:source.replace(setting,`export const NEUTRAL_REFUND_MS = ${refundMs};`)};
      });
    }}],
  });
  return 'data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64');
}

const maps=Object.entries(PRESET_SEEDS).flatMap(([template,seed])=>[
  {version:PRESET_TOPOLOGY,template,seed},randomTopology(template,7),
]);
const decks=['rampart','ambush','recall'];

// Every deck has exactly one decision per tick. A special order replaces the
// ordinary action, so unlocking it never grants the player extra input slots.
function maneuver(api,b,player,slot) {
  if(slot==='rampart'||!orderReady(b,player,slot))return;
  const owner=id=>b.camps.find(c=>c.id===id).owner;
  const card=targetId=>({kind:'card',cardId:slot,targetId,faction:'P',sequence:player.lastActionSequence+1});
  for(const a of b.armies){
    if(slot==='ambush'){
      // Intercept an attack on our camp before the enemy clears the slowed stretch.
      if(a.faction==='P'||owner(a.targetId)!=='P')continue;
      const length=distance(a.from,a.to);
      if(distance(a.from,armyPosition(a,b.gameMs))<length/2+ambushRadius(length))return card(roadId(a.sourceId,a.targetId));
    }else if(!recallReason(b,a.id,'P')&&owner(a.targetId)!=='P'){
      // Recall a doomed assault or turn back to protect a threatened home.
      const future=api.cloneBattle(b);
      api.advanceBattle(future,a.arrivalAtMs);
      if(future.camps.find(c=>c.id===a.targetId).owner!=='P'||
        b.armies.some(enemy=>enemy.faction!=='P'&&enemy.targetId===a.sourceId))return card(a.id);
    }
  }
}

function simulate(api,topology,slot,refundMs) {
  const b=api.createBattle(TEMPLATE_MAPS[topology.template],{
    id:'strategy-audit',topology,ruleRevision:'1.8',tuningVersion:1,strategyVersion:1,
    strategyLoadout:BASE_ACTIVE_IDS.map(id=>id==='rampart'?slot:id),
    pace:{version:1,durationMs:180000},ai:{version:2,difficulty:'normal'},firstDragCompleted:true,
  });
  const player=api.factionOf(b,'P');
  assert.equal(b.strategyVersion,1);
  for(const enemy of [false,true]){
    const probe=api.cloneBattle(b),actor=api.factionOf(probe,'P');
    actor.orders.readyAt.march=10000;
    assert.equal(api.rewardCapture(probe,actor,enemy),enemy?4000:refundMs);
  }
  const neutral=new Set(b.camps.filter(c=>!c.owner).map(c=>c.id));
  let rebate=0,captures=0,firstExpansion;
  for(let at=4000;b.status==='running';at+=2000){
    for(const e of api.advanceSimulation(b,Math.min(at,b.deadlineMs))){
      if(e.type!=='capture')continue;
      const first=neutral.delete(e.targetId);
      if(first)firstExpansion??=e.faction;
      if(e.faction!=='P')continue;
      captures++;
      if(first)for(const ms of Object.values(e.orderRefunds??{}))rebate+=ms;
    }
    if(b.status!=='running')break;
    const action=maneuver(api,b,player,slot)??api.chooseAiAction(b,'P');
    if(action){
      const result=api.applyBattleAction(b,action);
      assert.ok(result.ok,result.reason);
    }
  }
  return {won:Number(b.result.independentWinner==='P'),rank:b.result.playerRank,captures,rebate,
    firstWon:Number(firstExpansion===b.result.independentWinner),
    casts:Object.values(b.maneuverUses??{}).reduce((sum,n)=>sum+n,0),slotUses:b.maneuverUses?.[slot]??0};
}

if(isMainThread){
  console.log('普通 AI v2，180 秒，零被动。玩家代理从第 4 秒起每 2 秒至多行动一次，末槽替换铁壁。');
  console.log('名次按地图顺序排列，其余数据按六局合计。先占者独胜统计四方中最先拿下中立城的一方。');
  console.log('其他列均统计玩家，返还秒数按中立城各卡实际减免相加。');
  console.log(maps.map(m=>`${m.template} v${m.version} #${m.seed}`).join('、'));
  const refunds=[4000,2000],engines=await Promise.all(refunds.map(engine));
  // Each fixed pair uses the same in-memory rules and reports in the same order.
  const rows=await Promise.all(refunds.flatMap((refundMs,i)=>decks.map(async slot=>{
    const worker=new Worker(import.meta.filename,{workerData:{url:engines[i],refundMs,slot}});
    const [row]=await once(worker,'message');
    return row;
  })));
  console.table(rows);
  console.log('仅比较固定地图和固定操作下的模拟结果，不能推断真人胜率、偏好或最优阵容。');
}else{
  const {url,slot,refundMs}=workerData;
  const api=await import(url);
  const results=maps.map(topology=>simulate(api,topology,slot,refundMs));
  const sum=key=>results.reduce((n,r)=>n+r[key],0);
  assert.ok(sum('slotUses')>0,`No casts for ${slot}`);
  parentPort.postMessage({中立返还秒:refundMs/1000,末槽:slot,名次:results.map(r=>r.rank).join(' '),
    独胜:sum('won'),夺城:sum('captures'),施策:sum('casts'),末槽使用:sum('slotUses'),
    累计返还秒:sum('rebate')/1000,先占者独胜:sum('firstWon')});
}
