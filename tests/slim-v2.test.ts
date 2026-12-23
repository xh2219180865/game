import assert from 'node:assert/strict';
import test from 'node:test';
import {DAILY_BUFF_IDS,MAX_DAILY_BUFF_STACKS,isDailyBuffId,localDayKey} from '../src/core/daily-buffs.ts';
import {neighbors} from '../src/core/maps.ts';
import {GameSession} from '../src/app/session.ts';
import {checksum,SLOT_KEYS} from '../src/app/storage.ts';
import {validateProfile} from '../src/app/validation.ts';
import {advanceBattle,applyBattleAction,createBattle,factionOf} from '../src/core/battle.ts';
import {weaponInterval,weaponOf} from '../src/core/city-abilities.ts';
import {movementSpeed,productionRate} from '../src/core/config.ts';
import {DECISIVE_SPEED,DECISIVE_START_MS,decisiveSiegePercent} from '../src/core/pace.ts';
import {asNumber} from '../src/core/fraction.ts';
import {availableStrategies,claimChoice,DAY_MS,freshProfile,generateRewards,rewardIdOf,settleMatch,strategyLoadoutOf,type Reward} from '../src/core/progress.ts';
import {SELECTABLE_ACTIVE_IDS as cards,validStrategyLoadout} from '../src/core/tactics.ts';

function harness(){
  const slots=new Map<string,string>();
  const state={now:1_800_000_000_000,fail:false};
  const make=()=>new GameSession({
    storage:{async read(k){return slots.get(k)??null;},async write(k,v){if(state.fail)throw Error('full');slots.set(k,v);},async remove(k){slots.delete(k);}},
    now:()=>state.now,random:()=>.694,events:()=>{},notify:()=>{}
  });
  return {make,state,slots};
}
async function idle(s:GameSession){while(s.busy)await new Promise(resolve=>setImmediate(resolve));}
test('fresh match has a two-use fire attack, uses the preview, and only the first match shows guidance',async()=>{
  const s=harness().make();await s.load();
  assert.deepEqual(s.available,['feint']);const preview=s.preview;assert.equal(preview.template,'pass');
  assert.ok(await s.startFormal());assert.ok(s.match!.firstBattle);assert.deepEqual(s.match!.battle.topology,preview);
  assert.deepEqual(factionOf(s.match!.battle,'P')!.orders!.equipped,['feint']);
  assert.equal(s.profile!.strategies.feint.charges,2);
  const home=s.match!.battle.camps.find(c=>c.owner==='P')!.id;
  assert.equal(await s.action({kind:'card',cardId:'supply',targetId:home}),false);
  await s.forfeit();assert.ok(await s.startFormal());assert.equal(s.match!.firstBattle,false);
  assert.equal(s.profile!.choice,null);
});
test('all active cards and daily buffs open automatically despite an old empty manual deck',async()=>{
  const {make,state}=harness(),s=make();await s.load();
  const p=s.profile!;p.manualLoadout=true;p.strategyLoadout=[];p.strategies.feint.charges=0;
  for(const [index,id] of cards.entries()){
    p.strategies[id].charges=1;
    assert.deepEqual(s.strategyLoadout,cards.slice(0,index+1));
  }
  assert.ok(validStrategyLoadout([...cards]));
  assert.equal(validStrategyLoadout(['march','march']),false);
  assert.equal(validStrategyLoadout(['unknown']),false);
  p.dailyBuffs={dayKey:localDayKey(state.now),stacks:{prod:2,guard:1}};
  await s.setting('music');
  const reload=make();await reload.load();assert.ok(await reload.startFormal());
  assert.deepEqual(reload.match!.battle.playerBuffs,{prod:2,guard:1});
  assert.deepEqual(factionOf(reload.match!.battle,'P')!.orders!.equipped,cards);
  assert.deepEqual(reload.profile!.strategies,p.strategies);
  const targetId=reload.match!.battle.camps.find(c=>c.owner==='P')!.id;
  assert.ok(await reload.action({kind:'card',cardId:'supply',targetId}));
  await reload.pause();state.now+=DAY_MS;
  const resumed=make();await resumed.load();
  assert.deepEqual(resumed.profile!.strategyLoadout,cards);
  assert.deepEqual(resumed.match!.battle.playerBuffs,{prod:2,guard:1});
  await resumed.restart();
  assert.deepEqual(resumed.profile!.strategyLoadout,cards.filter(id=>id!=='supply'));
  assert.deepEqual(resumed.dailyBuffs,{});
  validateProfile(resumed.profile);
});
test('a free choice joins the next battle alongside existing stock',async()=>{
  const s=harness().make();await s.load();
  const p=s.profile!,id=p.generation+'-1';
  p.nextMatchSequence=2;p.manualLoadout=true;p.strategyLoadout=['feint'];
  p.wonBefore=true;p.careerWins=1;p.latestResult={matchId:id,sides:4,cities:9,atMs:1000,claimed:null,won:true,firstWin:true};
  p.choice={id,options:[{cardId:'supply',kind:'charges',charges:2},{cardId:'feint',kind:'charges',charges:3},{buffId:'prod',kind:'daily'}]};
  s.page='result';validateProfile(p);
  assert.ok(await s.replay('supply'));
  assert.deepEqual(factionOf(s.match!.battle,'P')!.orders!.equipped,['supply','feint']);
  assert.equal(s.profile!.strategies.supply.charges,2);
});
test('formal start reserves access, pass priority survives pause and cold resume after expiry',async()=>{
  const {make,state}=harness(),s=make();await s.load();
  s.profile!.strategies.supply.charges=1;
  s.profile!.strategies.march={charges:2,expiresAtMs:state.now+100};
  s.profile!.strategies.feint={charges:0,expiresAtMs:state.now+1};
  assert.deepEqual(await Promise.all([s.startFormal(),s.startFormal()]),[true,false]);
  const paid=structuredClone(s.profile!.strategies);
  assert.equal(paid.supply.charges,1);assert.equal(paid.march.charges,2);
  await s.pause();state.now+=DAY_MS;
  const r=make();await r.load();assert.equal(r.page,'pause');await r.resume();
  assert.deepEqual(r.available,['march','supply']);
  assert.deepEqual(factionOf(r.match!.battle,'P')!.orders!.equipped,['march','supply','feint']);
  const targetId=r.match!.battle.camps.find(c=>c.owner==='P')!.id;
  assert.ok(await r.action({kind:'card',cardId:'supply',targetId}));
  paid.supply.charges=0;
  assert.ok(await r.action({kind:'card',cardId:'feint',targetId:r.match!.battle.camps.find(c=>c.owner==='E1')!.id}));
  await r.pause();await r.resume();assert.deepEqual(r.profile!.strategies,paid);
  await r.forfeit();assert.ok(await r.startFormal());assert.equal(r.profile!.strategies.march.charges,2);
});
test('failed start cannot spend a charge or leak a battle',async()=>{
  const {make,state}=harness(),s=make();await s.load();s.profile!.strategies.march.charges=2;
  await s.setting('music');state.fail=true;
  assert.equal(await s.startFormal(),false);assert.equal(s.page,'recovery');assert.equal(s.match,null);
  const reload=make();await reload.load();assert.equal(reload.profile!.strategies.march.charges,2);
});
test('active charge rewards stack independently and legacy timed passes still expire cleanly',()=>{
  const p=freshProfile(1,'clock');
  function grant(reward:Reward,now:number){
    p.latestResult={matchId:'win',sides:4,cities:9,won:true,firstWin:false,atMs:50,claimed:null};
    p.choice={id:'win',options:[reward]};
    const id=rewardIdOf(reward);
    assert.ok(claimChoice(p,'win',id,now));assert.equal(claimChoice(p,'win',id,now),false);
  }
  p.strategies.march={charges:0,expiresAtMs:10+DAY_MS,passKind:'day'};
  assert.deepEqual(availableStrategies(p,10+DAY_MS-1),['march','feint']);assert.deepEqual(strategyLoadoutOf(p,10+DAY_MS),['feint']);
  for(const charges of [2,3] as const)grant({cardId:'march',kind:'charges',charges},10+DAY_MS+2);
  assert.equal(p.strategies.march.charges,5);
  grant({buffId:'prod',kind:'daily'},10+DAY_MS+3);
  grant({buffId:'prod',kind:'daily'},10+DAY_MS+4);
  assert.equal(p.dailyBuffs?.stacks.prod,2);
});
test('only the lifetime first win guarantees a daily buff, repeats have a rising daily chance',()=>{
  for(let i=0;i<100;i++){
    const first=generateRewards(true,0,()=>i/100),repeat=generateRewards(false,0,()=>i/100);
    for(const options of [first,repeat]){
      assert.equal(options.length,3);
      assert.equal(new Set(options.map(rewardIdOf)).size,3);
      assert.ok(options.some(o=>o.kind==='charges'&&[2,3].includes(o.charges)));
    }
    assert.ok(first.some(o=>o.kind==='daily'));
    assert.equal(repeat[0]!.kind,i<35?'daily':'charges');
  }
  assert.equal(generateRewards(false,3,()=>.58)[0]!.kind,'daily');
  assert.equal(generateRewards(false,5,()=>.99)[0]!.kind,'daily');
});
test('AI cards match actual deployment, forged formal snapshots reject',async()=>{
  const s=harness().make();await s.load();
  s.profile!.strategies.feint.charges=0;
  for(let i=0;i<=cards.length;i++){
    for(const key of cards.slice(0,i))s.profile!.strategies[key].charges=1;
    assert.ok(await s.startFormal());
    const b=s.match!.battle;
    for(const f of b.factions)if(f.id!=='P')assert.equal(f.orders!.equipped.length,Math.min(3,Math.ceil(i/2)));
    const bad=structuredClone(s.profile!);
    factionOf(bad.activeMatch!.battle,'E1')!.orders!.equipped=['recall'];
    assert.throws(()=>validateProfile(bad),/电脑策略卡/);
    await s.forfeit();
  }
});
test('decisive siege follows the arrival clock, steps every 15 seconds and caps at 50%',()=>{
  for(const [gameMs,pct] of [[74999,0],[75000,20],[89999,20],[90000,30],[104999,30],[105000,40],
    [119999,40],[120000,50],[3600000,50]] as const){
    assert.equal(decisiveSiegePercent({gameMs}),pct);
  }
});

for(const faction of ['P','E1'] as const)test('decisive infantry thresholds, ties and neutral targets for '+faction,()=>{
  const enemy=faction==='P'?'E1':'P';
  function assault(at:number,troops:number,defenders=10,neutral=false){
    const b=createBattle('A02',{id:'siege',topology:{version:12,template:'pass',seed:100}});
    const source=b.camps.find(c=>c.owner===faction)!;
    const target=b.camps.find(c=>c.type==='barracks'&&!c.owner&&neighbors(b,source.id).includes(c.id))!;
    source.garrison=troops*2;
    assert.ok(applyBattleAction(b,{kind:'dispatch',faction,sequence:1,sourceId:source.id,targetId:target.id}).ok);
    // Isolate the last millisecond of the march from production and AI decisions.
    b.gameMs=at-1;b.armies[0]!.arrivalAtMs=at;
    target.owner=neutral?null:enemy;target.garrison=defenders;
    const events=advanceBattle(b,at);
    assert.ok(events.some(e=>e.type==='arrival'&&e.amount===troops));
    return target;
  }
  for(const [at,minimum] of [[74999,11],[75000,10],[90000,9],[105000,8],[120000,8]] as const){
    assert.equal(assault(at,minimum-1).owner,enemy);
    assert.equal(assault(at,minimum).owner,faction);
  }
  const tie=assault(120000,1,1);
  assert.equal(tie.owner,enemy);assert.equal(tie.garrison,0);
  assert.equal(assault(120000,10,10,true).owner,null);
  assert.equal(assault(120000,11,10,true).owner,faction);
});

test('unlimited battle runs past four minutes, crossing decisive start changes production and new dispatches only',()=>{
  const b=createBattle('A01',{id:'long'}),p=factionOf(b,'P')!,c=b.camps[0]!;
  const rate=(at:number)=>asNumber(productionRate(b,c,p,at));
  assert.ok(Math.abs(rate(DECISIVE_START_MS)/rate(DECISIVE_START_MS-1)-1.25)<1e-10);
  advanceBattle(b,DECISIVE_START_MS-1);const speed=movementSpeed(b,c,p);
  assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,sourceId:c.id,targetId:'A01-N2'}).ok);
  advanceBattle(b,DECISIVE_START_MS);assert.equal(b.armies[0]!.speed,speed);
  assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:2,sourceId:c.id,targetId:'A01-N4'}).ok);
  assert.equal(b.armies[1]!.speed,speed*DECISIVE_SPEED);advanceBattle(b,300000);
  assert.equal(b.status,'running');assert.equal(b.result,null);
});
test('2x and short 0.35x aim are available in a formal match and paused time is frozen',async()=>{
  const s=harness().make();await s.load();s.profile!.strategies.supply.charges=1;await s.startFormal();
  assert.ok(s.toggleFastForward());s.tick(200);assert.equal(s.match!.battle.gameMs,400);
  s.tick(200,true);assert.equal(s.match!.battle.gameMs,470);s.tick(200,false);assert.equal(s.match!.battle.gameMs,870);
  await s.pause();s.tick(200);assert.equal(s.match!.battle.gameMs,870);
});
for(const win of [true,false])test('last-city combat settles naturally, persists and grants exactly one choice on win='+win,async()=>{
  const {make,state}=harness(),s=make();await s.load();await s.startFormal();
  const b=s.match!.battle;
  for(const f of b.factions)f.nextAiAtMs=100000;
  const target=b.camps.find(c=>c.owner===(win?'E1':'P'))!;
  const source=b.camps.find(c=>!c.owner&&neighbors(b,target.id).includes(c.id))!;
  source.owner=win?'P':'E1';source.garrison=50;target.garrison=1;
  const weapon=weaponOf(b,source);
  source.nextShotAtMs=weapon?weapon==='fire'?0:weaponInterval(weapon,source.tier):null;
  assert.ok(applyBattleAction(b,{kind:'dispatch',faction:source.owner,sequence:1,sourceId:source.id,targetId:target.id}).ok);
  const at=b.armies[0]!.arrivalAtMs;
  // A second settlement replaces the previous purchase, even when no daily card has room.
  const finished=structuredClone(s.profile!);
  const battle=finished.activeMatch!.battle;
  advanceBattle(battle,at);
  const previous=finished.generation+'-1';
  finished.nextMatchSequence=3;battle.id=finished.generation+'-2';
  finished.shop={matchId:previous,offers:['march','guard','feint'],purchased:'guard'};
  const other=structuredClone(finished);
  settleMatch(other,battle.id,()=>.99);
  assert.notEqual(other.shop!.matchId,previous);
  assert.equal(other.shop!.purchased,undefined);
  assert.ok(other.shop!.offers.some(isDailyBuffId));
  const lastSlot=structuredClone(finished);
  lastSlot.dailyBuffs={dayKey:localDayKey(state.now),stacks:Object.fromEntries(DAILY_BUFF_IDS.map(id=>[id,MAX_DAILY_BUFF_STACKS]))};
  if(win)lastSlot.dailyBuffs.stacks.prod=MAX_DAILY_BUFF_STACKS-1;
  settleMatch(lastSlot,battle.id,()=>0);
  if(win)assert.ok(lastSlot.choice!.options.some(o=>o.kind==='daily'&&o.buffId==='prod'));
  assert.equal(new Set(lastSlot.shop!.offers).size,3);
  assert.ok(lastSlot.shop!.offers.every(id=>!isDailyBuffId(id)));
  validateProfile(lastSlot);
  for(let t=0;t<at;t+=250){s.tick(250);await idle(s);}
  assert.equal(s.page,'result',s.error);assert.equal(s.profile!.careerWins,win?1:0);assert.equal(s.profile!.latestResult!.won,win);
  assert.equal(s.profile!.latestResult!.atMs,at);
  assert.equal(s.profile!.coins,win?11:1);
  assert.deepEqual(s.profile!.recentResults,[win]);
  const shop=structuredClone(s.profile!.shop!);
  assert.notDeepEqual(shop.offers,other.shop!.offers);
  assert.equal(shop.matchId,b.id);assert.equal(new Set(shop.offers).size,3);
  assert.ok(shop.offers.some(isDailyBuffId)&&shop.offers.some(id=>!isDailyBuffId(id)));
  settleMatch(s.profile!,b.id,()=>assert.fail('duplicate settlement must not reroll'));
  const persisted=make();await persisted.load();assert.deepEqual(persisted.profile!.shop,shop);
  if(win){
    const purchase=structuredClone(persisted.profile!.choice);
    persisted.page='shop';assert.ok(await persisted.buyStrategy(shop.offers.find(id=>!isDailyBuffId(id))!));
    assert.equal(persisted.profile!.coins,1);assert.deepEqual(persisted.profile!.choice,purchase);
    validateProfile(persisted.profile);
  }
  if(!win){
    assert.equal(s.profile!.choice,null);assert.equal(s.profile!.wonBefore,false);
    const reload=make();await reload.load();assert.deepEqual(reload.profile!.recentResults,[false]);
    assert.equal(reload.profile!.coins,1);
    assert.ok(await reload.replay());assert.equal(reload.preview.pool,'relaxed');return;
  }
  const pending=s.profile!.choice!;assert.equal(pending.options.length,3);
  assert.equal(s.profile!.wonBefore,true);assert.ok(s.profile!.latestResult!.firstWin);
  assert.equal(await s.startFormal(),false);
  const reload=make();await reload.load();assert.deepEqual(reload.profile!.choice,pending);
  const wrong=cards.find(id=>pending.options.every(o=>rewardIdOf(o)!==id))!;
  assert.equal(await reload.claim(wrong),false);
  const chosen=pending.options[0]!,card=rewardIdOf(chosen);state.fail=true;assert.equal(await reload.claim(card),false);
  state.fail=false;await reload.load();assert.deepEqual(reload.profile!.choice,pending);
  assert.deepEqual(await Promise.all([reload.claim(card),reload.claim(card)]),[true,false]);
  const next=make();await next.load();assert.equal(next.profile!.choice,null);assert.equal(await next.claim(card),false);
  assert.equal(next.profile!.coins,1);assert.ok(next.profile!.shop?.purchased);
  assert.equal(chosen.kind,'daily');
  if(chosen.kind==='daily')assert.equal(next.dailyBuffs[chosen.buffId],1);
  assert.equal(next.profile!.wonBefore,true);
});
test('v2 imports settings and real wins without importing obsolete inventory or timed results',async()=>{
  const {make,slots,state}=harness();
  const old={schemaVersion:2,rulesetId:'tc-v1',contentVersion:'0.1.0',writtenAt:state.now,revision:7,
    data:{generation:'old',settings:{sound:false},conquest:{best:{radial:{won:true},pass:{won:false}}}}};
  slots.set(SLOT_KEYS[1],JSON.stringify({...old,checksum:checksum(JSON.stringify(old))}));
  const s=make();await s.load();assert.equal(s.page,'home');assert.deepEqual(s.available,[]);
  assert.equal(s.profile!.settings.sound,false);assert.equal(s.profile!.wonBefore,true);
  assert.ok(await s.startFormal());assert.equal(JSON.parse(slots.get(SLOT_KEYS[0])!).schemaVersion,4);
  const reload=make();await reload.load();assert.equal(reload.page,'pause');
});
test('invalid card data and malformed loadouts cannot be persisted',()=>{
  for(const value of [-1,1.1,NaN,Infinity])for(const key of ['charges','expiresAtMs'] as const){
    const p=freshProfile(10,'bad');p.strategies.supply[key]=value;assert.throws(()=>validateProfile(p));
  }
  const p=freshProfile(10,'bad');p.strategyLoadout=['supply','supply'];assert.throws(()=>validateProfile(p));
  for(const manualLoadout of [null,0,'true',{}])assert.throws(()=>validateProfile({...freshProfile(10,'bad'),manualLoadout}));
});
test('last charge leaves the combo active but cannot be cast again after cooldown',async()=>{
  const {make}=harness(),s=make();await s.load();
  s.profile!.strategies.supply.charges=1;s.profile!.strategies.rampart.charges=1;
  await s.startFormal();
  const b=s.match!.battle,home=b.camps.find(c=>c.owner==='P')!.id;
  const supply={kind:'card',cardId:'supply',targetId:home} as const;
  assert.ok(await s.action(supply));
  const snap=structuredClone(s.match!.battle);
  const combo=applyBattleAction(snap,{kind:'card',cardId:'rampart',targetId:home,faction:'P',sequence:2});
  assert.ok(combo.ok&&combo.events.some(e=>e.combo==='fortress'));
  assert.equal(await s.action(supply),false);
  assert.ok(await s.action({kind:'dispatch',sourceId:home,targetId:neighbors(b,home)[0]!}));
  for(let i=0;i<112;i++){s.tick(250);await idle(s);}
  assert.equal(await s.action(supply),false);assert.equal(s.profile!.strategies.supply.charges,0);
  const live=s.match!.battle;
  assert.equal(live.maneuverUses?.supply,1);
  assert.ok(!factionOf(live,'P')!.orders!.equipped.includes('supply'));
  assert.equal(applyBattleAction(live,{...supply,faction:'P',sequence:20}).ok,false);
  assert.equal(await s.action({kind:'card',cardId:'mobilize',targetId:home}),false);
});
test('a last march spends only on dispatch, survives reload in flight and cannot be reused',async()=>{
  const {make}=harness(),s=make();await s.load();
  s.profile!.strategies.march.charges=1;
  assert.ok(await s.startFormal());
  const b=s.match!.battle,sourceId=b.camps.find(c=>c.owner==='P')!.id;
  const move={kind:'dispatch',sourceId,targetId:neighbors(b,sourceId)[0]!,march:true} as const;
  assert.equal(await s.action({...move,targetId:sourceId}),false);
  assert.equal(s.profile!.strategies.march.charges,1);
  assert.ok(await s.actions([move,move]));
  assert.equal(s.profile!.strategies.march.charges,0);
  assert.equal(s.match!.battle.maneuverUses?.march,1);
  const restored=make();await restored.load();assert.equal(restored.page,'pause');
  assert.ok(restored.match!.battle.armies.some(a=>a.charging));
  assert.deepEqual(factionOf(restored.match!.battle,'P')!.orders!.equipped,['feint']);
  await restored.resume();assert.equal(await restored.action(move),false);
  assert.equal(restored.match!.battle.armies.length,1);
});
test('a failed final cast keeps the slot and a saved empty slot is cleared on resume',async()=>{
  const {make,state}=harness(),s=make();await s.load();
  s.profile!.strategies.feint.charges=1;assert.ok(await s.startFormal());
  const fire={kind:'card',cardId:'feint',targetId:s.match!.battle.camps.find(c=>c.owner==='E1')!.id} as const;
  state.fail=true;
  assert.equal(await s.action(fire),false);assert.equal(s.profile!.strategies.feint.charges,1);
  assert.deepEqual(factionOf(s.match!.battle,'P')!.orders!.equipped,['feint']);
  state.fail=false;await s.load();await s.resume();assert.ok(await s.action(fire));
  assert.deepEqual(factionOf(s.match!.battle,'P')!.orders!.equipped,[]);
  const forged=structuredClone(s.profile!);forged.strategies.feint.charges=1;
  assert.throws(()=>validateProfile(forged));
  // An in-progress save may still carry the empty slot from the old billing rule.
  factionOf(s.match!.battle,'P')!.orders!.equipped.push('feint');
  await s.pause();const restored=make();await restored.load();assert.equal(restored.page,'pause');
  assert.deepEqual(factionOf(restored.match!.battle,'P')!.orders!.equipped,[]);
  assert.equal(restored.match!.battle.maneuverUses?.feint,1);
});
test('expiration exactly at start falls back to charges and drops expired time-only cards',async()=>{
  const {state,make}=harness(),s=make();await s.load();
  s.profile!.strategies.march={expiresAtMs:state.now+100,charges:2};
  s.profile!.strategies.feint={charges:0,expiresAtMs:state.now+100};
  assert.deepEqual(s.strategyLoadout,['march','feint']);state.now+=100;
  assert.ok(await s.startFormal());assert.equal(s.profile!.strategies.march.charges,2);assert.equal(s.match!.cardKinds!.march,'charges');
  assert.deepEqual(factionOf(s.match!.battle,'P')!.orders!.equipped,['march']);
});
