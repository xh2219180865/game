import {fairInvitation as fairRules,parseCampaign as parseRules,encodeCampaign as encodeRules} from '../src/core/campaign.ts';
const fairCode=(input:string)=>encodeRules(fairRules(parseRules(input)!));
import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {validateBattle,validateProfile} from '../src/app/validation.ts';
import {chooseAiAction,advanceSimulation} from '../src/core/ai.ts';
import {createBattle,applyBattleAction,advanceBattle,factionOf} from '../src/core/battle.ts';
import {campaignFromBattle,encodeCampaign,parseCampaign} from '../src/core/campaign.ts';
import {movementSpeed} from '../src/core/config.ts';
import {armyPosition,distance,travelTime} from '../src/core/geometry.ts';
import {unlockedCards} from '../src/core/progress.ts';
import {roadId,placeAmbush} from '../src/core/maneuvers.ts';
import {generateTopology,randomTopology,roadKind,validTopology} from '../src/core/topology.ts';
import type {Battle,TopologySpec} from '../src/core/types.ts';
import {dispatchPreview,isMarching} from '../src/render/battle-presentation.ts';

const trial={version:6,template:'pass',seed:202} as const;
const code='MD3.1.6.1.5m.50.2.1.0.0.0.nat7dt';
function setup(topology:TopologySpec=trial,difficulty:'beginner'|'normal'='normal'){
  return createBattle('A02',{id:'roads',topology,pace:{version:1,durationMs:180000},ai:{version:2,difficulty},
    strategyLoadout:['march','recall','ambush','feint','supply','barrage']});
}
const camp=(b:Battle,id:string)=>b.camps.find(c=>c.id==='A02-'+id)!;
function send(b:Battle,from:string,to:string,march=false,via?:string){
  const result=applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:factionOf(b,'P')!.lastActionSequence+1,
    sourceId:camp(b,from).id,targetId:camp(b,to).id,march,relayTargetId:via&&camp(b,via).id});
  assert.ok(result.ok,result.reason);
  return b.armies.at(-1)!;
}

test('only the fixed road challenge opts in, including after cache eviction and code round trip',()=>{
  const old={...trial,version:4} as const;
  assert.deepEqual(setup().camps,setup(old).camps);
  assert.deepEqual(generateTopology(trial).roads,generateTopology(old).roads);
  assert.equal(encodeCampaign(campaignFromBattle(setup())!),code);
  for(let i=0;i<26;i++)randomTopology('pass',i);
  assert.deepEqual(setup(parseCampaign(code)!.topology),setup());
  for(const spec of [old,{...old,affixIds:[6]},{...old,version:1 as const},randomTopology('pass',202)]){
    for(const [a,z] of generateTopology(spec).roads)assert.equal(roadKind(spec,a,z),'plain');
  }
  for(const bad of [{...trial,seed:203},{...trial,template:'radial' as const},{...trial,themeId:2},{...trial,affixIds:[1]}]){
    assert.equal(validTopology(bad),false);
    assert.throws(()=>generateTopology(bad));
    assert.throws(()=>encodeCampaign({...campaignFromBattle(setup())!,topology:bad}));
  }
  const b=setup(),before=structuredClone(b);
  assert.equal(dispatchPreview(b,camp(b,'P1'),camp(b,'N5'),true).valid,false);
  assert.equal(applyBattleAction(b,{kind:'dispatch',sourceId:'A02-P1',targetId:'A02-N5',faction:'P',sequence:1,march:true}).ok,false);
  assert.deepEqual(b,before);
});

for(const [start,end,multiplier] of [['P1','N4',1.2],['P1','N2',.75],['N4','N2',.75],['N2','N5',1],['N3','N5',.75]] as const){
  test(start+' to '+end+' in both directions: drag, charge, actual ETA and arrival use one speed',()=>{
    for(const [from,to] of [[start,end],[end,start]] as const)for(const march of [false,true]){
      const b=setup(),s=camp(b,from),t=camp(b,to);
      s.owner='P';s.garrison=40;
      const preview=dispatchPreview(b,s,t,march),army=send(b,from,to,march);
      const speed=20*(s.type==='relay'?1.35:1)*multiplier;
      const delay=(v:number)=>Math.max(1000,Math.ceil((distance(s,t)-36)*1000/v));
      assert.ok(preview.valid);
      assert.equal(preview.normalMs,delay(speed));
      assert.equal(preview.travelMs,delay(Math.min(48,speed*(march?1.6:1))));
      assert.equal(army.arrivalAtMs,preview.travelMs);
      assert.equal(isMarching(b,army),march);
      advanceBattle(b,army.arrivalAtMs-1);assert.ok(b.armies.includes(army));
      advanceBattle(b,army.arrivalAtMs);assert.ok(!b.armies.includes(army));
      assert.equal(b.strategyStats!.marchMs,preview.normalMs-preview.travelMs);
    }
  });
}

test('cavalry, logistics milestone, swift and decisive multiply before the cap and lock at departure',()=>{
  const b=setup(),s=camp(b,'N4'),p=factionOf(b,'P')!;
  const speed=(to:string,march=false)=>movementSpeed(b,s,p,march,camp(b,to).id);
  assert.equal(speed('P1',true),48);
  b.gameMs=135000;
  assert.equal(speed('P1'),36);
  assert.ok(Math.abs(speed('N2')-27*1.35*.75)<1e-9);
  p.passives.logistics=3;
  assert.equal(speed('P1'),42);
  assert.ok(Math.abs(speed('N2')-27*1.1625*1.35*.75)<1e-9);
  // Synthetic combination only. Daily matches still require v5.
  b.dailyAffix='swift';
  assert.ok(Math.abs(speed('N2')-27*1.25*1.1625*1.35*.75)<1e-9);
  assert.equal(speed('N2',true),48);
  assert.throws(()=>validateBattle(b),/每日/);
  const c=setup();c.gameMs=134999;for(const f of c.factions)f.nextAiAtMs=180001;
  const a=send(c,'P1','N2');advanceBattle(c,135000);
  assert.equal(a.speed,15);validateBattle(c);
  assert.ok(send(c,'P1','N2').speed>15);validateBattle(c);
});

for(const target of ['N2','N4'])test(target+' ambush entry, expiry, extension, return and saved route never compound terrain',()=>{
  for(const march of [false,true]){
    const b=setup(),s=camp(b,'P1'),t=camp(b,target),id=roadId(t.id,s.id);
    b.ambushes=[{faction:'E1',roadId:id,untilMs:1800}];
    const preview=dispatchPreview(b,s,t,march),a=send(b,'P1',target,march),speed=a.speed;
    assert.equal(preview.ambushed,false);assert.ok(a.arrivalAtMs>preview.travelMs);
    assert.ok(a.maneuver!.segments.some(leg=>leg.untilMs===1800));
    const split=structuredClone(b),events=advanceBattle(b,1900);
    const steps=[];for(let ms=19;ms<=1900;ms+=19)steps.push(...advanceBattle(split,ms));
    assert.deepEqual(steps,events);assert.deepEqual(split,b);
    const position=armyPosition(a,b.gameMs);
    assert.ok(applyBattleAction(b,{kind:'card',faction:'P',sequence:2,cardId:'recall',targetId:a.id}).ok);
    assert.ok(distance(position,armyPosition(a,b.gameMs))<1e-8);
    placeAmbush(b,id,'E1');placeAmbush(b,id,'E1');
    assert.equal(a.speed,Math.min(48,speed*1.3));
    const restored=JSON.parse(JSON.stringify(b));validateBattle(restored);
    const bad=structuredClone(restored);bad.armies[0].maneuver.segments[0].untilMs++;
    assert.throws(()=>validateBattle(bad));
    assert.deepEqual(advanceBattle(restored,a.arrivalAtMs),advanceBattle(b,a.arrivalAtMs));
    assert.deepEqual(restored,b);
  }
});

test('relay begins a fresh ordinary cavalry leg on the mountain road',()=>{
  const b=setup(),via=camp(b,'N4');via.owner='P';via.nextShotAtMs=500;
  const first=send(b,'P1','N4',true,'N2');
  assert.equal(first.arrivalAtMs,2344);
  advanceBattle(b,first.arrivalAtMs);
  const second=b.armies[0]!;
  assert.equal(second.sourceId,via.id);assert.equal(second.departedAtMs,first.arrivalAtMs);
  assert.equal(second.speed,20*1.35*.75);assert.equal(second.charging,undefined);
  assert.equal(second.arrivalAtMs-second.departedAtMs,travelTime(via,camp(b,'N2'),second.speed));
  validateBattle(b);
});

test('both AI levels forecast the slower road before choosing a capture',()=>{
  for(const difficulty of ['beginner','normal'] as const){
    const b=setup(trial,difficulty);camp(b,'N1').garrison=50;
    factionOf(b,'E1')!.orders!.readyAt.mobilize=10000;
    const action=chooseAiAction(b,'E1');
    assert.ok(action?.kind==='dispatch'&&action.targetId==='A02-N3');
    assert.ok(applyBattleAction(b,action).ok);
    const arrival=b.armies[0]!.arrivalAtMs;
    assert.equal(arrival,difficulty==='normal'?4084:6535);
    advanceBattle(b,arrival);assert.equal(camp(b,'N3').owner,'E1');
  }
});

test('import, preview, save, pause, resume and share keep the exact challenge, leaving resets the trial',async()=>{
  const data=new Map<string,string>();
  const make=()=>new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,v){data.set(k,v);},async remove(k){data.delete(k);}},
    now:()=>1796263200000,random:()=>.3,notify:()=>{},events:()=>{}});
  const s=make();await s.load();s.profile!.tutorialFirstWins=['L01'];s.profile!.firstDragCompleted=true;
  s.profile!.unlockedCardIds=unlockedCards(s.profile!.tutorialFirstWins);
  s.profile!.conquest={inherited:2,best:{}};
  assert.ok(s.importCampaign(code));s.selectDifficulty('beginner');
  assert.deepEqual(s.nextTopology,{version:7,template:'pass',seed:202});assert.equal(await s.start('A02',false,trial),false);
  assert.ok(s.importCampaign(code));assert.equal(s.preparationCode(),fairCode(code));
  const preview=s.formalPreview;
  assert.equal(dispatchPreview(preview,camp(preview,'P1'),camp(preview,'N2'),false).travelMs,6447);
  assert.ok(await s.startFormal(),s.error);assert.ok(await s.action({kind:'dispatch',sourceId:'A02-P1',targetId:'A02-N2'}));
  s.tick(250);await s.pause();
  const loaded=make();await loaded.load();assert.equal(loaded.page,'pause');
  assert.deepEqual(loaded.match!.battle,s.match!.battle);
  const bad=structuredClone(loaded.profile!);delete bad.activeMatch!.challengeCode;assert.throws(()=>validateProfile(bad),/挑战地图/);
  await loaded.resume();
  const b=loaded.match!.battle,forged=structuredClone(b);
  forged.armies[0]!.speed=20;forged.armies[0]!.arrivalAtMs=4835;
  assert.throws(()=>validateBattle(forged),/速度/);
  const split=structuredClone(b),whole=advanceSimulation(b,15000);
  assert.deepEqual([...advanceSimulation(split,6446),...advanceSimulation(split,6447),...advanceSimulation(split,15000)],whole);
  assert.deepEqual(b,split);validateBattle(b);
  assert.equal(encodeCampaign(campaignFromBattle(b)!),code);
  advanceSimulation(b,b.deadlineMs!);
  const result=parseCampaign(encodeCampaign(campaignFromBattle(b)!))!;
  assert.deepEqual(result.topology,trial);assert.equal(result.score?.rank,b.result!.playerRank);
});
