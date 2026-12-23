import {preset} from '../src/core/conquest.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { SaveStore, SLOT_KEYS, checksum, decodeEnvelope, envelopeFor } from '../src/app/storage.ts';
import type { StoragePort } from '../src/app/storage.ts';
import { freshProfile } from '../src/core/progress.ts';
import { createBattle, applyBattleAction } from '../src/core/battle.ts';
const NOW=Date.parse('2026-09-10T12:00:00+08:00');
class Memory implements StoragePort {
  values=new Map<string,string>();fail:'none'|'before'|'after'|'read'='none';
  async read(k:string){if(this.fail==='read')throw new Error('read failed');return this.values.get(k)??null;}
  async write(k:string,v:string){if(this.fail==='before')throw new Error('disk full');this.values.set(k,v);if(this.fail==='after')throw new Error('callback lost');}
  async remove(k:string){this.values.delete(k);}
}
test('S12: malformed JSON produces one actionable Chinese message while retaining raw slots',async()=>{
  const mem=new Memory();mem.values.set(SLOT_KEYS[0],'{broken');mem.values.set(SLOT_KEYS[1],'{also broken');const bytes=[...mem.values];
  const result=await new SaveStore(mem).load();assert.equal(result.kind,'recovery');if(result.kind==='recovery')assert.equal(result.reason,'本地记录格式损坏，请重新读取或恢复可用副本。');
  assert.deepEqual([...mem.values],bytes);assert.throws(()=>decodeEnvelope('{broken'),(e:unknown)=>e instanceof Error&&e.cause instanceof SyntaxError&&e.message==='本地记录格式损坏，请重新读取或恢复可用副本。');
});
test('S09: unreadable writeback reports an unknown outcome without exposing platform errors',async()=>{
  const mem=new Memory(),store=new SaveStore(mem),p=freshProfile(NOW,'unknown-message');await store.load();await store.save(p,NOW);
  const write=mem.write.bind(mem);mem.write=async(k,v)=>{await write(k,v);mem.fail='read';};p.strategies.march.charges=30;
  await assert.rejects(store.save(p,NOW+1),(e:unknown)=>e instanceof Error&&e.message==='本次保存结果暂无法确认，请重新读取后继续。'&&e.cause instanceof Error);
  mem.fail='none';const result=await new SaveStore(mem).load();assert.equal(result.kind,'ready');if(result.kind==='ready')assert.equal(result.envelope.data.strategies.march.charges,30);
});
test('S12: backup write failure uses a recovery message and preserves the available copy',async()=>{
  const mem=new Memory(),store=new SaveStore(mem),p=freshProfile(NOW,'recover-message');await store.load();const backup=await store.save(p,NOW),bytes=[...mem.values];mem.fail='before';
  await assert.rejects(store.recoverBackup(backup,NOW+1),(e:unknown)=>e instanceof Error&&e.message==='副本恢复结果暂无法确认，请重新读取后再操作。'&&e.cause instanceof Error);
  assert.deepEqual([...mem.values],bytes);
});
function eightCardSave(active:boolean){
  const p=freshProfile(NOW,'eight');
  p.coins=125;p.strategies.march.charges=4;p.settings.sound=false;
  if(active){
    p.nextMatchSequence=2;p.strategyLoadout=['march'];
    p.activeMatch={firstBattle:true,battle:createBattle('A01',{id:'eight-1',topology:preset('radial'),strategyLoadout:['march']})};
    p.activeMatch.battle.factions[0]!.orders!.readyAt.march=500;
  }
  const {checksum:_,...body}=envelopeFor(p,7,NOW);
  for(const id of ['defection','surrender','breach'] as const){
    Reflect.deleteProperty(p.strategies,id);
    for(const f of p.activeMatch?.battle.factions??[])Reflect.deleteProperty(f.orders!.readyAt,id);
  }
  return body;
}
for(const active of [false,true])test(`eight-card v4 preserves inventory and settings without rewriting either slot on load (active=${active})`,async()=>{
  const mem=new Memory(),store=new SaveStore(mem),body=eightCardSave(active);
  const raw=JSON.stringify({...body,checksum:checksum(JSON.stringify(body))});
  mem.values.set(SLOT_KEYS[1],raw);
  const loaded=await store.load();assert.equal(loaded.kind,'ready');if(loaded.kind!=='ready')return;
  const {data:p}=loaded.envelope;
  assert.equal(p.coins,125);assert.equal(p.settings.sound,false);assert.equal(p.strategies.march.charges,4);
  for(const id of ['defection','surrender','breach'] as const){
    assert.deepEqual(p.strategies[id],{charges:0,expiresAtMs:0});
    for(const f of p.activeMatch?.battle.factions??[])assert.equal(f.orders!.readyAt[id],0);
  }
  if(active)assert.equal(p.activeMatch!.battle.factions[0]!.orders!.readyAt.march,500);
  assert.deepEqual(decodeEnvelope(JSON.stringify(loaded.envelope)),loaded.envelope);
  assert.deepEqual([...mem.values],[[SLOT_KEYS[1],raw]]);
  assert.equal((await store.save(p,NOW+1)).revision,8);
  assert.equal(mem.values.get(SLOT_KEYS[1]),raw);
  assert.equal((await new SaveStore(mem).load()).kind,'ready');
});
test('eight-card import rejects incomplete, mixed and corrupt records',()=>{
  for(const mode of ['missing','mixed','cooldown','checksum','current'] as const){
    const body=eightCardSave(true),p=body.data;
    if(mode==='missing')Reflect.deleteProperty(p.strategies,'recall');
    if(mode==='mixed')p.strategies.breach={charges:1,expiresAtMs:0};
    if(mode==='cooldown')p.activeMatch!.battle.factions[0]!.orders!.readyAt.breach=1;
    if(mode==='current')p.rankPoints=0;
    const raw=JSON.stringify({...body,checksum:mode==='checksum'?'broken':checksum(JSON.stringify(body))});
    assert.throws(()=>decodeEnvelope(raw));
  }
});
test('alternating full snapshots restore only the latest validated revision',async()=>{
  const mem=new Memory(),store=new SaveStore(mem),p=freshProfile(NOW,'g');assert.deepEqual(await store.load(),{kind:'empty'});
  await store.save(p,NOW);p.strategies.march.charges=30;await store.save(p,NOW+1);
  assert.equal(mem.values.size,2);const loaded=await new SaveStore(mem).load();assert.equal(loaded.kind,'ready');if(loaded.kind==='ready'){assert.equal(loaded.envelope.revision,2);assert.equal(loaded.envelope.data.strategies.march.charges,30);}
});
test('write rejected before mutation preserves the complete previous state',async()=>{
  const mem=new Memory(),store=new SaveStore(mem),p=freshProfile(NOW,'g');await store.load();await store.save(p,NOW);
  mem.fail='before';p.strategies.march.charges=30;await assert.rejects(store.save(p,NOW+1));mem.fail='none';
  const loaded=await new SaveStore(mem).load();assert.equal(loaded.kind,'ready');if(loaded.kind==='ready')assert.equal(loaded.envelope.data.strategies.march.charges,0);
});
test('write committed with a lost callback is recognized by exact readback',async()=>{
  const mem=new Memory(),store=new SaveStore(mem),p=freshProfile(NOW,'g');await store.load();mem.fail='after';
  const result=await store.save(p,NOW);assert.equal(result.revision,1);assert.equal(decodeEnvelope(mem.values.get(SLOT_KEYS[1])!).revision,1);
});
for(const card of ['mobilize','supply','feint','march'] as const)test(`S05: lost ${card} write callback preserves one cost and rejects the same action sequence after reload`,async()=>{
  const mem=new Memory(),store=new SaveStore(mem),p=freshProfile(NOW,'card-save');
  p.nextMatchSequence=2;p.strategyLoadout=[card];
  const b=createBattle('A01',{id:'card-save-1',topology:preset('radial'),strategyLoadout:[card]});
  b.camps[0]!.garrison=30;p.activeMatch={battle:b,firstBattle:false};await store.load();await store.save(p,NOW);
  const action=card==='march'?{kind:'dispatch' as const,faction:'P' as const,sequence:1,sourceId:'A01-P1',targetId:'A01-N4',march:true}:{kind:'card' as const,cardId:card,faction:'P' as const,sequence:1,targetId:card==='feint'?'A01-E1':'A01-P1'};
  assert.equal(applyBattleAction(b,action).ok,true);mem.fail='after';const committed=await store.save(p,NOW);assert.equal(committed.revision,2);const restored=new SaveStore(mem),loaded=await restored.load();assert.equal(loaded.kind,'ready');if(loaded.kind!=='ready')throw new Error('expected committed save');
  const state=loaded.envelope.data.activeMatch!.battle;assert.ok(state.factions[0]!.orders!.readyAt[card]>0);assert.equal(state.factions[0]!.lastActionSequence,1);
  if(card==='supply')assert.equal(state.camps[0]!.garrison,40);if(card==='mobilize'){assert.equal(state.camps[0]!.mobilizeUntil,5000);assert.deepEqual(state.camps[0]!.bonusBudget,{numerator:'15',denominator:'1'});}if(card==='feint')assert.equal(state.camps.find(c=>c.id==='A01-E1')!.feintUntil,7000);if(card==='march'){assert.equal(state.camps[0]!.garrison,15);assert.equal(state.armies.length,1);assert.equal(state.armies[0]!.remainingCount,15);assert.ok(Math.abs(state.armies[0]!.speed-32)<1e-8);}
  const before=JSON.stringify(state),bytes=[...mem.values];const duplicate=applyBattleAction(state,action);assert.equal(duplicate.ok,false);assert.deepEqual(duplicate.events,[]);assert.equal(JSON.stringify(state),before);assert.deepEqual([...mem.values],bytes);
});
test('corrupt newest slot requires explicit backup recovery rather than silent rollback',async()=>{
  const mem=new Memory(),store=new SaveStore(mem),p=freshProfile(NOW,'g');await store.load();await store.save(p,NOW);await store.save(p,NOW+1);
  mem.values.set(SLOT_KEYS[0],'{broken');const reload=new SaveStore(mem),loaded=await reload.load();
  assert.equal(loaded.kind,'recovery');await assert.rejects(reload.save(p,NOW+2));
  if(loaded.kind==='recovery'){assert.equal(loaded.backup!.revision,1);await reload.recoverBackup(loaded.backup!,NOW+3);assert.equal((await reload.load()).kind,'ready');}
});
test('unknown schema and unreadable storage never initialize empty progress',async()=>{
  const mem=new Memory();mem.values.set(SLOT_KEYS[0],JSON.stringify({schemaVersion:9}));assert.equal((await new SaveStore(mem).load()).kind,'recovery');
  mem.fail='read';assert.equal((await new SaveStore(mem).load()).kind,'recovery');
});
for(const invalid of ['schema','ruleset','content','checksum','battle-rule'] as const)test(`S11 S22: ${invalid} incompatibility preserves all original bytes and refuses an ordinary write`,async()=>{
  const mem=new Memory(),p=freshProfile(NOW,'incompatible');
  p.nextMatchSequence=2;
  const battle=createBattle('A01',{id:'incompatible-1',topology:preset('radial')});
  p.activeMatch={battle,firstBattle:true};
  const envelope=JSON.parse(JSON.stringify(envelopeFor(p,1,NOW)));
  if(invalid==='schema')envelope.schemaVersion=99;
  if(invalid==='ruleset')envelope.rulesetId='future-rules';
  if(invalid==='content')envelope.contentVersion='99.0.0';
  if(invalid==='battle-rule')envelope.data.activeMatch.battle.ruleRevision='99';
  const {checksum:old,...body}=envelope;const raw=JSON.stringify({...body,checksum:invalid==='checksum'?'bad':checksum(JSON.stringify(body))});
  mem.values.set(SLOT_KEYS[1],raw);mem.values.set('another-game:save','unrelated');const before=[...mem.values];const store=new SaveStore(mem),loaded=await store.load();
  assert.equal(loaded.kind,'recovery');if(loaded.kind==='recovery'){assert.equal(loaded.backup,null);assert.notEqual(loaded.reason,'');}
  await assert.rejects(store.save(freshProfile(NOW,'replacement'),NOW+1));assert.deepEqual([...mem.values],before);
});
for(const failure of ['before','after','read'] as const)test(`S12: backup recovery ${failure}-write failure preserves the valid fallback until an explicit reload`,async()=>{
  const mem=new Memory(),store=new SaveStore(mem),p=freshProfile(NOW,'backup');await store.load();await store.save(p,NOW);
  p.strategies.march.charges=30;await store.save(p,NOW+1);mem.values.set(SLOT_KEYS[0],'{broken');const original=mem.values.get(SLOT_KEYS[1]);
  const loaded=await store.load();assert.equal(loaded.kind,'recovery');if(loaded.kind!=='recovery')return;
  assert.equal(loaded.backup!.writtenAt,NOW);assert.equal(loaded.backup!.data.strategies.march.charges,0);mem.fail=failure;
  await assert.rejects(store.recoverBackup(loaded.backup!,NOW+2));assert.equal(mem.values.get(SLOT_KEYS[1]),original);
  mem.fail='none';const reloaded=await new SaveStore(mem).load();assert.equal(reloaded.kind,failure==='before'?'recovery':'ready');
  if(reloaded.kind==='ready'){assert.equal(reloaded.envelope.data.strategies.march.charges,0);assert.equal(reloaded.envelope.revision,2);}
  else if(reloaded.kind==='recovery')assert.equal(reloaded.backup!.revision,1);
});
test('stale writer cannot overwrite a more recent revision',async()=>{
  const mem=new Memory(),a=new SaveStore(mem),z=new SaveStore(mem),p=freshProfile(NOW,'g');await a.load();await z.load();await a.save(p,NOW);
  await assert.rejects(z.save(p,NOW+1),/已变化/);assert.equal(mem.values.size,1);
});
test('checksum covers the full envelope but is not a substitute for schema validation',()=>{
  const p=freshProfile(NOW,'g'),e=envelopeFor(p,1,NOW);e.data.strategies.march.charges=30;assert.throws(()=>decodeEnvelope(JSON.stringify(e)),/校验失败/);
});
