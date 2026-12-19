import test from 'node:test';
import assert from 'node:assert/strict';
import { createBattle,applyBattleAction,advanceBattle,factionOf } from '../src/core/battle.ts';
import { armyPosition,distance } from '../src/core/geometry.ts';
import { ALL_ACTIVE_IDS,strategyLoadoutOf,validStrategyLoadout,orderReady } from '../src/core/tactics.ts';
import { roadId,placeAmbush,planMovement,validManeuverState } from '../src/core/maneuvers.ts';
import { validateBattle } from '../src/app/validation.ts';
import { GameSession } from '../src/app/session.ts';
import { CARD_IDS } from '../src/core/progress.ts';
import { GameView } from '../src/render/game.ts';
import { canvasRecorder } from './canvas-recorder.ts';
const deck=['recall','march','supply','feint','barrage','ambush'] as const;
function setup(){const b=createBattle('A01',{id:'maneuvers',ruleRevision:'1.8',engagementVersion:1,strategyLoadout:[...deck],firstDragCompleted:true});for(const c of b.camps)if(c.owner)c.feintUntil=100000;return b;}
function send(b:ReturnType<typeof setup>,sourceId='A01-P1',targetId='A01-N2'){
 const source=b.camps.find(c=>c.id===sourceId)!;source.garrison=40;const f=factionOf(b,source.owner)!;
 const r=applyBattleAction(b,{kind:'dispatch',faction:f.id,sequence:f.lastActionSequence+1,sourceId,targetId});assert.ok(r.ok);return b.armies.at(-1)!;
}
function act(b:ReturnType<typeof setup>,cardId:'recall'|'ambush',targetId:string){return applyBattleAction(b,{kind:'card',faction:'P',sequence:factionOf(b,'P')!.lastActionSequence+1,cardId,targetId});}
test('recall reverses at the exact position, retains troops and accelerates, cancels volley/relay and arrives home',()=>{
 const b=setup(),a=send(b);advanceBattle(b,900);const p=armyPosition(a,b.gameMs),count=a.remainingCount,speed=a.speed;const result=act(b,'recall',a.id);assert.ok(result.ok);assert.equal(a.targetId,'A01-P1');assert.equal(a.speed,speed*1.3);assert.equal(a.remainingCount,count);assert.ok(distance(p,armyPosition(a,b.gameMs))<1e-9);assert.equal(a.volleyCheckAtMs,null);assert.equal(a.relayTargetId,undefined);assert.ok(validManeuverState(b));
 const q=armyPosition(a,b.gameMs+100);assert.ok(distance(q,a.to)<distance(p,a.to));assert.equal(factionOf(b,'P')!.orders!.readyAt.recall,24900);
 advanceBattle(b,a.arrivalAtMs);assert.equal(b.armies.length,0);assert.equal(b.camps.find(c=>c.id==='A01-P1')!.garrison,39);
});
test('invalid recall, lost home, repeated return and unavailable cards do not spend cooldown or alter snapshots',()=>{
 const b=setup(),a=send(b);advanceBattle(b,700);
 for(const id of ['missing',b.camps[0]!.id]){const before=JSON.stringify(b);assert.equal(act(b,'recall',id).ok,false);assert.equal(JSON.stringify(b),before);}
 const home=b.camps.find(c=>c.id===a.sourceId)!;home.owner='E1';let before=JSON.stringify(b);assert.equal(act(b,'recall',a.id).ok,false);assert.equal(JSON.stringify(b),before);home.owner='P';assert.ok(act(b,'recall',a.id).ok);factionOf(b,'P')!.orders!.readyAt.recall=0;before=JSON.stringify(b);assert.equal(act(b,'recall',a.id).ok,false);assert.equal(JSON.stringify(b),before);
 assert.equal(orderReady(b,factionOf(b,'P')!,'mobilize'),false);
});
test('ambush slows only hostile road middle, exact expiry restores speed and repeated placement extends',()=>{
 const b=setup(),a=send(b),id=roadId(a.sourceId,a.targetId),old=a.arrivalAtMs;
 placeAmbush(b,id,'P');assert.equal(a.arrivalAtMs,old);placeAmbush(b,id,'E1');assert.ok(a.arrivalAtMs>old);assert.ok(validManeuverState(b));
 const legs=a.maneuver!.segments;assert.ok(legs.length>=3);const middle=legs[1]!,v=distance(middle.from,middle.to)*1000/(middle.untilMs-middle.atMs);assert.ok(Math.abs(v/a.speed-.55)<.002);
 const before=JSON.stringify(b);assert.equal(act(b,'ambush','bad-road').ok,false);assert.equal(JSON.stringify(b),before);
 placeAmbush(b,id,'E1');assert.equal(b.ambushes!.find(z=>z.faction==='E1')!.untilMs,20000);
 const c=setup(),army=send(c);c.gameMs=1000;const position=armyPosition(army,c.gameMs);placeAmbush(c,roadId(army.sourceId,army.targetId),'E1');assert.ok(distance(position,armyPosition(army,c.gameMs))<1e-9);
});
test('slowdown expiry inside the zone creates a speed boundary; stepping and one-shot advances agree',()=>{
 const b=setup(),a=send(b);b.ambushes=[{roadId:roadId(a.sourceId,a.targetId),faction:'E1',untilMs:2000}];planMovement(b,a,armyPosition(a,0));assert.ok(a.maneuver!.segments.some(s=>s.untilMs===2000));
 const after=a.maneuver!.segments.find(s=>s.atMs===2000)!;assert.ok(Math.abs(distance(after.from,after.to)*1000/(after.untilMs-after.atMs)-a.speed)<.02);
 const one=structuredClone(b),many=structuredClone(b);advanceBattle(one,5000);for(let t=17;t<5000;t+=17)advanceBattle(many,t);advanceBattle(many,5000);assert.deepEqual(many,one);
});
test('invalid targets and tutorials reject orders; absent configuration defaults without mutation',()=>{
 const old=createBattle('A01',{id:'old',ruleRevision:'1.8'}),tutorial=createBattle('L01',{id:'lesson'});
 for(const b of [old,tutorial]){const before=JSON.stringify(b);assert.equal(applyBattleAction(b,{kind:'card',cardId:'ambush',targetId:'x',faction:'P',sequence:1}).ok,false);assert.equal(JSON.stringify(b),before);assert.equal(b.maneuverVersion,b===tutorial?undefined:1);}
 const p={};assert.deepEqual(strategyLoadoutOf(p),ALL_ACTIVE_IDS);assert.deepEqual(p,{});assert.equal(validStrategyLoadout([...deck]),true);assert.equal(validStrategyLoadout([...deck,'recall']),false);assert.equal(validStrategyLoadout(['recall','recall',...ALL_ACTIVE_IDS.slice(0,4)]),false);
});
test('save validation accepts live recall/ambush and rejects corrupted routes and legacy injection',()=>{
 const b=createBattle('A01',{id:'save',ruleRevision:'1.8',strategyLoadout:[...deck],firstDragCompleted:true}),a=send(b);advanceBattle(b,500);assert.ok(act(b,'recall',a.id).ok);validateBattle(b);const clone=structuredClone(b);clone.armies[0]!.maneuver!.segments[0]!.to.x+=10;assert.throws(()=>validateBattle(clone));const speed=structuredClone(b);speed.armies[0]!.maneuver!.segments[0]!.untilMs+=100;speed.armies[0]!.arrivalAtMs+=100;assert.throws(()=>validateBattle(speed));const old=structuredClone(b);delete old.maneuverVersion;assert.throws(()=>validateBattle(old));
});
async function sessionHarness(){const data=new Map<string,string>(),s=new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,v){data.set(k,v);},async remove(k){data.delete(k);}},now:()=>1796263200000,random:()=>.2,notify:()=>{},events:()=>{}});await s.load();s.profile!.firstDragCompleted=true;s.profile!.tutorialFirstWins=['L01','L02','L03'];s.profile!.unlockedCardIds=[...CARD_IDS];s.profile!.unlockedActiveManeuvers.push('ambush','recall');return {s,data};}
test('six-slot choice persists through reload, new battle uses it, prepare scroll keeps start button accessible',async()=>{
 const {s,data}=await sessionHarness();assert.ok(await s.selectStrategies([...deck]));const reload=new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,v){data.set(k,v);},async remove(k){data.delete(k);}},now:()=>1796263200000,random:()=>.3,notify:()=>{},events:()=>{}});await reload.load();assert.deepEqual(reload.strategyLoadout,deck);
 const d=canvasRecorder(),v=new GameView(d.ctx,reload);v.viewport={width:390,height:844,top:47,bottom:34};reload.page='prepare';v.draw(0);v.regions.find(r=>r.id==='prepare-options')!.run();v.draw(1);assert.ok(!v.regions.some(r=>r.id==='start-arena'));v.escape();assert.ok(reload.challenge?.fair);reload.toggleFairChallenge();v.draw(2);v.regions.find(r=>r.id==='prepare-deck')!.run();v.draw(2);v.wheel(10000);v.draw(2);assert.ok(v.regions.some(r=>r.id==='reserve-mobilize'));const start=v.regions.find(r=>r.id==='prepare-presets')!;assert.ok(start.y+start.h<=810);assert.ok(v.regions.filter(r=>r.id.startsWith('reserve-')).every(r=>r.y+r.h<start.y));
 v.regions.find(r=>r.id==='prepare-deck')!.run();v.draw(3);assert.ok(v.regions.some(r=>r.id==='start-arena'&&r.y+r.h<=810));assert.ok(await reload.startFormal());v.draw(3);assert.deepEqual(v.regions.filter(r=>r.id.startsWith('card-')).map(r=>r.id),deck.map(id=>'card-'+id));assert.equal(reload.match!.battle.maneuverVersion,1);assert.equal(await reload.selectStrategies(ALL_ACTIVE_IDS),false);
});

test('returning archers cancel their pending shot, and hostile ambush affects both road directions without stacking',()=>{
 const b=setup(),source=b.camps.find(c=>c.type==='archery')!;source.owner='P';source.feintUntil=100000;
 const route=battleMap(b).roads.find(([x,y])=>x===source.id||y===source.id)!;const destination=route[0]===source.id?route[1]:route[0];
 const a=send(b,source.id,destination);advanceBattle(b,100);assert.equal(a.volleyState,'pending');assert.ok(act(b,'recall',a.id).ok);assert.equal(a.volleyState,null);assert.equal(a.volleyCheckAtMs,null);
 const c=setup(),forward=send(c),target=c.camps.find(v=>v.id===forward.targetId)!;target.owner='E1';target.feintUntil=100000;const reverse=send(c,target.id,forward.sourceId),id=roadId(forward.sourceId,forward.targetId);
 placeAmbush(c,id,'E2');const first=forward.arrivalAtMs,second=reverse.arrivalAtMs;placeAmbush(c,id,'E3');assert.equal(forward.arrivalAtMs,first);assert.equal(reverse.arrivalAtMs,second);assert.ok(validManeuverState(c));
});
import { battleMap } from '../src/core/maps.ts';
async function idle(s:GameSession){while(s.busy)await new Promise(r=>setImmediate(r));}
test('real Canvas taps recall an army and card drag places ambush; switching loadout never adds a seventh slot',async()=>{
 const {s}=await sessionHarness();await s.selectStrategies([...deck]);await s.startFormal();const b=s.match!.battle,d=canvasRecorder(),v=new GameView(d.ctx,s);v.viewport={width:390,height:844,top:47,bottom:34};v.draw(0);
 const point=(p:{x:number;y:number})=>(v as unknown as {point(p:{x:number;y:number}):{x:number;y:number}}).point(p);
 const a=send(b);advanceBattle(b,500);v.draw(1);
 const tap=(id:string)=>{const r=v.regions.find(r=>r.id===id)!;assert.ok(r);v.down(1,r.x+r.w/2,r.y+r.h/2);v.up(1,r.x+r.w/2,r.y+r.h/2);};
 tap('card-recall');v.draw(2);const pos=point(armyPosition(a,b.gameMs));v.down(2,pos.x,pos.y-5);v.up(2,pos.x,pos.y-5);await idle(s);assert.equal(s.match!.battle.armies[0]!.maneuver?.returning,true);v.draw(3);
 const r=v.regions.find(r=>r.id==='card-ambush')!,road=battleMap(s.match!.battle).roads[0]!,from=s.match!.battle.camps.find(c=>c.id===road[0])!,to=s.match!.battle.camps.find(c=>c.id===road[1])!,mid=point({x:(from.x+to.x)/2,y:(from.y+to.y)/2});
 v.down(3,r.x+r.w/2,r.y+r.h/2);v.move(3,mid.x,mid.y);v.draw(4);v.up(3,mid.x,mid.y);await idle(s);assert.ok(s.match!.battle.ambushes!.some(z=>z.roadId===roadId(...road)&&z.faction==='P'));v.draw(5);assert.equal(v.regions.filter(r=>deck.some(id=>r.id==='card-'+id)).length,6);
});
