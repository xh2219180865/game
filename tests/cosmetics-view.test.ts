import test from 'node:test';import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';import {GameView} from '../src/render/game.ts';import {canvasRecorder as drawing} from './canvas-recorder.ts';
import {syncCosmetics,TITLES,SKINS} from '../src/core/cosmetics.ts';import {MockAdService} from '../src/platform/ads.ts';import {createBattle,applyBattleAction} from '../src/core/battle.ts';import {neighbors} from '../src/core/maps.ts';
async function harness(width:number,height:number,enabled=false){
 const data=new Map<string,string>(),d=drawing(),s=new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,v){data.set(k,v);},async remove(k){data.delete(k);}},now:()=>1796356800000,random:()=>.3,notify:()=>{},events:()=>{},ads:new MockAdService(),rewardsEnabled:enabled});await s.load();s.profile!.rankPoints=600;s.profile!.highestRankPoints=600;syncCosmetics(s.profile!);const v=new GameView(d.ctx,s);v.viewport={width,height,top:44,bottom:34};let frame=1000;const draw=()=>{d.texts.length=0;v.draw(frame+=16);assert.equal(d.depth(),0);};return {s,v,d,draw};
}
for(const [width,height]of [[280,508],[320,568],[375,812],[430,932]])test(`permanent collection ${width}: four safe home entries, all unlock controls reachable, read-only draw`,async()=>{
 const h=await harness(width!,height!);h.s.profile!.tutorialFirstWins=['L01'];h.draw();const before=JSON.stringify(h.s.profile),ids=['lessons','library','wardrobe','leaderboard'];
 const controls=ids.map(id=>h.v.regions.find(r=>r.id===id)!);for(const r of controls){assert.ok(r&&r.w>=44&&r.h>=44&&r.y+r.h<=height!-34);for(const q of controls)if(q!==r)assert.ok(r.x+r.w<=q.x||q.x+q.w<=r.x);}
 assert.ok(h.d.texts.filter(t=>t.visible).map(t=>t.text).join('').includes('外观永存'));
 controls[2]!.run();assert.equal(h.s.page,'wardrobe');const seen=new Set<string>(),texts=new Set<string>();for(let i=0;i<110;i++){h.draw();h.v.regions.forEach(r=>{seen.add(r.id);assert.ok(r.x>=0&&r.x+r.w<=width!&&r.h>=44);});h.d.texts.filter(t=>t.visible).forEach(t=>texts.add(t.text));h.v.wheel(20);}
 for(const t of TITLES)assert.ok(seen.has(`title-${t.id}`));for(const skin of SKINS)assert.ok(seen.has(`skin-${skin.id}`));assert.ok([...texts].join('').includes('永久收藏'));assert.equal(JSON.stringify(h.s.profile),before);
 h.v.regions.find(r=>r.id==='back')!.run();assert.equal(h.s.page,'home');
});
test('ads are absent by default; explicit demo offers a cancellable explanation and only rerolls after confirmation',async()=>{
 for(const enabled of [false,true]){const h=await harness(375,812,enabled);h.s.page='prepare';h.draw();h.v.regions.find(r=>r.id==='prepare-options')!.run();let r;for(let i=0;i<70;i++){h.draw();r=h.v.regions.find(r=>r.id==='reward-map');if(r)break;h.v.wheel(30);}if(!enabled){assert.equal(r,undefined);continue;}assert.ok(r);assert.match(r.label,/演示/);const before=JSON.stringify(h.s.profile),topology=JSON.stringify(h.s.nextTopology);r.run();h.draw();assert.ok(h.d.texts.map(t=>t.text).join('').includes('不播放真实广告'));h.v.regions.find(r=>r.id==='modal-cancel')!.run();assert.equal(JSON.stringify(h.s.profile),before);assert.equal(JSON.stringify(h.s.nextTopology),topology);}
});
test('all trail skins render moving armies without changing battle state, event IDs or hit regions',async()=>{
 const h=await harness(375,812);h.s.profile!.firstDragCompleted=true;const b=createBattle('A01',{id:'visual',ruleRevision:'1.8',firstDragCompleted:true,topology:{version:3,template:'radial',seed:101},ai:{version:2,difficulty:'beginner'},pace:{version:1,durationMs:180000}}),source=b.camps.find(c=>c.owner==='P')!;
 assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId:source.id,targetId:neighbors(b,source.id)[0]!,faction:'P',sequence:1}).ok);b.gameMs=300;
 h.s.profile!.activeMatch={battle:b,modeId:'arena-four',rankedCommitment:true,realStartedAt:1796356800000,startWeekId:h.s.profile!.weekId};h.s.page='battle';const before=JSON.stringify(b),regions:string[]=[];
 for(const skin of SKINS){h.s.profile!.cosmetics!.skin=skin.id;h.draw();assert.equal(JSON.stringify(b),before);regions.push(JSON.stringify(h.v.regions.map(({id,x,y,w,h})=>({id,x,y,w,h}))));}assert.equal(regions[0],regions[1]);assert.equal(regions[1],regions[2]);
});
