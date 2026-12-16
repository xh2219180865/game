// SIM-02: run with node scripts/weekly-passive-audit.mjs. Only Map-backed saves.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {GameSession} from '../src/app/session.ts';
import {SaveStore} from '../src/app/storage.ts';
import {chooseAiAction,cloneBattle} from '../src/core/ai.ts';
import {factionOf} from '../src/core/battle.ts';
import {encodeCampaign,scoreOf} from '../src/core/campaign.ts';
import {bannerOpen} from '../src/core/cosmetics.ts';
import {campCapacity,emptyPassives,movementSpeed,productionRate,upgradeRule,weeklyPassives} from '../src/core/config.ts';
import {asNumber} from '../src/core/fraction.ts';
import {freshProfile,nextWeekAt,syncUnlocks} from '../src/core/progress.ts';
import {tacticCooldown} from '../src/core/tactics.ts';

// Bundle only the experimental session in memory. Keep the roll, receipt and
// profile code intact. Stop if the shared preview/start boundary has moved.
async function trialSession(){
  const dir=new URL('../src/app/',import.meta.url);
  const source=await readFile(new URL('session.ts',dir),'utf8');
  const field='passives:weeklyPassives(p)';
  assert.equal(source.split(field).length,2,'Review GameSession.formalOptions before repeating SIM-02');
  const {outputFiles}=await build({
    stdin:{contents:source.replace(field,'passives:emptyPassives()'),loader:'ts',resolveDir:fileURLToPath(dir)},
    bundle:true,platform:'node',format:'esm',write:false,
  });
  const module=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
  return module.GameSession;
}

const Trial=await trialSession();
const now=Date.parse('2026-12-15T12:00:00+08:00');
const invitation=encodeCampaign({
  topology:{version:4,template:'pass',seed:202},durationMs:240000,difficulty:'beginner',
  engagementVersion:1,tuningVersion:1,aiVersion:2,passives:{farming:5,logistics:4,fortification:2},
});
function profile(n){
  const p=freshProfile(now,'sim-02');
  p.tutorialFirstWins=['L01'];p.firstDragCompleted=true;
  p.rankPoints=p.highestRankPoints=330;
  p.conquest={inherited:3,best:{}};
  syncUnlocks(p);
  p.passiveLevels={farming:n,logistics:n,fortification:n};
  p.cosmetics.lifetimePassives={...p.passiveLevels};
  p.extraPassiveLevels={stratagem:n,bulwark:n,spoils:n};
  return p;
}
async function memory(p){
  const slots=new Map();
  const storage={
    async read(key){return slots.get(key)??null;},
    async write(key,value){slots.set(key,value);},
    async remove(){assert.fail('Unexpected storage removal');},
  };
  await new SaveStore(storage).save(p,now);
  return storage;
}
const player=b=>factionOf(b,'P');
function opening(b){
  const home=b.camps.find(c=>c.owner==='P'),f=player(b);
  return {
    troopsPerSecond:asNumber(productionRate(b,home,f,0)),capacity:campCapacity(home,f),
    upgrade:upgradeRule(b,home,f).threshold,speed:movementSpeed(b,home,f),
    marchSpeed:movementSpeed(b,home,f,true),marchCooldownMs:tacticCooldown(b,'march'),
  };
}

async function start(Session,scenario,n){
  const p=profile(n),levels=weeklyPassives(p),events=[];
  let notice='';
  const s=new Session({storage:await memory(p),now:()=>now,random:()=>.3,
    notify:text=>{notice=text;},events:batch=>events.push(...batch)});
  await s.load();
  assert.equal(s.error,'');
  s.selectDuration(180000);s.selectDifficulty('normal');
  if(scenario==='daily')assert.ok(s.openDailyPreparation());
  else if(scenario==='friend')assert.ok(s.importCampaign(invitation));
  else assert.ok(s.selectMap(scenario,'preset'));
  const preview=s.formalPreview;
  assert.ok(await s.startFormal(),s.error||notice);
  const b=s.match.battle;
  assert.deepEqual({...preview,id:b.id},b);
  assert.deepEqual(player(b).passives,Session===Trial?emptyPassives():levels);
  assert.deepEqual(weeklyPassives(s.profile),levels);
  assert.equal(s.match.challengeCode,scenario==='friend'?invitation:undefined);
  assert.equal(!!b.dailyAffix,scenario==='daily');
  return {s,events,reason:()=>notice};
}

// Record a policy once per reference profile. All replays attempt the same
// payloads at the same times, even after losing a required source or target.
async function play(run,trace){
  const {s,events,reason}=run,failed=[],inputs=trace??[];
  const initial=s.match.battle,metrics=opening(initial);
  let index=0;
  for(let at=0;at<initial.deadlineMs&&s.page==='battle';at+=250){
    assert.equal(s.match.battle.gameMs,at);
    if(!trace&&at%3500===0){
      const action=chooseAiAction(cloneBattle(s.match.battle),'P');
      if(action){
        const {sequence,faction,...input}=action;
        inputs.push({at,input});
      }
    }
    if(inputs[index]?.at===at){
      const {input}=inputs[index++];
      if(!await s.action(input))failed.push({at,input,reason:reason()});
      assert.equal(s.error,'');
    }
    s.tick(250);
    while(s.busy)await new Promise(resolve=>setImmediate(resolve));
    assert.equal(s.error,'');
  }
  assert.equal(s.page,'result');
  const r=s.profile.latestResult;
  assert.ok(r.playerDispatched);
  const result={...scoreOf(r.result),merit:r.rankDeltaApplied,choices:r.fixedChoices,dailyMerit:r.daily?.merit,
    firstCaptureMs:events.find(e=>e.type==='capture'&&e.faction==='P')?.atMs??null,
    casts:r.review.casts,kinds:r.review.kinds,stats:r.review.strategyStats,failed,afterEnd:inputs.length-index};
  return {metrics,result,inputs};
}

// Exercise the same pending offer in two independent stores. The trial must
// preserve old battles even when creating a new one would give zero layers.
async function checkEntitlements(Session){
  const p=profile(2),monday=nextWeekAt(p.weekId);
  p.qualifiedArenaWins=3;p.formalCompleted=15;
  p.choice={choiceId:'offer',matchId:'finished',kind:'passive',grantQuantity:1,
    weekId:p.weekId,state:'pending',selected:null,candidateIds:['farming'],unlockSnapshot:p.unlockedPassives};
  let clock=monday-1000;
  const options={storage:await memory(p),now:()=>clock,random:()=>0,events:()=>{},notify:()=>{}};
  const s=new Session(options);
  await s.load();
  assert.equal(await s.startFormal(),false);
  await s.claim('logistics');
  assert.deepEqual(s.profile.choice,p.choice);
  const write=options.storage.write;
  options.storage.write=async()=>{throw Error('simulated full storage');};
  await s.claim('farming');
  assert.equal(s.recoveryKind,'write');
  options.storage.write=write;
  await s.load();
  assert.deepEqual(s.profile.choice,p.choice);
  await s.claim('farming');await s.claim('farming');await s.load();
  assert.equal(s.profile.choice.state,'claimed');
  assert.equal(s.profile.passiveLevels.farming,3);
  assert.equal(s.profile.cosmetics.lifetimePassives.farming,3);
  assert.ok(bannerOpen(s.profile.cosmetics,'farming'));

  const expiring=new Session({...options,storage:await memory(p)});
  await expiring.load();
  clock=monday;
  await expiring.claim('farming');
  assert.equal(expiring.profile.choice.state,'expired');
  assert.equal(expiring.profile.weeklyHonors.appliedMerit,51);
  assert.equal(expiring.profile.cosmetics.lifetimePassives.farming,2);

  clock=monday-1000;
  const current=new GameSession(options);
  await current.load();
  assert.ok(await current.startFormal());
  const home=current.match.battle.camps.find(c=>c.owner==='P');
  assert.ok(await current.action({kind:'card',cardId:'mobilize',targetId:home.id}));
  await current.pause();
  const paused=structuredClone(current.match);
  clock=monday;
  await s.load();
  assert.deepEqual(s.match,paused);
  assert.equal(s.profile.weeklyHonors.appliedMerit,54);
  assert.deepEqual(weeklyPassives(s.profile),emptyPassives());
  assert.equal(await s.acknowledgeWeeklyHonors(s.profile.weekId),false);
  assert.ok(await s.acknowledgeWeeklyHonors(p.weekId));
  assert.ok(await s.acknowledgeWeeklyHonors(p.weekId));
  await s.load();
  assert.equal(s.profile.passiveLevels.farming,1);
  assert.equal(s.profile.cosmetics.lifetimePassives.farming,4);
  assert.equal(s.profile.rankPoints,p.rankPoints+54);
  assert.deepEqual(s.profile.unlockedPassives,p.unlockedPassives);
  assert.deepEqual(s.match,paused);
  await s.resume();
  assert.equal(s.page,'battle');
  assert.deepEqual(player(s.match.battle),player(paused.battle));
  return {expiredMerit:expiring.profile.weeklyHonors.appliedMerit,claimedMerit:s.profile.weeklyHonors.appliedMerit,
    starter:s.profile.weeklyHonors.starterBonus,lifetime:s.profile.cosmetics.lifetimePassives.farming,
    resumedLayers:player(s.match.battle).passives};
}

const entitlements=await checkEntitlements(GameSession);
assert.deepEqual(await checkEntitlements(Trial),entitlements);
const cases=[];
for(const scenario of ['radial','pass','poisson','daily','friend']){
  const reference=(await start(GameSession,scenario,0)).s.match.battle;
  const {ruleRevision,topology,ai,pace,dailyAffix}=reference;
  for(const origin of [0,3]){
    const source=await start(GameSession,scenario,origin);
    const original=structuredClone(source.s.profile);
    const record=await play(source);
    const rows=[];
    for(const n of [0,1,2,3]){
      const live=n===origin?null:await start(GameSession,scenario,n);
      const trial=await start(Trial,scenario,n);
      const normalized=structuredClone(live?.s.profile??original);
      player(normalized.activeMatch.battle).passives=emptyPassives();
      assert.deepEqual(normalized,trial.s.profile);
      assert.deepEqual(trial.s.match.battle,reference);
      const on=live?await play(live,record.inputs):record;
      const off=await play(trial,record.inputs);
      if(n===0)assert.deepEqual(on,off);
      else assert.deepEqual(off.result,rows[0].off);
      rows.push({n,on:on.result,off:off.result,opening:on.metrics});
    }
    cases.push({scenario,ruleRevision,topology,ai,pace,dailyAffix,deck:player(reference).orders.equipped,origin,inputs:record.inputs,rows});
  }
}
console.log(JSON.stringify({now,entitlements,cases},null,2));
