import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {envelopeFor,SLOT_KEYS} from '../src/app/storage.ts';
import {advanceBattle,applyBattleAction,factionOf} from '../src/core/battle.ts';
import {weaponInterval,weaponOf} from '../src/core/city-abilities.ts';
import {neighbors} from '../src/core/maps.ts';
import {freshProfile,generateRewards,rewardIdOf,type Profile} from '../src/core/progress.ts';
import {SELECTABLE_ACTIVE_IDS} from '../src/core/tactics.ts';
import {AD_CONFIG,type AdOutcome,type AdService} from '../src/platform/ads.ts';

const now=1_800_000_000_000;
function result(won:boolean){
  const p=freshProfile(now,'video');
  p.nextMatchSequence=2;p.recentResults=[won];p.careerWins=won?1:0;p.wonBefore=won;
  p.latestResult={matchId:'video-1',won,firstWin:won,claimed:null,sides:2,cities:7,atMs:42000};
  if(won)p.choice={id:'video-1',options:generateRewards(true,0,()=>.8)};
  return p;
}
function fixture(t:test.TestContext,profile?:Profile,enabled=true){
  const before={...AD_CONFIG};
  Object.assign(AD_CONFIG,{enabled,rewardedVideoUnitId:'win',assistVideoUnitId:'loss',battleVideoUnitId:'battle',interstitialUnitId:'break'});
  t.after(()=>{Object.assign(AD_CONFIG,before);});
  const slots=new Map<string,string>(),notices:string[]=[];
  if(profile)slots.set(SLOT_KEYS[1],JSON.stringify(envelopeFor(profile,1,now)));
  const state={now,fail:false,videos:0,breaks:0,writes:0};
  const ads:AdService={mode:'mock',async watch(){state.videos++;return 'completed';},
    async showInterstitial(canShow){assert.ok(canShow?.());state.breaks++;return true;}};
  const open=async()=>{
    const s=new GameSession({ads,now:()=>state.now,random:()=>.82,events(){},notify:text=>notices.push(text),
      storage:{async read(k){return slots.get(k)??null;},async remove(k){slots.delete(k);},
        async write(k,v){if(state.fail)throw Error('disk full');slots.set(k,v);state.writes++;}}});
    await s.load();return s;
  };
  return {open,state,ads,notices,slots};
}

// Finish by actually losing the player's last city. The session must count only
// a committed settlement, never the start, pause, restart or forfeit.
async function defeat(s:GameSession){
  if(!s.match)assert.ok(await s.startFormal());
  const b=s.match!.battle;
  const target=b.camps.find(c=>c.owner==='P')!;
  const source=b.camps.find(c=>!c.owner&&neighbors(b,target.id).includes(c.id))!;
  source.owner='E1';source.garrison=50;target.garrison=1;
  const weapon=weaponOf(b,source);
  source.nextShotAtMs=weapon?weapon==='fire'?0:weaponInterval(weapon,source.tier):null;
  assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'E1',sequence:1,sourceId:source.id,targetId:target.id}).ok);
  advanceBattle(b,b.armies[0]!.arrivalAtMs-1);s.tick(1);
  while(s.busy)await new Promise(resolve=>setImmediate(resolve));
  assert.equal(s.page,'result',s.error);assert.equal(s.profile!.latestResult!.won,false);
}

test('disabled ads never touch the service, save counters or add an extra write',async t=>{
  const {open,state}=fixture(t,undefined,false),s=await open();
  for(let i=0;i<4;i++){
    await defeat(s);assert.equal(s.canAssistReplay,false);assert.equal(await s.assistReplay(),false);
    const writes=state.writes;
    await s.acknowledge();assert.equal(state.writes,writes+1);
    assert.ok(!('adBreak' in s.profile!));
  }
  assert.equal(state.breaks,0);assert.equal(state.videos,0);
  const win=fixture(t,result(true),false),won=await win.open();
  assert.equal(won.canRerollRewards,false);assert.equal(await won.rerollRewards(),false);
  assert.equal(win.state.videos,0);assert.equal(win.state.writes,0);
});

test('a single enabled video does not activate other placements or accrue interstitial credit',async t=>{
  const {open,state}=fixture(t),s=await open();
  Object.assign(AD_CONFIG,{interstitialUnitId:'',battleVideoUnitId:' ',assistVideoUnitId:''});
  assert.ok(await s.startFormal());await s.pause();
  assert.deepEqual(s.battleOffers,[]);assert.equal(await s.requestBattleCard('recall'),false);
  await s.resume();await defeat(s);
  assert.equal(s.canAssistReplay,false);assert.equal(await s.assistReplay(),false);
  await s.acknowledge();assert.equal(s.profile!.adBreak,undefined);
  assert.equal(state.breaks,0);assert.equal(state.videos,0);
});

test('the paused video grants one usable order on this field, never changing the saved inventory or next deck',async t=>{
  const {open,state,ads}=fixture(t),s=await open();
  s.profile!.strategies.feint.charges=0;assert.ok(await s.startFormal());
  assert.equal(await s.requestBattleCard('rampart'),false);
  await s.pause();
  const matchId=s.match!.battle.id,stock=structuredClone(s.profile!.strategies),writes=state.writes;
  const close=Promise.withResolvers<AdOutcome>();
  ads.watch=(placement,id)=>{
    assert.equal(placement,'battle');assert.equal(id,matchId+':battle');state.videos++;return close.promise;
  };
  assert.equal(await s.requestBattleCard('supply'),false);
  assert.equal(await s.requestBattleCard('rampart','feint'),false);
  const first=s.requestBattleCard('rampart');
  assert.equal(await s.requestBattleCard('recall'),false);
  await s.suspend();await s.resume();s.tick(250);
  assert.equal(s.page,'pause');assert.equal(s.match!.battle.gameMs,0);
  assert.equal(state.videos,1);assert.equal(state.writes,writes);
  close.resolve('completed');assert.equal(await first,true);
  assert.equal(state.writes,writes+1);assert.deepEqual(s.battleOffers,[]);
  assert.equal(await s.requestBattleCard('recall'),false);
  const restored=await open();assert.deepEqual(restored.profile,s.profile);
  assert.equal(await restored.requestBattleCard('recall'),false);
  AD_CONFIG.enabled=false;
  await restored.resume();
  const city=restored.match!.battle.camps.find(c=>c.owner==='P')!;
  assert.ok(await restored.action({kind:'card',cardId:'rampart',targetId:city.id}));
  assert.equal(restored.match!.battle.maneuverUses!.rampart,1);
  assert.deepEqual(restored.profile!.strategies,stock);
  await restored.pause();assert.ok(await restored.restart());
  assert.notEqual(restored.match!.battle.id,matchId);
  assert.equal(restored.match!.temporaryCard,undefined);
  assert.deepEqual(factionOf(restored.match!.battle,'P')!.orders!.equipped,[]);
});

test('a day pass and charges share one slot, stay free through expiry in the match, then use one charge next match',async t=>{
  const {open,state}=fixture(t),s=await open();
  s.profile!.strategies.feint={charges:3,expiresAtMs:now+100,passKind:'day'};
  assert.ok(await s.startFormal());await s.pause();
  assert.ok(await s.requestBattleCard('recall'));
  const use=async()=>{
    const b=s.match!.battle;
    assert.equal(factionOf(b,'P')!.orders!.equipped.filter(id=>id==='feint').length,1);
    assert.ok(await s.action({kind:'card',cardId:'feint',targetId:b.camps.find(c=>c.owner==='E1')!.id}));
  };
  state.now+=101;await s.resume();await use();
  assert.equal(s.profile!.strategies.feint.charges,3);
  await s.pause();assert.ok(await s.restart());await use();
  assert.equal(s.profile!.strategies.feint.charges,2);
});

test('aborted, stale and unsaved battle rewards never alter the paused deck',async t=>{
  const {open,ads,state}=fixture(t),s=await open();
  assert.ok(await s.startFormal());await s.pause();
  const before=structuredClone(s.profile),writes=state.writes;
  for(const outcome of ['cancelled','unavailable','disabled','new-id','reload'] as const){
    const close=Promise.withResolvers<AdOutcome>();
    ads.watch=()=>close.promise;
    const pending=s.requestBattleCard('recall');
    if(outcome==='disabled')AD_CONFIG.enabled=false;
    if(outcome==='new-id')AD_CONFIG.battleVideoUnitId='other';
    if(outcome==='reload')await s.load();
    close.resolve(outcome==='cancelled'||outcome==='unavailable'?outcome:'completed');
    assert.equal(await pending,false);assert.equal(s.adPending,false);
    assert.equal(state.writes,writes);assert.deepEqual(s.profile,before);
    AD_CONFIG.enabled=true;AD_CONFIG.battleVideoUnitId='battle';
  }
  ads.watch=async()=>'completed';state.fail=true;
  assert.equal(await s.requestBattleCard('recall'),false);
  assert.equal(s.page,'recovery');assert.deepEqual(s.profile,before);
  state.fail=false;assert.deepEqual((await open()).profile,before);
});

test('returning home after a battle reward skips the interstitial even across two reloads',async t=>{
  const {open,state}=fixture(t),s=await open();
  s.profile!.adBreak={games:2,lastAtMs:0};
  assert.ok(await s.startFormal());await s.pause();assert.ok(await s.requestBattleCard('recall'));
  const resumed=await open();await resumed.resume();await defeat(resumed);
  const result=await open();
  assert.equal(result.profile!.latestResult!.battleVideo,true);
  assert.equal(result.profile!.adBreak!.games,3);
  await result.acknowledge();assert.equal(state.breaks,0);assert.equal(result.page,'home');
  await defeat(result);await result.acknowledge();assert.equal(state.breaks,1);
});

test('a completed draw replaces the whole batch once across reload and cannot stack with an interstitial',async t=>{
  const p=result(true);p.adBreak={games:3,lastAtMs:0};
  const {open,state}=fixture(t,p),s=await open();
  assert.equal(await s.assistReplay(),false);
  assert.deepEqual(await Promise.all([s.rerollRewards(),s.rerollRewards()]),[true,false]);
  assert.equal(state.writes,1);assert.equal(s.canRerollRewards,false);
  const reload=await open();assert.deepEqual(reload.profile,s.profile);
  assert.equal(await reload.rerollRewards(),false);assert.equal(state.videos,1);
  assert.equal(await reload.claim(rewardIdOf(p.choice!.options[0]!)),false);
  await reload.acknowledge(rewardIdOf(reload.profile!.choice!.options[0]!));
  assert.equal(reload.page,'home');assert.equal(state.breaks,0);
});

test('failed and interrupted videos do not consume a reward or change the saved result',async t=>{
  const {open,ads,notices,state}=fixture(t,result(true)),s=await open(),before=structuredClone(s.profile);
  for(const outcome of ['cancelled','unavailable','throws'] as const){
    ads.watch=async()=>{if(outcome==='throws')throw Error('native error');return outcome;};
    assert.equal(await s.rerollRewards(),false);assert.equal(s.adPending,false);
    assert.deepEqual(s.profile,before);assert.equal(state.writes,0);
    assert.match(notices.at(-1)!,outcome==='cancelled'?/未看完/:/稍后再试/);
  }
  ads.watch=async()=>'completed';assert.ok(await s.rerollRewards());
});

test('a stale completion after a reload or switch-off cannot consume the receipt',async t=>{
  const {open,ads,state}=fixture(t,result(false)),s=await open();
  for(const change of ['reload','disable']){
    let close!:(value:AdOutcome)=>void;
    ads.watch=()=>new Promise(resolve=>{close=resolve;});
    const pending=s.assistReplay();assert.equal(s.adPending,true);
    assert.equal(await s.replay(),false);await s.acknowledge();assert.equal(s.page,'result');
    if(change==='reload')await s.load();else AD_CONFIG.enabled=false;
    close('completed');assert.equal(await pending,false);assert.equal(s.busy,0);
    assert.equal(state.writes,0);assert.deepEqual(s.profile,result(false));
  }
});

test('assist grants and equips one charge on the new field with no change to troops or extra save',async t=>{
  const {open,state}=fixture(t),s=await open();
  s.profile!.strategies.feint.charges=0;await defeat(s);
  const old=structuredClone(s.profile!),writes=state.writes;
  assert.equal(await s.rerollRewards(),false);
  assert.deepEqual(await Promise.all([s.assistReplay(),s.assistReplay()]),[true,false]);
  assert.equal(state.writes,writes+1);assert.equal(state.videos,1);assert.equal(s.page,'battle');
  assert.notEqual(s.preview.seed,old.lastField!.seed);
  assert.deepEqual(s.profile!.recentResults,old.recentResults);assert.equal(s.profile!.latestResult,null);
  const granted=SELECTABLE_ACTIVE_IDS.filter(id=>s.profile!.strategies[id].charges!==old.strategies[id].charges);
  assert.equal(granted.length,1);assert.deepEqual(s.strategyLoadout,granted);
  assert.equal(s.profile!.strategies[granted[0]!].charges,1);
  assert.equal(s.match!.battle.camps.find(c=>c.owner==='P')!.garrison,20);
  const reload=await open();assert.equal(reload.page,'pause');
  assert.deepEqual(reload.strategyLoadout,granted);assert.equal(await reload.assistReplay(),false);
});

for(const won of [true,false])test('a failed ad reward write rolls back both inventory and navigation, win='+won,async t=>{
  const p=result(won),{open,state}=fixture(t,p),s=await open();
  state.fail=true;assert.equal(await (won?s.rerollRewards():s.assistReplay()),false);
  assert.equal(s.page,'recovery');assert.equal(s.recoveryKind,'write');assert.deepEqual(s.profile,p);
  state.fail=false;const restored=await open();assert.equal(restored.page,'result');assert.deepEqual(restored.profile,p);
});

test('interstitial requires three natural results and over three minutes, survives reload and skips direct replay',async t=>{
  const {open,state}=fixture(t);let s=await open();
  assert.ok(await s.startFormal());await s.pause();assert.ok(await s.restart());await s.forfeit();
  assert.equal(s.profile!.adBreak,undefined);
  await defeat(s);await s.acknowledge();assert.equal(state.breaks,0);
  await defeat(s);assert.ok(await s.replay());await defeat(s);assert.equal(state.breaks,0);
  s=await open();await s.acknowledge();assert.equal(state.breaks,1);
  s=await open();assert.deepEqual(s.profile!.adBreak,{games:0,lastAtMs:now});
  state.now+=180000;
  for(let i=0;i<3;i++){await defeat(s);await s.acknowledge();assert.equal(state.breaks,1);}
  state.now++;await defeat(s);await s.acknowledge();assert.equal(state.breaks,2);
  state.now+=180001;await defeat(s);await s.acknowledge();assert.equal(state.breaks,2);
});

test('failed or slow interstitial never blocks leaving home or surfaces in the next battle',async t=>{
  const p=result(false);p.adBreak={games:3,lastAtMs:0};
  const {open,ads}=fixture(t,p),s=await open();
  ads.showInterstitial=async()=>{throw Error('no fill');};
  await s.acknowledge();assert.equal(s.page,'home');assert.deepEqual(s.profile!.adBreak,p.adBreak);
  await defeat(s);
  let ready!:()=>void;
  ads.showInterstitial=canShow=>new Promise(resolve=>{ready=()=>{assert.equal(canShow!(),false);resolve(false);};});
  const returning=s.acknowledge();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(s.page,'home');assert.ok(await s.startFormal());
  ready();await returning;assert.equal(s.page,'battle');
});
