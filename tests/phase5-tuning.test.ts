import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {validateBattle,validateProfile} from '../src/app/validation.ts';
import {SLOT_KEYS,envelopeFor} from '../src/app/storage.ts';
import {createBattle,advanceBattle,applyBattleAction,factionOf} from '../src/core/battle.ts';
import {chooseAiAction} from '../src/core/ai.ts';
import {campCapacity,passiveBonus,passiveGain,AMBUSH,upgradeRule,productionRate,movementSpeed,milestones} from '../src/core/config.ts';
import {tacticCooldown} from '../src/core/tactics.ts';
import {ambushEntry,placeAmbush,roadId} from '../src/core/maneuvers.ts';
import {asNumber} from '../src/core/fraction.ts';
import {bannerOpen,syncCosmetics,validCosmetics} from '../src/core/cosmetics.ts';
import {claimChoice,freshProfile,nextWeekAt,observeTime,settleMatch,unlockedCards,PASSIVE_IDS} from '../src/core/progress.ts';
import {weeklyMerit} from '../src/core/weekly-honors.ts';
import {defendedDamage} from '../src/core/city-abilities.ts';
import {cardTargetPreview,dispatchPreview,isMarching} from '../src/render/battle-presentation.ts';
import {passiveRewardPreview,STRATEGY_DETAILS} from '../src/render/strategy-pages.ts';
import {weeklyHonorsBody} from '../src/render/weekly-honors-view.ts';
import {GameView} from '../src/render/game.ts';
import {canvasRecorder} from './canvas-recorder.ts';
import type {ActiveCardId,Battle,FactionId} from '../src/core/types.ts';

const now=Date.parse('2026-12-12T12:00:00+08:00');
function battle(tuned=true,level=0){
  const b=createBattle('A01',{id:'trial',ruleRevision:'1.8',firstDragCompleted:true,
    ...(tuned?{tuningVersion:1 as const}:{}),passiveMilestoneVersion:1,engagementVersion:1,
    strategyLoadout:['ambush','recall','march','feint','barrage','supply'],
    passives:{farming:level,logistics:level,fortification:level}});
  for(const f of b.factions)f.nextAiAtMs=90000;
  return b;
}
const camp=(b:Battle,name:string)=>b.camps.find(c=>c.id==='A01-'+name)!;
function cast(b:Battle,cardId:Exclude<ActiveCardId,'march'>,targetId:string,faction:FactionId='P'){
  const result=applyBattleAction(b,{kind:'card',cardId,targetId,faction,sequence:factionOf(b,faction)!.lastActionSequence+1});
  assert.ok(result.ok);return result.events;
}
function send(b:Battle,from:string,to:string,count:number,march=false){
  const source=camp(b,from),faction=source.owner!;source.garrison=2*count;
  assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId:source.id,targetId:camp(b,to).id,march,faction,sequence:factionOf(b,faction)!.lastActionSequence+1}).ok);
  return b.armies.at(-1)!;
}
test('versioned feint: exact ticks, sixth tick at expiry, no stacked timer or frame dependence',()=>{
  const b=battle(),enemy=camp(b,'E1');advanceBattle(b,137);cast(b,'feint',enemy.id);
  assert.equal(factionOf(b,'P')!.orders!.readyAt.feint,34137);
  const initial=enemy.garrison;
  advanceBattle(b,1136);assert.equal(enemy.garrison,initial);
  assert.equal(advanceBattle(b,1137).find(e=>e.reason==='feint')!.amount,1);
  advanceBattle(b,1600);cast(b,'feint',enemy.id,'E2');assert.equal(enemy.feintUntil,12137);
  const copy=JSON.parse(JSON.stringify(b));validateBattle(copy);
  copy.status='paused';assert.deepEqual(advanceBattle(copy,12000),[]);copy.status='running';
  const events=advanceBattle(b,12137),stepped=[];
  for(let t=1617;t<12137;t+=17)stepped.push(...advanceBattle(copy,t));
  stepped.push(...advanceBattle(copy,12137));
  assert.deepEqual(stepped,events);assert.deepEqual(copy,b);validateBattle(b);
  assert.equal(enemy.garrison,initial-12);assert.equal(enemy.feintUntil,0);
  assert.deepEqual(events.filter(e=>e.reason==='feint').map(e=>e.atMs),Array.from({length:11},(_,i)=>2137+1000*i));
  const old=battle(false);cast(old,'feint',enemy.id);advanceBattle(old,6000);
  assert.equal(camp(old,'E1').garrison,initial);assert.equal(tacticCooldown(old,'feint'),30000);
});
test('burn stops on capture, never creates a negative garrison and never captures by itself',()=>{
  for(const capture of [false,true]){
    const b=battle(),c=camp(b,'N4');c.owner='E1';c.garrison=1;
    cast(b,'feint',c.id);if(capture)send(b,'P1','N4',20,true);
    const events=advanceBattle(b,6000);assert.equal(events.filter(e=>e.reason==='feint').length,1);
    assert.equal(c.owner,capture?'P':'E1');assert.ok(capture?c.garrison>=20:c.garrison===0);
    validateBattle(b);
  }
});
test('recruitment adds three per second, respects overflow, and ceases during suppression',()=>{
  const fresh=()=>createBattle('A01',{id:'mobilize',ruleRevision:'1.8',tuningVersion:1});
  const b=fresh(),plain=fresh(),c=camp(b,'P1');
  assert.match(cardTargetPreview(b,'mobilize',c).message,/0.0 → 6.0 秒，额度 0.0 → 18.0/);
  cast(b,'mobilize',c.id);
  const copy=structuredClone(b);
  for(let t=1000;t<=6000;t+=1000){
    advanceBattle(b,t);advanceBattle(plain,t);assert.equal(c.garrison-camp(plain,'P1').garrison,3*t/1000);
  }
  advanceBattle(copy,6000);assert.deepEqual(copy,b);validateBattle(b);
  const full=fresh(),city=camp(full,'P1');city.garrison=50;
  cast(full,'mobilize',city.id);advanceBattle(full,6000);assert.equal(city.garrison,60);
  assert.equal(cardTargetPreview(full,'supply',city).valid,false);validateBattle(full);
  const stopped=fresh(),home=camp(stopped,'P1');
  cast(stopped,'mobilize',home.id);cast(stopped,'feint',home.id,'E1');
  advanceBattle(stopped,6000);assert.equal(home.garrison,14);assert.equal(asNumber(home.bonusBudget),0);
});
test('wall preview and combat combine wood or guard, piercing and fire stay distinct',()=>{
  for(const [name,percent,loss]of [['P1',45,110],['N2',55,90],['N5',50.5,99]] as const){
    const b=createBattle('A01',{id:'wall',ruleRevision:'1.8',tuningVersion:1}),c=camp(b,name);
    c.owner='P';const before=structuredClone(b);
    assert.ok(cardTargetPreview(b,'rampart',c).message.includes(percent+'%'));assert.deepEqual(b,before);
    cast(b,'rampart',c.id);
    assert.equal(Array.from({length:200},()=>defendedDamage(b,c,1)).reduce((s,n)=>s+n,0),loss);
    cast(b,'feint',c.id,'E1');assert.equal(defendedDamage(b,c,100),name==='N5'?63:70);
  }
});
test('barrage preview and cast both require a staffed, unsuppressed adjacent ally',()=>{
  for(const tuned of [false,true]){
    const b=battle(tuned),target=camp(b,'N4'),ally=camp(b,'P1');
    assert.match(cardTargetPreview(b,'barrage',target).message,/敌方/);
    target.owner='E1';
    for(const [count,until] of [[0,0],[1,1]] as const){
      ally.garrison=count;ally.feintUntil=until;
      const before=structuredClone(b),preview=cardTargetPreview(b,'barrage',target);
      assert.equal(preview.valid,false);
      assert.match(preview.message,/相邻己城.*驻军.*未受压制/);
      assert.equal(applyBattleAction(b,{kind:'card',cardId:'barrage',targetId:target.id,faction:'P',sequence:1}).ok,false);
      assert.deepEqual(b,before);
    }
    ally.feintUntil=b.gameMs;
    assert.equal(cardTargetPreview(b,'barrage',target).valid,true);
    cast(b,'barrage',target.id);
  }
});
test('barrage uses real, upward-rounded, bounded garrison loss and clips splash to three nearby armies',()=>{
  for(const [count,expected]of [[3,3],[20,6],[30,6],[31,7],[41,9],[50,10],[90,14]] as const){
    const b=battle(),target=camp(b,'N4');target.owner='E1';target.garrison=count;target.tier=2;
    for(let i=0;i<4;i++)send(b,'E1','N4',10);
    advanceBattle(b,b.armies[0]!.arrivalAtMs-1);target.garrison=count;
    target.rampartUntil=b.gameMs+3000;
    const before=structuredClone(b),message=cardTargetPreview(b,'barrage',target).message;
    assert.ok(message.includes('守军 −'+expected));assert.match(message,/3 队共 −6/);assert.deepEqual(b,before);
    const events=cast(b,'barrage',target.id);
    assert.equal(target.garrison,count-expected);
    assert.deepEqual(events.filter(e=>e.type==='army-loss').map(e=>e.amount),[2,2,2]);
    assert.equal(tacticCooldown(b,'barrage'),32000);validateBattle(b);
  }
  const b=battle(false),c=camp(b,'N4');c.owner='E1';c.garrison=50;cast(b,'barrage',c.id);
  assert.equal(c.garrison,44);assert.equal(tacticCooldown(b,'barrage'),28000);
});
test('ambush takes one deterministic largest victim, including tied forward columns, then only slows',()=>{
  const b=battle(),road=roadId('A01-E1','A01-N4');
  cast(b,'ambush',road);
  const small=send(b,'E1','N4',10),large=send(b,'E1','N4',20),tie=send(b,'E1','N4',20);
  const due=ambushEntry(large);assert.ok(due>0&&due<AMBUSH.durationMs);b.armies.reverse();
  const normal=send(battle(),'E1','N4',20);assert.ok(small.arrivalAtMs>normal.arrivalAtMs);
  const atOnce=structuredClone(b),expected=advanceBattle(atOnce,6000);
  const events=advanceBattle(b,due-1);assert.equal(large.remainingCount,20);validateBattle(b);
  events.push(...advanceBattle(b,due));
  assert.deepEqual([small.remainingCount,large.remainingCount,tie.remainingCount],[10,15,20]);
  assert.equal(b.ambushes![0]!.triggered,true);
  const restored=JSON.parse(JSON.stringify(b));validateBattle(restored);
  events.push(...advanceBattle(restored,6000));
  assert.deepEqual(events,expected);assert.deepEqual(restored,atOnce);
  assert.equal(events.filter(e=>e.reason==='ambush').length,1);
  const bad=structuredClone(b);bad.ambushes![0]!.triggered=false as true;assert.throws(()=>validateBattle(bad));
});
test('ambush expires before a simultaneous entry, and unversioned traps never burst',()=>{
  for(const tuned of [true,false]){
    const b=battle(tuned),road=roadId('A01-E1','A01-N4');
    cast(b,'ambush',road);
    const probe=structuredClone(b),due=ambushEntry(send(probe,'E1','N4',20));
    if(tuned)advanceBattle(b,AMBUSH.durationMs-due);
    const a=send(b,'E1','N4',20);
    const events=advanceBattle(b,tuned?AMBUSH.durationMs:due);
    assert.ok(events.every(e=>e.reason!=='ambush'));assert.equal(a.remainingCount,20);
    validateBattle(b);
  }
});
test('placing on a column hits immediately, renewal cannot hit twice and a fresh trap rearms',()=>{
  const b=battle(),a=send(b,'E1','N4',40),road=roadId(a.sourceId,a.targetId);
  camp(b,'E1').tier=2;advanceBattle(b,Math.floor(a.arrivalAtMs/2));
  const first=cast(b,'ambush',road);assert.equal(first.at(-1)!.amount,8);assert.equal(a.remainingCount,32);
  const orders=factionOf(b,'P')!.orders!;orders.readyAt.ambush=0;cast(b,'ambush',road);
  assert.equal(a.remainingCount,32);assert.equal(b.ambushes![0]!.untilMs,b.gameMs+20000);
  advanceBattle(b,b.gameMs+30000);cast(b,'ambush',road);
  const last=send(b,'E1','N4',1);advanceBattle(b,ambushEntry(last));
  assert.ok(!b.armies.includes(last));validateBattle(b);
});
test('march adds damage only on hostile arrival, caps with drums and never adds occupying troops',()=>{
  for(const [from,to,n,bonus]of [['P1','N4',20,3],['P1','N4',30,5],['P1','N4',40,7],['N4','E1',20,2]] as const){
    const b=battle();camp(b,from).owner='P';camp(b,to).owner='E1';camp(b,to).garrison=0;
    camp(b,from).garrison=n*2;
    const preview=dispatchPreview(b,camp(b,from),camp(b,to),true);
    assert.equal(preview.chargeBonus,bonus);
    const a=send(b,from,to,n,true);const events=advanceBattle(b,a.arrivalAtMs),arrival=events.find(e=>e.type==='arrival')!;
    assert.equal(arrival.chargeBonus,bonus);assert.ok(camp(b,to).garrison<=n);
    assert.equal(factionOf(b,'P')!.orders!.readyAt.march,20000);
  }
  for(const owner of [null,'P'] as const){
    const b=battle();camp(b,'N4').owner=owner;
    const a=send(b,'P1','N4',20,true);assert.ok(advanceBattle(b,a.arrivalAtMs).every(e=>!e.chargeBonus));
  }
  const b=battle(),a=send(b,'P1','N4',20,true);advanceBattle(b,700);cast(b,'recall',a.id);
  assert.equal(a.charging,undefined);validateBattle(b);
  const invalid=structuredClone(b);invalid.armies[0]!.charging=true;assert.throws(()=>validateBattle(invalid));
  assert.equal(tacticCooldown(battle(false),'march'),22000);
});
test('recall accelerates once, including ambush replans, persisted legs and the speed ceiling',()=>{
  for(const tuned of [false,true]){
    const b=battle(tuned),a=send(b,'P1','N2',12);
    advanceBattle(b,3200);cast(b,'recall',a.id);
    assert.equal(a.speed,tuned?24*1.3:24);assert.equal(isMarching(b,a),false);
    assert.ok(Math.abs(a.arrivalAtMs-b.gameMs-3200/(tuned?1.3:1))<=1);
    const arrival=a.arrivalAtMs;
    placeAmbush(b,roadId(a.sourceId,a.targetId),'E1');
    assert.equal(a.speed,tuned?24*1.3:24);assert.ok(a.arrivalAtMs>arrival);
    const copy=JSON.parse(JSON.stringify(b));validateBattle(copy);
    factionOf(b,'P')!.orders!.readyAt.recall=0;
    const before=structuredClone(b);
    assert.equal(applyBattleAction(b,{kind:'card',faction:'P',sequence:3,cardId:'recall',targetId:a.id}).ok,false);
    assert.deepEqual(b,before);
    advanceBattle(copy,a.arrivalAtMs);assert.equal(copy.armies.length,0);validateBattle(copy);
  }
  const b=battle(true,3);b.pace={version:1,durationMs:180000};b.deadlineMs=180000;b.gameMs=135000;
  for(const f of b.factions)f.nextAiAtMs=180001;
  const fast=send(b,'P1','N2',10,true);validateBattle(b);
  advanceBattle(b,b.gameMs+500);cast(b,'recall',fast.id);
  assert.equal(fast.speed,64);assert.equal(fast.charging,undefined);validateBattle(b);
});
test('new combat versions travel together and a forged charge on a normal dispatch is rejected',()=>{
  const b=createBattle('A01',{id:'version',ruleRevision:'1.8',tuningVersion:1});
  assert.equal(b.engagementVersion,1);assert.equal(b.passiveMilestoneVersion,1);
  validateBattle(b);
  const bad=structuredClone(b);delete bad.engagementVersion;assert.throws(()=>validateBattle(bad));
  const a=send(b,'P1','N4',20);a.charging=true;assert.throws(()=>validateBattle(b),/急行出发速度/);
  const old=battle(false);send(old,'P1','N4',20,true).charging=true;
  assert.throws(()=>validateBattle(old),/急行突击/);
});
test('automatic relay carries no march bonus from the friendly first leg',()=>{
  const b=battle();camp(b,'N4').owner='P';camp(b,'N4').garrison=18;
  assert.ok(applyBattleAction(b,{kind:'dispatch',faction:'P',sequence:1,march:true,sourceId:'A01-P1',targetId:'A01-N4',relayTargetId:'A01-E1'}).ok);
  validateBattle(b);
  const first=advanceBattle(b,b.armies[0]!.arrivalAtMs);
  assert.ok(first.some(e=>e.type==='dispatch'&&e.reason==='normal'));
  assert.ok(first.every(e=>!e.chargeBonus));assert.equal(b.armies[0]!.charging,undefined);
  assert.ok(advanceBattle(b,b.armies[0]!.arrivalAtMs).every(e=>!e.chargeBonus));
});
test('simultaneous attacks count only net surviving charge strength, before fortification',()=>{
  const b=battle(),c=camp(b,'N4');c.owner='E2';c.garrison=45;
  const a=send(b,'P1','N4',20,true),rival=send(b,'E1','N4',8);
  rival.arrivalAtMs=a.arrivalAtMs;
  const arrival=advanceBattle(b,a.arrivalAtMs).find(e=>e.chargeBonus)!;
  assert.equal(arrival.chargeBonus,2);assert.equal(arrival.defenderLoss,14);
});
test('first picks, exact capacity floors and third-layer milestones stay versioned and player-only',()=>{
  const b=battle(true,1),old=battle(false,1),p=factionOf(b,'P')!,c=camp(b,'P1');
  assert.equal(asNumber(passiveGain('farming',1,b)),.05);assert.equal(asNumber(passiveGain('logistics',1,b)),.075);
  assert.equal(asNumber(passiveBonus(20,1,old)),.04);
  assert.equal(campCapacity(c,factionOf(old,'P')),52);
  assert.ok(Math.abs(asNumber(productionRate(b,c,p,0))/asNumber(productionRate(b,c,factionOf(battle(),'P'),0))-1.05)<1e-9);
  assert.deepEqual([0,1,2,3,4,5,6,7,8,9,10].map(n=>campCapacity(c,factionOf(battle(true,n),'P'))),[50,55,57,59,61,62,63,64,65,65,66]);
  assert.equal(campCapacity(c,factionOf(battle(true,Number.MAX_SAFE_INTEGER),'P')),66);
  const third=battle(true,3),f=factionOf(third,'P')!;
  assert.deepEqual([1,2].map(tier=>upgradeRule(third,{tier:tier as 1|2},f)),[{threshold:24,cost:10},{threshold:64,cost:25}]);
  assert.equal(upgradeRule(third,c,factionOf(third,'E1')).threshold,30);
  assert.equal(milestones(third).speedLimit,56);assert.equal(milestones(old).speedLimit,52);
  const relay={...c,type:'relay' as const};assert.equal(movementSpeed(third,relay,f,true),24*1.4*1.1125*1.6);
  const late={...third,pace:{version:1 as const,durationMs:180000 as const},deadlineMs:180000,gameMs:135000};
  assert.equal(movementSpeed(late,relay,f,true),64);assert.ok(Math.abs(movementSpeed(late,relay,f)-48.825)<1e-9);
  camp(third,'N4').garrison=0;const a=send(third,'P1','N4',20);
  advanceBattle(third,a.arrivalAtMs);assert.equal(camp(third,'N4').garrison,21);
});

test('ordinary column speed grows at three layers while forced marches retain their saved speed',()=>{
  for(const [level,points] of [[0,0],[1,7.5],[2,10],[3,16.25],[4,17]] as const){
    const b=battle(true,level),c=camp(b,'P1'),p=factionOf(b,'P')!;
    assert.ok(Math.abs(movementSpeed(b,c,p)-24*(1+points/100))<1e-9);
    const march=send(b,'P1','N2',12,true);
    assert.equal(march.speed,24*(1+0.15*level/(level+1))*1.6);validateBattle(b);
  }
  const b=battle(true,3),enemy=factionOf(b,'E1')!;
  enemy.passives.logistics=3;assert.equal(movementSpeed(b,camp(b,'E1'),enemy),24*1.1125);
  for(const id of PASSIVE_IDS)for(const n of [-1,0.5,Number.MAX_SAFE_INTEGER+1])assert.throws(()=>passiveGain(id,n,b),RangeError);
  for(const [tier,expected] of [[2,[90,99,102,106,109]],[3,[140,154,159,165,170]]] as const){
    assert.deepEqual([0,1,2,3,4].map(n=>campCapacity({tier},factionOf(battle(true,n),'P'))),expected);
  }
});

test('the upgrade forecast and action resolve the same layer threshold',()=>{
  for(const level of [2,3]){
    const b=battle(true,level),city=camp(b,'P1');city.garrison=24;
    for(const c of b.camps)if(!c.owner)c.garrison=48;
    const action={kind:'upgrade',faction:'P',targetId:city.id,sequence:1} as const;
    const before=structuredClone(b);
    assert.deepEqual(chooseAiAction(b,'P'),level===3?action:null);
    assert.equal(applyBattleAction(b,action).ok,level===3);
    if(level===2)assert.deepEqual(b,before);
    else assert.deepEqual([city.tier,city.garrison],[2,14]);
  }
});
test('reward preview shows the actual tier that gains capacity and distinguishes ordinary travel',()=>{
  assert.deepEqual(passiveRewardPreview('farming',2,3),{
    bonus:'产速 +6.67% → +7.50%',milestone:'本次激活 · 夺城补至多 1 兵',
  });
  assert.deepEqual(passiveRewardPreview('logistics',2,3),{
    bonus:'普通移速 +10.00% → +16.25%',milestone:'本次激活 · 普通移速加成提高 5 个百分点',
  });
  assert.match(STRATEGY_DETAILS.logistics.note,/满 3 层，普通移速加成提高 5 个百分点/);
  assert.equal(passiveRewardPreview('fortification',3,4).bonus,'一级城容量 59 → 61');
  assert.equal(passiveRewardPreview('fortification',8,9).bonus,'二级城容量 117 → 118');
  assert.deepEqual([11,12,13].map(n=>passiveRewardPreview('fortification',n,n+1).bonus),
    ['三级城容量 185 → 186','二级城容量 119 → 120','三级城容量 186 → 187']);
  assert.match(passiveRewardPreview('fortification',13,14).milestone,/本次满层.*退出本周奖池/);
  assert.match(passiveRewardPreview('fortification',14,15).bonus,/已达上限/);
  assert.match(passiveRewardPreview('stratagem',2,3).milestone,/每张策略冷却最多减 5 秒/);
  assert.match(passiveRewardPreview('fortification',1,2).milestone,/再领 1 张，升级所需驻军减少 6 兵/);
  assert.match(passiveRewardPreview('fortification',3,4).milestone,/已激活/);
});
test('preparation displays the same passive strengths as the next formal battle',async()=>{
  const {s}=session(firstLesson());await s.load();
  s.profile!.passiveLevels={farming:3,logistics:3,fortification:4};s.page='prepare';
  const d=canvasRecorder(),v=new GameView(d.ctx,s);v.viewport={width:390,height:844,top:47,bottom:34};v.draw(500);
  const text=d.texts.filter(mark=>mark.visible).map(mark=>mark.text).join('');
  assert.match(text,/屯田 \+7.5%.*神速（普通行军） \+16.25%.*扩军 \+22%/);
  assert.ok(await s.startFormal());
  const b=s.match!.battle,p=factionOf(b,'P')!,home=b.camps.find(c=>c.owner==='P')!;
  assert.equal(campCapacity(home,p),61);
  assert.equal(movementSpeed(b,home,p),24*1.1625);
  assert.equal(asNumber(passiveGain('farming',p.passives.farming,b)),.075);
});

function firstLesson(){
  const p=freshProfile(now,'tuning');
  p.firstDragCompleted=true;p.tutorialFirstWins=['L01'];p.unlockedCardIds=unlockedCards(p.tutorialFirstWins);
  return p;
}
function win(p:ReturnType<typeof firstLesson>,at=now){
  const b=battle();b.id='trial-'+p.nextMatchSequence++;b.status='finished';b.hasPlayerDispatch=true;
  b.result={reason:'deadline',atMs:180000,playerRank:1,independentWinner:'P',ranks:{P:1},stats:[{faction:'P',rank:1,camps:4,troops:60}]};
  p.activeMatch={modeId:'arena-four',rankedCommitment:true,realStartedAt:at,startWeekId:p.weekId,battle:b,meritPolicy:'tiered-v2'};
  return settleMatch(p,b.id,at,'natural',()=>0);
}
function session(p:ReturnType<typeof firstLesson>){
  const data=new Map([[SLOT_KEYS[1],JSON.stringify(envelopeFor(p,1,p.maxObservedTime))]]);
  const s=new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,v){data.set(k,v);},async remove(k){data.delete(k);}},
    now:()=>p.maxObservedTime,random:()=>0,notify:()=>{},events:()=>{}});
  return {s,data};
}
test('L01 gives three real choices. First title and second trail can be equipped without claiming the reward',async()=>{
  const p=firstLesson(),first=win(p);
  assert.deepEqual(first.fixedChoices,PASSIVE_IDS);assert.deepEqual(first.newCosmetics,['firelord']);
  assert.equal(p.cosmetics!.title,'rookie');
  assert.ok(claimChoice(p,p.choice!.choiceId,'farming',now));const second=win(p);
  assert.deepEqual(second.newCosmetics,['ember']);assert.equal(p.cosmetics!.skin,'iron');validateProfile(p);
  const {s}=session(p);await s.load();assert.equal(s.page,'result');
  const d=canvasRecorder(),view=new GameView(d.ctx,s);view.viewport={width:390,height:844,top:47,bottom:34};
  view.draw(2000);const equip=view.regions.find(r=>r.id==='equip-ember')!;assert.ok(equip&&equip.h>=44);
  view.down(1,equip.x+20,equip.y+20);view.up(1,equip.x+20,equip.y+20);
  for(let i=0;i<100&&s.busy;i++)await new Promise(r=>setImmediate(r));
  assert.equal(s.profile!.cosmetics!.skin,'ember');assert.equal(s.profile!.choice!.state,'pending');
  await s.load();assert.equal(s.profile!.cosmetics!.skin,'ember');view.draw(2100);
  view.regions.find(r=>r.id==='result-rewards')!.run();assert.equal(s.page,'choice');
  assert.equal(d.depth(),0);
});
for(const id of PASSIVE_IDS)test('banner unlock persists across weeks after exactly three claims: '+id,async()=>{
  const p=firstLesson();for(let i=0;i<2;i++){win(p);assert.ok(claimChoice(p,p.choice!.choiceId,id,now));}
  assert.equal(bannerOpen(p.cosmetics!,id),false);const next=nextWeekAt(p.weekId);observeTime(p,next);
  assert.equal(p.weeklyHonors!.version,2);assert.equal(p.weeklyHonors!.appliedMerit,16);assert.equal(p.passiveLevels[id],0);
  win(p,next);const key=p.choice!.choiceId;assert.ok(claimChoice(p,key,id,next));assert.ok(!claimChoice(p,key,id,next));
  assert.equal(p.cosmetics!.lifetimePassives![id],3);assert.ok(bannerOpen(p.cosmetics!,id));
  assert.equal(p.passiveLevels[id],1);assert.equal(weeklyMerit(1,p.passiveLevels),8);
  const {s}=session(p);await s.load();assert.equal(await s.equipCosmetic('banner',id),true);
  assert.equal(await s.equipCosmetic('banner',PASSIVE_IDS.find(k=>k!==id)!),false);
  await s.load();assert.equal(s.profile!.cosmetics!.banner,id);
  observeTime(s.profile!,nextWeekAt(s.profile!.weekId));assert.equal(s.profile!.cosmetics!.banner,id);
  assert.equal(s.profile!.passiveLevels[id],0);assert.equal(s.profile!.cosmetics!.lifetimePassives![id],3);
  assert.equal(validCosmetics({...p.cosmetics,lifetimePassives:{...p.passiveLevels,[id]:-1}}),false);
  validateProfile(s.profile!);
});
test('migration verifies the old weekly receipt, preserves a fixed choice and counts only known layers once',async()=>{
  const p=firstLesson();p.unlockedCardIds=unlockedCards(['L01'],true);
  p.qualifiedArenaWins=1;p.passiveLevels.farming=2;
  const next=nextWeekAt(p.weekId);observeTime(p,next);
  const receipt=p.weeklyHonors!;receipt.version=1;receipt.requestedMerit=receipt.appliedMerit=receipt.meritAfter=p.rankPoints=p.highestRankPoints=7;
  p.passiveLevels.farming=1;delete p.cosmetics;
  p.choice={choiceId:'old',matchId:'legacy',kind:'mixed',grantQuantity:1,candidateIds:['farming'],unlockSnapshot:[...p.unlockedCardIds],poolVersion:'first-seven-v1',weekId:p.weekId,state:'pending',selected:null};
  validateProfile(p);assert.match(weeklyHonorsBody(receipt),/每冠 3／每层 2/);
  const bad=structuredClone(p);bad.weeklyHonors!.version=2;assert.throws(()=>validateProfile(bad));
  const {s,data}=session(p);await s.load();assert.equal(s.error,'');
  assert.deepEqual(s.profile!.unlockedCardIds,['mobilize','supply',...PASSIVE_IDS]);assert.deepEqual(s.profile!.choice,p.choice);
  assert.deepEqual(s.profile!.weeklyHonors,receipt);assert.equal(s.profile!.cosmetics!.lifetimePassives!.farming,3);
  const bytes=[...data];await s.load();assert.deepEqual([...data],bytes);assert.equal(syncCosmetics(s.profile!),false);
  assert.equal(s.profile!.rankPoints,7);assert.equal(s.profile!.cosmetics!.lifetimePassives!.farming,3);
});
