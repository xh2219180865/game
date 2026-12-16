// ST-07. Run with node scripts/counterplay-audit.mjs. No profile or device storage.
import assert from 'node:assert/strict';
import {createBattle,factionOf} from '../src/core/battle.ts';
import {newBattleReview,observeReview,validReview} from '../src/core/battle-review.ts';
import {recallReason,roadId} from '../src/core/maneuvers.ts';
import {orderReady,SELECTABLE_ACTIVE_IDS,STRATEGY_PRESETS} from '../src/core/tactics.ts';
import {validateBattle} from '../src/app/validation.ts';
import {act,advance,aiOrder,createTrial,deck,enemy,equipBoats,front,restore} from '../tests/empty-city-trial.ts';
import {BOATS,boatStats,validateBoats} from '../tests/straw-boats.ts';

// Only E1 changes within a pair. Withholding both replacement actions measures
// the cost of losing the native slots, without inventing a legal five-card deck.
const variants=[
  {name:'base'},
  {name:'noMuster',seal:true,withhold:true},
  {name:'noSupply',boats:true,withhold:true},
  {name:'neither',seal:true,boats:true,withhold:true},
  {name:'seal',seal:true,blank:'noMuster'},
  {name:'boats',boats:true,blank:'noSupply'},
  {name:'both',seal:true,boats:true,blank:'neither'},
  {name:'boatsIncoming',boats:true,blank:'noSupply',before:'boats',incomingOnly:true},
  {name:'bothIncoming',seal:true,boats:true,blank:'neither',before:'both',incomingOnly:true},
];
const durationMs=180000;
const camp=(b,id)=>b.camps.find(c=>c.id===id);

function setup({seed,difficulty,player,initial},v){
  const t=createTrial(BOATS.completed,!!initial,!!v.seal);
  if(initial){
    // Repeat the ST-06 frontline fixture exactly, including its fixed trial deck.
    assert.equal(seed,101);
    assert.equal(difficulty,'normal');
    [camp(t.battle,enemy).garrison,camp(t.battle,front).garrison]=initial;
  }else{
    const preset=STRATEGY_PRESETS[player];
    assert.ok(preset,'Unknown preset');
    t.battle=createBattle('A01',{id:'strategy-audit',ruleRevision:'1.8',
      topology:{version:4,template:'radial',seed},pace:{version:1,durationMs},
      ai:{version:2,difficulty},strategyLoadout:[...preset.cards]});
  }
  if(v.boats)equipBoats(t,'E1');
  return t;
}

// Fixed player cadence and policy across opponent difficulties. The native
// planner never plays ambush or recall, so cover those two visible threats first.
export function maneuverOrder(b){
  const p=factionOf(b,'P');
  const card=(cardId,targetId)=>({kind:'card',cardId,targetId,faction:'P',sequence:p.lastActionSequence+1});
  const threats=b.armies.filter(a=>a.faction!=='P'&&camp(b,a.targetId).owner==='P');
  if(orderReady(b,p,'recall')){
    const relief=b.armies.find(a=>!recallReason(b,a.id,'P')&&threats.some(w=>w.targetId===a.sourceId&&w.remainingCount>=camp(b,a.sourceId).garrison));
    if(relief)return card('recall',relief.id);
  }
  if(orderReady(b,p,'ambush')){
    const wave=threats.find(a=>a.arrivalAtMs-b.gameMs>=(a.arrivalAtMs-a.departedAtMs)/2);
    if(wave)return card('ambush',roadId(wave.sourceId,wave.targetId));
  }
  return null;
}
function playerOrder(t,audit){
  return maneuverOrder(t.battle)??aiOrder({...t,battle:{...t.battle,ai:undefined}},'P',audit);
}

export function runCase(scenario,name){
  const v=variants.find(x=>x.name===name);
  assert.ok(v,'Unknown variant');
  const t=setup(scenario,v),b=t.battle,events=[],blocks=[];
  const review=newBattleReview(b),owners=new Map(b.camps.map(c=>[c.id,c.owner]));
  const audit={withholdDefense:v.withhold?'E1':undefined,incomingOnly:v.incomingOnly,
    onBlocked:(side,actor,atMs)=>blocks.push({side,actor,atMs})};
  const player=factionOf(b,'P');
  for(let at=8000;b.status==='running';at+=3500){
    events.push(...advance(t,Math.min(at,durationMs),audit));
    if(b.status!=='running')break;
    if(!scenario.initial){
      const order=playerOrder(t,audit);
      if(order){
        const result=act(t,order);
        assert.ok(result.ok,result.reason);
        events.push(...result.events);
      }
    }else if(scenario.player==='pressure'&&camp(b,front).owner==='P'&&camp(b,enemy).owner==='E1'){
      const send=order=>act(t,{...order,faction:'P',sequence:player.lastActionSequence+1,targetId:enemy});
      events.push(...send({kind:'card',cardId:'barrage'}).events);
      if(camp(b,front).garrison>=12){
        const result=send({kind:'dispatch',sourceId:front});
        if(!result.ok){
          assert.ok(t.seals.some(s=>s.targetId===enemy),result.reason);
          audit.onBlocked('target','P',at);
        }
        events.push(...result.events);
      }
    }
  }
  // Trial restore is intentionally restricted to the original fixture.
  if(scenario.initial){
    const raw=JSON.stringify(t);
    assert.deepEqual(restore(raw),JSON.parse(raw));
  }
  else {
    validateBattle(b);
    validateBoats(b,t.boats,t.completed);
  }
  observeReview(review,owners,events);
  assert.ok(validReview(review,b.gameMs));
  assert.equal(review.casts,Object.values(b.maneuverUses??{}).reduce((n,x)=>n+x,0));
  const casts=id=>events.filter(e=>e.faction===id&&(e.type==='card'||e.type==='dispatch'&&e.reason==='march')).map(e=>e.reason);
  const used=casts('E1'),boats=boatStats(t.boats,b.gameMs,'E1');
  const hitCasts=t.boats.casts.filter(d=>d.hits.length).length;
  assert.equal(boats.casts,used.filter(x=>x==='strawBoats').length);
  if(v.withhold)assert.ok(!used.includes('emptyCity')&&!boats.casts);
  const first=events.find(e=>e.type==='dispatch'&&e.faction==='P');
  return {name,deck:deck(t,'E1'),used,playerDeck:deck(t,'P'),playerUsed:casts('P'),stats:b.strategyStats,
    first:first&&[first.atMs,first.sourceId,first.targetId,first.reason],blocks,boats,hitCasts,
    hits:t.boats.casts.flatMap(d=>d.hits).length,ms:b.gameMs,deadline:b.result.reason==='deadline',
    rank:b.result.playerRank,winner:b.result.independentWinner,reason:b.result.reason};
}

// Count only the four preassigned playable arms. Neither slot-withholding
// controls nor the second AI policy are additional selection opportunities.
export function usage(pairs,fixedPlayer=false){
  const rows=pairs.flatMap(pair=>[pair.base,pair.seal,pair.boats,pair.both]);
  function counts(cards,slots,used){
    return Object.fromEntries(cards.map(card=>{
      const equipped=rows.filter(r=>r[slots].includes(card));
      return [card,{eligible:rows.length,equipped:equipped.length,played:equipped.filter(r=>r[used].includes(card)).length}];
    }));
  }
  return {player:fixedPlayer?undefined:counts(SELECTABLE_ACTIVE_IDS,'playerDeck','playerUsed'),
    east:counts(['mobilize','supply','emptyCity','strawBoats'],'deck','used')};
}

export function summarize(pairs,name){
  const variant=variants.find(v=>v.name===name);
  const rows=pairs.map(p=>p[name]);
  const count=fn=>rows.filter(fn).length;
  const sum=fn=>rows.reduce((n,r)=>n+fn(r),0);
  const compare=key=>({
    addedDeadline:pairs.filter(p=>!p[key].deadline&&p[name].deadline).length,
    removedDeadline:pairs.filter(p=>p[key].deadline&&!p[name].deadline).length,
    deltaMs:pairs.reduce((n,p)=>n+p[name].ms-p[key].ms,0),
    rankBetter:pairs.filter(p=>p[name].rank<p[key].rank).length,
    rankWorse:pairs.filter(p=>p[name].rank>p[key].rank).length,
  });
  return {name,games:rows.length,deadline:count(r=>r.deadline),meanMs:Math.round(sum(r=>r.ms)/rows.length),
    playerWins:count(r=>r.winner==='P'),eastWins:count(r=>r.winner==='E1'),
    sealGames:count(r=>r.used.includes('emptyCity')),seals:sum(r=>r.used.filter(x=>x==='emptyCity').length),
    stopped:sum(r=>r.blocks.filter(x=>x.side==='target').length),selfBlocked:sum(r=>r.blocks.filter(x=>x.side==='source').length),
    boatGames:count(r=>r.boats.casts),hitGames:count(r=>r.hitCasts),hitCasts:sum(r=>r.hitCasts),hits:sum(r=>r.hits),
    ...Object.fromEntries(Object.keys(rows[0].boats).map(k=>[k,sum(r=>r.boats[k])])),
    vsBase:compare('base'),vsBlank:variant.blank&&compare(variant.blank),vsBefore:variant.before&&compare(variant.before)};
}

if(import.meta.main){
  const scenarios=[];
  for(const difficulty of ['beginner','normal'])for(const seed of [101,202,303])for(const player of [0,1,2])
    scenarios.push({seed,difficulty,player});
  for(const initial of [[20,8],[5,40],[10,20]])for(const player of ['idle','pressure'])
    scenarios.push({seed:101,difficulty:'normal',initial,player});
  const cases=scenarios.map(scenario=>({scenario,pair:Object.fromEntries(variants.map(({name})=>[name,runCase(scenario,name)]))}));
  const group=(filter,fixedPlayer=false)=>{
    const pairs=cases.filter(c=>filter(c.scenario)).map(c=>c.pair);
    return {usage:usage(pairs,fixedPlayer),results:variants.map(v=>summarize(pairs,v.name))};
  };
  const groups={beginner:group(s=>!s.initial&&s.difficulty==='beginner'),normal:group(s=>!s.initial&&s.difficulty==='normal'),
    field:group(s=>!s.initial),front:group(s=>s.initial,true)};
  console.log(JSON.stringify({groups,cases},null,2));
}
