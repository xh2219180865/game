import assert from 'node:assert/strict';
import {validateBattle} from '../src/app/validation.ts';
import {advanceSimulation,chooseAiAction,cloneBattle} from '../src/core/ai.ts';
import {applyBattleAction,createBattle,factionOf} from '../src/core/battle.ts';
import {campaignFromBattle,encodeCampaign,parseCampaign} from '../src/core/campaign.ts';
import {BASE_ACTIVE_IDS,CURRENT_RULES} from '../src/core/config.ts';
import {neighbors} from '../src/core/maps.ts';
import {decisiveStart,DEFAULT_MATCH_DURATION} from '../src/core/pace.ts';
import {PRESET_SEEDS,TEMPLATE_MAPS} from '../src/core/topology.ts';

// Each pair is [first neutral, forward objective], in P1/E1/E2/E3 order.
// A01 deliberately shares the first camp: the fork comes after taking it.
const homes=['P1','E1','E2','E3'];
const plans={
  radial:{version:4,routes:{
    center:[['N4','N5'],['N4','N5'],['N1','N5'],['N1','N5']],
    ring:[['N4','E1'],['N4','P1'],['N1','E3'],['N1','E2']],
  }},
  pass:{version:7,routes:{
    bridge:[['N4','N2'],['N1','N5'],['N1','N5'],['N4','N2']],
    flank:[['N6','N7'],['N3','N8'],['N7','N6'],['N8','N3']],
  }},
  poisson:{version:8,routes:{
    archery:[['N1','N3'],['N4','N6'],['N6','N4'],['N3','N1']],
    cavalry:[['N2','E3'],['N7','E2'],['N7','E1'],['N2','P1']],
  }},
  guandu:{version:9,routes:{
    depot:[['N2','N5'],['N3','N5'],['N2','N5'],['N3','N5']],
    cavalry:[['N4','E1'],['N4','P1'],['N1','E3'],['N1','E2']],
  }},
  hulao:{version:11,routes:{
    west:[['N4','N2'],['N2','N4'],['N1','E1'],['N2','N4']],
    east:[['N5','N3'],['N1','E2'],['N3','N5'],['N3','N5']],
  }},
  chibi:{version:10,routes:{
    ship:[['N8','N7'],['N8','N7'],['N5','N6'],['N5','N6']],
    bank:[['N1','N3'],['N2','N4'],['N3','N1'],['N4','N2']],
  }},
};

export function matrix(difficulties=['beginner','normal']){
  const cases=[];
  for(const [template,plan] of Object.entries(plans))for(const home of homes)
    for(const difficulty of difficulties)for(const route of Object.keys(plan.routes))
      cases.push({template,home,difficulty,route});
  return cases;
}

export function opening({template,home,difficulty,route,deck=BASE_ACTIVE_IDS},campaign){
  const plan=plans[template],index=homes.indexOf(home);
  if(!Object.hasOwn(plans,template)||!Object.hasOwn(plan.routes,route)||index<0)throw new RangeError('Unknown map route');
  const mapId=TEMPLATE_MAPS[template],id=suffix=>mapId+'-'+suffix;
  const topology={version:plan.version,template,seed:PRESET_SEEDS[template]};
  const b=createBattle(mapId,{id:'map-audit',topology:campaign?.topology??topology,
    ai:{version:campaign?.aiVersion??2,difficulty:campaign?.difficulty??difficulty},
    pace:{version:1,durationMs:campaign?.durationMs??DEFAULT_MATCH_DURATION},
    passives:campaign?.passives,strategyLoadout:deck});
  assert.deepEqual(b.topology,topology);
  // Only swap owners. Keep the original geometry, camp IDs and AI clocks.
  const source=id(home),start=b.camps.find(c=>c.id===source),player=b.camps.find(c=>c.owner==='P');
  [player.owner,start.owner]=[start.owner,player.owner];
  const [first,goal]=plan.routes[route][index].map(id);
  const exits=neighbors(b,source);
  // The gate and the southern base also have a direct assault road.
  assert.equal(exits.length,template==='hulao'&&home==='E3'?4:template==='hulao'&&home==='P1'?3:2);
  const other=template==='hulao'?id(plan.routes[route==='west'?'east':'west'][index][0]):exits.find(c=>c!==first);
  assert.ok(other!==first&&exits.includes(other));
  assert.ok(exits.includes(first)&&neighbors(b,first).includes(goal),[source,first,goal].join(' -> '));
  validateBattle(b);
  const enemyBase=plan.routes.cavalry?.[index][1];
  return {b,source,first,goal,other,enemyBase:enemyBase&&id(enemyBase)};
}

function play(initial,interval,split,fire,playerOrder){
  const {source,first,other,goal}=initial;
  let b=initial.b;
  const events=[],rejected=[];
  function advance(to){
    while(split&&b.status==='running'&&b.gameMs+333<to)events.push(...advanceSimulation(b,b.gameMs+333));
    events.push(...advanceSimulation(b,to));
    if(split){
      b=cloneBattle(b);
      validateBattle(b);
    }
  }
  function issue(action){
    const result=applyBattleAction(b,action);
    if(!result.ok)rejected.push({atMs:b.gameMs,action,reason:result.reason});
    events.push(...result.events);
  }
  function order(seconds,action){
    advance(seconds*1000);
    issue({...action,faction:'P',sequence:factionOf(b,'P').lastActionSequence+1});
  }
  const equipped=factionOf(b,'P').orders.equipped;
  const send=(t,sourceId,targetId,march=false)=>order(t,{kind:'dispatch',sourceId,targetId,march:march&&equipped.includes('march')});
  const cast=(t,cardId,targetId)=>{
    if(equipped.includes(cardId))order(t,{kind:'card',cardId,targetId});
    else advance(t*1000);
  };
  send(0,source,first);
  cast(1,'mobilize',source);
  send(4,source,other);
  cast(8,'supply',first);
  send(9,source,first);
  cast(12,'rampart',first);
  const fireTarget=fire==='base'?initial.enemyBase:goal;
  const owner=b.camps.find(c=>c.id===fireTarget).owner;
  if(fire!=='none'&&owner&&owner!=='P')cast(14,'feint',fireTarget);
  send(16,first,goal,true);
  send(18,source,first);
  send(20,first,goal);
  send(24,first,goal);
  send(26,source,other);
  for(let ms=28000;b.status==='running';ms+=interval){
    advance(Math.min(ms,b.deadlineMs));
    if(b.result)break;
    // Hold the player policy constant when switching opponent difficulty.
    const snapshot=cloneBattle(b);
    delete snapshot.ai;
    const action=playerOrder(snapshot,'P');
    if(action)issue(action);
  }
  validateBattle(b);
  return {b,events,rejected};
}

export function runCase(spec,interval=2000,fire='goal',playerOrder=chooseAiAction){
  if(!Number.isSafeInteger(interval)||interval<=0)throw new RangeError('Invalid decision interval');
  const initial=opening(spec),{first,goal}=initial;
  if(!['goal','none','base'].includes(fire)||fire==='base'&&!initial.enemyBase)throw new RangeError('Invalid opening fire target');
  const original=campaignFromBattle(initial.b),code=encodeCampaign(original),decoded=parseCampaign(code);
  assert.deepEqual(decoded,original);
  const replay=opening(spec,decoded);
  assert.deepEqual(replay.b,initial.b);
  const direct=play(initial,interval,false,fire,playerOrder),resumed=play(replay,interval,true,fire,playerOrder);
  const {events,b,rejected}=direct;
  assert.ok(b.hasPlayerDispatch);
  assert.deepEqual(resumed.events,events);
  assert.deepEqual(resumed.rejected,rejected);
  assert.deepEqual(resumed.b,b);
  const result=campaignFromBattle(b);
  assert.deepEqual(parseCampaign(encodeCampaign(result)),result);
  const captures=events.filter(e=>e.type==='capture'),ours=captures.filter(e=>e.faction==='P');
  const goalMs=ours.find(e=>e.targetId===goal)?.atMs??null;
  const loss=goalMs===null?null:captures.find(e=>e.targetId===goal&&e.faction!=='P'&&e.atMs>goalMs);
  const casts=events.filter(e=>e.type==='card'||e.type==='dispatch'&&e.reason==='march');
  const decisive=decisiveStart(b);
  const openingFire=casts.find(e=>e.faction==='P'&&e.reason==='feint'&&e.atMs===14000);
  return {...spec,topology:b.topology,code,interval,first,goal,openingFire:openingFire?.targetId??null,rejected,
    firstCapture:ours[0]?.targetId??null,firstMs:ours[0]?.atMs??null,
    goalMs,lostGoalMs:loss?.atMs??null,
    decisiveMs:b.gameMs>=decisive?decisive:null,lateCaptures:captures.filter(e=>e.atMs>=decisive).length,
    casts:Object.fromEntries(factionOf(b,'P').orders.equipped.map(card=>[card,casts.filter(e=>e.faction==='P'&&e.reason===card).length])),
    effects:b.strategyStats,spreads:events.filter(e=>e.type==='fire-spread').length,
    standings:b.result.stats,reason:b.result.reason,...result.score,events:events.length};
}

if(import.meta.main){
  const all=matrix();
  const cases=all.map(spec=>runCase(spec));
  const slower=all.filter(s=>['guandu','chibi'].includes(s.template)).map(s=>runCase(s,3000));
  // Complete the 2×2 comparison. The primary run already fires on the
  // cavalry objective and holds fire against the neutral hub.
  const fireControls=all.filter(s=>s.template==='guandu').map(s=>runCase(s,2000,s.route==='cavalry'?'none':'base'));
  console.log(JSON.stringify({rules:CURRENT_RULES,deck:BASE_ACTIVE_IDS,cases,slower,fireControls},null,2));
}
