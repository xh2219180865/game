import {newBattleReview} from '../src/core/battle-review.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {freshProfile,observeTime,nextWeekAt,CARD_IDS} from '../src/core/progress.ts';
import {syncCosmetics,validCosmetics,TITLES,SKINS,knownWins} from '../src/core/cosmetics.ts';
import {GameSession} from '../src/app/session.ts';
import {envelopeFor,decodeEnvelope,SLOT_KEYS} from '../src/app/storage.ts';
import {validateProfile} from '../src/app/validation.ts';
import {createBattle,applyBattleAction} from '../src/core/battle.ts';
import {SELECTABLE_ACTIVE_IDS} from '../src/core/tactics.ts';
import {neighbors} from '../src/core/maps.ts';
import {advanceSimulation} from '../src/core/ai.ts';
import {commanderProgress} from '../src/core/progress.ts';
import {tacticCooldown} from '../src/core/tactics.ts';
import {movementSpeed,productionRate} from '../src/core/config.ts';
import {defenseMultiplier} from '../src/core/city-abilities.ts';
import {asNumber} from '../src/core/fraction.ts';
import {activeComboHints} from '../src/core/strategy-combos.ts';
import {validateBattle} from '../src/app/validation.ts';
const NOW=Date.parse('2026-12-04T12:00:00+08:00');
function ready(){const p=freshProfile(NOW,'old');p.firstDragCompleted=true;p.tutorialFirstWins=['L01','L02','L03'];p.unlockedCardIds=[...CARD_IDS];return p;}
function session(data:Map<string,string>,fail=false){return new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,v){if(fail)throw Error('failed write');data.set(k,v);},async remove(k){data.delete(k);}},now:()=>NOW,random:()=>.2,notify:()=>{},events:()=>{}});}
test('saved cosmetics and live battle survive repeated reloads without rewriting either slot',async()=>{
 const p=ready();p.rankPoints=75;p.highestRankPoints=800;p.passiveLevels.farming=3;syncCosmetics(p);
 const battle=createBattle('A01',{id:'live',firstDragCompleted:true,passives:p.passiveLevels,skin:'dragon'});battle.status='paused';
 p.activeMatch={battle,review:newBattleReview(battle),modeId:'arena-four',rankedCommitment:true,realStartedAt:NOW,startWeekId:p.weekId};
 const raw=JSON.stringify(envelopeFor(p,1,NOW)),data=new Map([[SLOT_KEYS[1],raw]]),s=session(data);await s.load();
 assert.equal(s.page,'pause');assert.equal(s.error,'');assert.ok(s.profile!.cosmetics!.unlockedTitles.includes('tiger'));
 assert.deepEqual(s.profile!.cosmetics!.unlockedSkins,SKINS.map(s=>s.id));
 const bytes=[...data];const again=session(data);await again.load();assert.deepEqual(again.profile,s.profile);assert.deepEqual([...data],bytes);
});
test('incomplete cosmetics and corrupt checksums are not silently repaired',async()=>{
 const p=ready();assert.throws(()=>envelopeFor({...p,cosmetics:undefined},1,NOW));
 const raw=JSON.stringify(envelopeFor(p,1,NOW));
 const bad=JSON.parse(raw);bad.data.rankPoints=999;const corrupted=session(new Map([[SLOT_KEYS[1],JSON.stringify(bad)]]));await corrupted.load();assert.equal(corrupted.page,'recovery');assert.equal(corrupted.profile,null);
 for(const value of [null,{}, {...freshProfile(NOW,'x').cosmetics,version:2},{...freshProfile(NOW,'x').cosmetics,skin:'ember'}, {...freshProfile(NOW,'x').cosmetics,unlockedTitles:['rookie','rookie']},{...freshProfile(NOW,'x').cosmetics,unlockedSkins:['iron','unknown']}]){assert.equal(validCosmetics(value),false);assert.throws(()=>validateProfile({...p,cosmetics:value}));}
});
test('milestones unlock once from highest merit OR recorded crowns, survive Monday and never grant gameplay assets',()=>{
 const p=ready();p.highestRankPoints=29;p.rankPoints=29;p.qualifiedArenaWins=0;syncCosmetics(p);assert.deepEqual(p.cosmetics!.unlockedSkins,['iron']);
 p.qualifiedArenaWins=1;syncCosmetics(p);assert.ok(p.cosmetics!.unlockedTitles.includes('firelord'));assert.deepEqual(p.cosmetics!.unlockedSkins,['iron']);p.qualifiedArenaWins=2;syncCosmetics(p);assert.ok(p.cosmetics!.unlockedTitles.includes('firelord'));assert.ok(p.cosmetics!.unlockedSkins.includes('ember'));p.cosmetics!.title='firelord';p.cosmetics!.skin='ember';
 p.highestRankPoints=800;syncCosmetics(p);assert.deepEqual(p.cosmetics!.unlockedTitles,TITLES.map(t=>t.id));assert.deepEqual(p.cosmetics!.unlockedSkins,SKINS.map(s=>s.id));assert.equal(syncCosmetics(p),false);
 p.passiveLevels.farming=2;syncCosmetics(p);const wardrobe=structuredClone(p.cosmetics),points=p.rankPoints,high=p.highestRankPoints;assert.equal(observeTime(p,nextWeekAt(p.weekId)),'changed');assert.deepEqual(p.cosmetics,wardrobe);assert.equal(p.rankPoints,points+16);assert.equal(p.weeklyHonors!.appliedMerit,16);assert.equal(p.highestRankPoints,high);assert.equal(p.passiveLevels.farming,0);assert.ok(!('activeInventory' in p));assert.equal(p.qualifiedArenaWins,0);assert.equal(knownWins(p),2);validateProfile(p);
});
test('cosmetic selection persists, rejects locks and is blocked in a live match; identical fair battles stay bit-for-bit equal',async()=>{
 const data=new Map<string,string>(),s=session(data);await s.load();assert.equal(await s.equipCosmetic('skin','ember'),false);assert.equal(s.profile!.cosmetics!.skin,'iron');s.profile!.rankPoints=300;s.profile!.highestRankPoints=300;assert.equal(await s.equipCosmetic('skin','silver'),true);assert.equal(await s.equipCosmetic('title','tiger'),true);
 const restored=session(data);await restored.load();assert.equal(restored.profile!.cosmetics!.skin,'silver');assert.equal(restored.profile!.cosmetics!.title,'tiger');
 s.profile!.firstDragCompleted=true;s.profile!.tutorialFirstWins=['L01'];s.profile!.unlockedCardIds=['farming','logistics','fortification'];await s.startFormal();const before=structuredClone(s.match!.battle);assert.equal(s.match!.battle.playerSkin,'silver');assert.equal(await s.equipCosmetic('skin','iron'),false);assert.deepEqual(s.match!.battle,before);
 const p=ready(),battles=SKINS.map(skin=>{p.cosmetics!.skin=skin.id;return createBattle('A01',{id:'same',ruleRevision:'1.8',firstDragCompleted:true,topology:{version:3,template:'radial',seed:101},passives:p.passiveLevels,ai:{version:2,difficulty:'beginner'},pace:{version:1,durationMs:180000}});});
 for(const b of battles){const source=b.camps.find(c=>c.owner==='P')!,target=neighbors(b,source.id)[0]!;assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId:source.id,targetId:target,faction:'P',sequence:1}).ok);advanceSimulation(b,30000);}assert.deepEqual(battles[0],battles[1]);assert.deepEqual(battles[1],battles[2]);
});
test('commander Lv.1-10 progression and every skin uses identical battle stats',()=>{
 assert.equal(commanderProgress(0).level,1);assert.equal(commanderProgress(70).level,3);assert.equal(commanderProgress(800).level,10);
 const base=createBattle('A01',{id:'b0',firstDragCompleted:true});
 const ember=createBattle('A01',{id:'b1',firstDragCompleted:true,skin:'ember'});
 const silver=createBattle('A01',{id:'b2',firstDragCompleted:true,skin:'silver'});
 const obsidian=createBattle('A01',{id:'b3',firstDragCompleted:true,skin:'obsidian'});
 const dragon=createBattle('A01',{id:'b4',firstDragCompleted:true,skin:'dragon'});
 assert.ok(tacticCooldown(ember,'feint')===tacticCooldown(base,'feint'));
 assert.ok(tacticCooldown(ember,'barrage')===tacticCooldown(base,'barrage'));
 const pBase=base.camps.find(c=>c.owner==='P')!,pSilver=silver.camps.find(c=>c.owner==='P')!,pObs=obsidian.camps.find(c=>c.owner==='P')!,pDragon=dragon.camps.find(c=>c.owner==='P')!;
 assert.ok(movementSpeed(silver,pSilver,silver.factions[0]!)===movementSpeed(base,pBase,base.factions[0]!));
 assert.ok(defenseMultiplier(obsidian,pObs,false)===defenseMultiplier(base,pBase,false));
 assert.ok(asNumber(productionRate(dragon,pDragon,dragon.factions[0]!,0))===asNumber(productionRate(base,pBase,base.factions[0]!,0)));
 for(const b of [ember,silver,obsidian,dragon])validateBattle(b);
});
test('auto-triggered strategy combos emit combo events, real bonuses, live hints and pass validation',()=>{
 const b=createBattle('A01',{id:'combos',firstDragCompleted:true,skin:'dragon'});
 const own=b.camps.find(c=>c.owner==='P')!,adjId=neighbors(b,own.id)[0]!,enemy=b.camps.find(c=>c.id===adjId)!;
 enemy.owner='E1';enemy.garrison=30;own.garrison=20;
 // 1. Fire -> Barrage = firestorm
 const f1=applyBattleAction(b,{kind:'card',cardId:'feint',targetId:enemy.id,faction:'P',sequence:1});assert.ok(f1.ok);
 assert.ok(activeComboHints(b).cards.has('barrage')&&activeComboHints(b).cards.has('march'));
 const f2=applyBattleAction(b,{kind:'card',cardId:'barrage',targetId:enemy.id,faction:'P',sequence:2});assert.ok(f2.ok);
 assert.ok(f2.events.some(e=>e.combo==='firestorm'));assert.equal(enemy.garrison,20);
 // 2. Supply -> Rampart = fortress
 const s1=applyBattleAction(b,{kind:'card',cardId:'supply',targetId:own.id,faction:'P',sequence:3});assert.ok(s1.ok);
 assert.ok(activeComboHints(b).cards.has('rampart'));
 const r1=applyBattleAction(b,{kind:'card',cardId:'rampart',targetId:own.id,faction:'P',sequence:4});assert.ok(r1.ok);
 assert.ok(r1.events.some(e=>e.combo==='fortress'));
 // 3. Mobilize -> Supply = muster (on a fresh battle)
 const b2=createBattle('A01',{id:'muster',firstDragCompleted:true});
 const o2=b2.camps.find(c=>c.owner==='P')!;o2.garrison=45;
 assert.ok(applyBattleAction(b2,{kind:'card',cardId:'mobilize',targetId:o2.id,faction:'P',sequence:1}).ok);
 const s2=applyBattleAction(b2,{kind:'card',cardId:'supply',targetId:o2.id,faction:'P',sequence:2});assert.ok(s2.ok);
 assert.ok(s2.events.some(e=>e.combo==='muster'));assert.ok(o2.garrison>50,'muster allows short overflow up to mobilizeCapacity');
 validateBattle(b);validateBattle(b2);
});
