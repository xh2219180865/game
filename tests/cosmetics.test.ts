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
const NOW=Date.parse('2026-12-04T12:00:00+08:00');
function ready(){const p=freshProfile(NOW,'old');p.firstDragCompleted=true;p.tutorialFirstWins=['L01','L02','L03'];p.unlockedCardIds=[...CARD_IDS];return p;}
function session(data:Map<string,string>,fail=false){return new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,v){if(fail)throw Error('failed write');data.set(k,v);},async remove(k){data.delete(k);}},now:()=>NOW,random:()=>.2,notify:()=>{},events:()=>{}});}
test('old checksummed save migrates atomically, preserves progress and resumes a live battle; reload is idempotent',async()=>{
 const old=ready();delete old.cosmetics;old.rankPoints=75;old.highestRankPoints=300;old.passiveLevels.farming=3;old.activeInventory.supply=2;
 old.activeMatch={battle:createBattle('A01',{id:'legacy-live',firstDragCompleted:true,passives:old.passiveLevels,inventory:old.activeInventory}),modeId:'arena-four',rankedCommitment:true,realStartedAt:NOW,startWeekId:old.weekId};
 const raw=JSON.stringify(envelopeFor(old,1,NOW)),data=new Map([[SLOT_KEYS[1],raw]]),s=session(data);await s.load();assert.equal(s.page,'pause');assert.equal(s.error,'');assert.ok(s.profile!.cosmetics!.unlockedTitles.includes('tiger'));assert.deepEqual(s.profile!.cosmetics!.unlockedSkins,SKINS.map(s=>s.id));
 const migrated=structuredClone(s.profile!);delete migrated.cosmetics;migrated.activeMatch!.battle.status='running';assert.deepEqual(migrated,{...old,unlockedActiveManeuvers:SELECTABLE_ACTIVE_IDS});assert.equal(data.get(SLOT_KEYS[1]),raw,'original slot remains byte-for-byte intact');
 const saved=[...data.values()].map(decodeEnvelope).sort((a,b)=>b.revision-a.revision)[0]!;assert.equal(saved.revision,2);validateProfile(saved.data);
 const again=session(data);await again.load();assert.deepEqual(again.profile,s.profile);assert.equal(Math.max(...[...data.values()].map(x=>decodeEnvelope(x).revision)),2,'no repeated migration writes');
});
test('migration write failure retains recoverable old data; corrupt cosmetics and checksum are not silently repaired',async()=>{
 const p=ready();delete p.cosmetics;const raw=JSON.stringify(envelopeFor(p,1,NOW)),data=new Map([[SLOT_KEYS[1],raw]]),s=session(data,true);await s.load();assert.equal(s.page,'recovery');assert.equal(data.size,1);assert.equal(data.get(SLOT_KEYS[1]),raw);assert.deepEqual(decodeEnvelope(raw).data,p);
 const bad=JSON.parse(raw);bad.data.rankPoints=999;const corrupted=session(new Map([[SLOT_KEYS[1],JSON.stringify(bad)]]));await corrupted.load();assert.equal(corrupted.page,'recovery');assert.equal(corrupted.profile,null);
 for(const value of [null,{}, {...freshProfile(NOW,'x').cosmetics,version:2},{...freshProfile(NOW,'x').cosmetics,skin:'ember'}, {...freshProfile(NOW,'x').cosmetics,unlockedTitles:['rookie','rookie']},{...freshProfile(NOW,'x').cosmetics,unlockedSkins:['iron','unknown']}]){assert.equal(validCosmetics(value),false);assert.throws(()=>validateProfile({...p,cosmetics:value}));}
});
test('milestones unlock once from highest merit OR recorded crowns, survive Monday and never grant gameplay assets',()=>{
 const p=ready();delete p.cosmetics;p.highestRankPoints=29;p.rankPoints=29;p.qualifiedArenaWins=0;syncCosmetics(p);assert.deepEqual(p.cosmetics!.unlockedSkins,['iron']);
 p.qualifiedArenaWins=1;syncCosmetics(p);assert.ok(p.cosmetics!.unlockedTitles.includes('firelord'));assert.deepEqual(p.cosmetics!.unlockedSkins,['iron']);p.qualifiedArenaWins=2;syncCosmetics(p);assert.ok(p.cosmetics!.unlockedTitles.includes('firelord'));assert.ok(p.cosmetics!.unlockedSkins.includes('ember'));p.cosmetics!.title='firelord';p.cosmetics!.skin='ember';
 p.highestRankPoints=600;syncCosmetics(p);assert.deepEqual(p.cosmetics!.unlockedTitles,TITLES.map(t=>t.id));assert.equal(syncCosmetics(p),false);
 p.passiveLevels.farming=2;p.activeInventory.supply=3;syncCosmetics(p);const wardrobe=structuredClone(p.cosmetics),points=p.rankPoints,high=p.highestRankPoints;assert.equal(observeTime(p,nextWeekAt(p.weekId)),'changed');assert.deepEqual(p.cosmetics,wardrobe);assert.equal(p.rankPoints,points+16);assert.equal(p.weeklyHonors!.appliedMerit,16);assert.equal(p.highestRankPoints,high);assert.equal(p.passiveLevels.farming,0);assert.equal(p.activeInventory.supply,0);assert.equal(p.qualifiedArenaWins,0);assert.equal(knownWins(p),2);validateProfile(p);
});
test('cosmetic selection persists, rejects locks and is blocked in a live match; identical battles stay bit-for-bit equal',async()=>{
 const data=new Map<string,string>(),s=session(data);await s.load();assert.equal(await s.equipCosmetic('skin','ember'),false);assert.equal(s.profile!.cosmetics!.skin,'iron');s.profile!.rankPoints=300;s.profile!.highestRankPoints=300;assert.equal(await s.equipCosmetic('skin','silver'),true);assert.equal(await s.equipCosmetic('title','tiger'),true);
 const restored=session(data);await restored.load();assert.equal(restored.profile!.cosmetics!.skin,'silver');assert.equal(restored.profile!.cosmetics!.title,'tiger');
 s.profile!.firstDragCompleted=true;s.profile!.tutorialFirstWins=['L01'];s.profile!.unlockedCardIds=['mobilize','supply','farming'];await s.startFormal();const before=structuredClone(s.match!.battle);assert.equal(await s.equipCosmetic('skin','iron'),false);assert.deepEqual(s.match!.battle,before);
 const p=ready(),battles=SKINS.map(skin=>{p.cosmetics!.skin=skin.id;return createBattle('A01',{id:'same',ruleRevision:'1.8',firstDragCompleted:true,topology:{version:3,template:'radial',seed:101},passives:p.passiveLevels,ai:{version:2,difficulty:'beginner'},pace:{version:1,durationMs:180000}});});
 for(const b of battles){const source=b.camps.find(c=>c.owner==='P')!,target=neighbors(b,source.id)[0]!;assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId:source.id,targetId:target,faction:'P',sequence:1}).ok);advanceSimulation(b,30000);}assert.deepEqual(battles[0],battles[1]);assert.deepEqual(battles[1],battles[2]);
});
