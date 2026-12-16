import {newBattleReview} from '../src/core/battle-review.ts';
import test from 'node:test';import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';import {GameView} from '../src/render/game.ts';import {canvasRecorder as drawing} from './canvas-recorder.ts';
import {syncCosmetics,BANNERS,SKINS,TITLES} from '../src/core/cosmetics.ts';import {MockAdService} from '../src/platform/ads.ts';import {createBattle,applyBattleAction} from '../src/core/battle.ts';import {neighbors} from '../src/core/maps.ts';
async function harness(width:number,height:number,enabled=false){
 let fail=false;const data=new Map<string,string>(),d=drawing(),s=new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,v){if(fail)throw Error('write failed');data.set(k,v);},async remove(k){data.delete(k);}},now:()=>1796356800000,random:()=>.3,notify:()=>{},events:()=>{},ads:new MockAdService(),rewardsEnabled:enabled});await s.load();s.profile!.rankPoints=600;s.profile!.highestRankPoints=600;syncCosmetics(s.profile!);const v=new GameView(d.ctx,s);v.viewport={width,height,top:44,bottom:34};let frame=1000;const draw=()=>{d.texts.length=0;v.draw(frame+=16);assert.equal(d.depth(),0);};return {s,v,d,draw,data,failWrite(){fail=true;}};
}
for(const [width,height]of [[280,508],[320,568],[375,812],[430,932]])test(`permanent collection ${width}: three safe home entries, all unlock controls reachable, read-only draw`,async()=>{
 const h=await harness(width!,height!);h.s.profile!.tutorialFirstWins=['L01'];h.draw();const before=JSON.stringify(h.s.profile),ids=['home-atlas','home-prepare','mansion'];
 const controls=ids.map(id=>h.v.regions.find(r=>r.id===id)!);for(const r of controls){assert.ok(r&&r.w>=44&&r.h>=44&&r.y+r.h<=height!-34);for(const q of controls)if(q!==r)assert.ok(r.x+r.w<=q.x||q.x+q.w<=r.x||q.y+q.h<=r.y||r.y+r.h<=q.y);}
 assert.doesNotMatch(h.d.texts.filter(t=>t.visible).map(t=>t.text).join(''),/周一清零|外观永存/);
 controls[2]!.run();assert.equal(h.s.page,'ranks');h.draw();
 const seen=new Set<string>(),texts=new Set<string>();
 const press=(id:string)=>{const r=h.v.regions.find(r=>r.id===id);assert.ok(r,id);r.run();h.draw();};
 press('profile-appearance');
 for(const kind of ['title','banner','skin']){
   press('appearance-'+kind);
   for(let i=0;i<30;i++){
     h.draw();h.v.regions.forEach(r=>{seen.add(r.id);assert.ok(r.x>=0&&r.x+r.w<=width!&&r.h>=44&&r.w>=44);});
     h.d.texts.filter(t=>t.visible).forEach(t=>texts.add(t.text));h.v.wheel(20);
   }
 }
 for(const t of TITLES)assert.ok(seen.has('title-'+t.id));
 for(const t of BANNERS)assert.ok(seen.has('banner-'+t.id));
 for(const skin of SKINS)assert.ok(seen.has('skin-'+skin.id));
 assert.match([...texts].join(''),/主帅资料.*主帅名帖.*行军战旗.*军阵外观/);assert.equal(JSON.stringify(h.s.profile),before);
 h.v.regions.find(r=>r.id==='back')!.run();assert.equal(h.s.page,'home');
});
test('preparation contains no ad entry even when the optional reward service is enabled',async()=>{
 for(const enabled of [false,true]){const h=await harness(375,812,enabled);h.s.page='prepare';h.draw();h.v.regions.find(r=>r.id==='prepare-options')!.run();for(let i=0;i<40;i++){h.draw();assert.ok(!h.v.regions.some(r=>r.id==='reward-map'));h.v.wheel(30);}}
});
test('all trail skins render moving armies without changing battle state, event IDs or hit regions',async()=>{
 const h=await harness(375,812);h.s.profile!.firstDragCompleted=true;const b=createBattle('A01',{id:'visual',ruleRevision:'1.8',firstDragCompleted:true,topology:{version:3,template:'radial',seed:101},ai:{version:2,difficulty:'beginner'},pace:{version:1,durationMs:180000}}),source=b.camps.find(c=>c.owner==='P')!;
 assert.ok(applyBattleAction(b,{kind:'dispatch',sourceId:source.id,targetId:neighbors(b,source.id)[0]!,faction:'P',sequence:1}).ok);b.gameMs=300;
 h.s.profile!.activeMatch={battle:b,modeId:'arena-four',review:newBattleReview(b),rankedCommitment:true,realStartedAt:1796356800000,startWeekId:h.s.profile!.weekId};h.s.page='battle';const before=JSON.stringify(b),regions:string[]=[];
 for(const skin of SKINS){h.s.profile!.cosmetics!.skin=skin.id;h.draw();assert.equal(JSON.stringify(b),before);regions.push(JSON.stringify(h.v.regions.map(({id,x,y,w,h})=>({id,x,y,w,h}))));}assert.equal(regions[0],regions[1]);assert.equal(regions[1],regions[2]);
});

test('profile tabs reveal locked titles, banner claims and skin progress without writes',async()=>{
 const {s,v,d,draw}=await harness(390,844);
 const p=s.profile!;p.rankPoints=p.highestRankPoints=29;
 p.cosmetics={version:1,title:'rookie',skin:'iron',unlockedTitles:['rookie'],unlockedSkins:['iron'],lifetimePassives:{farming:2,logistics:0,fortification:0}};
 const before=JSON.stringify(p);
 const tap=(id:string)=>{const r=v.regions.find(r=>r.id===id);assert.ok(r,'missing '+id);v.down(1,r.x+r.w/2,r.y+r.h/2);v.up(1,r.x+r.w/2,r.y+r.h/2);draw();};
 const text=()=>d.texts.filter(t=>t.visible).map(t=>t.text).join('');
 draw();tap('mansion');tap('profile-rank');assert.match(text(),/军司马.*还需 1 军功/);
 tap('profile-appearance');assert.match(text(),/江东火神.*29 \/ 30.*0 \/ 1/);
 tap('title-firelord');assert.equal(s.busy,0);
 tap('appearance-banner');assert.match(text(),/金穗军旗.*屯田.*2 \/ 3/);tap('banner-farming');
 tap('appearance-skin');assert.match(text(),/赤壁火纹.*29 \/ 60.*0 \/ 2/);tap('skin-ember');
 assert.equal(s.busy,0);assert.equal(JSON.stringify(s.profile),before);
});

test('three equipped items survive reload; stale tabs and a failed change preserve the last saved outfit',async()=>{
 const {s,v,draw,failWrite,data}=await harness(390,844);
 s.profile!.cosmetics.lifetimePassives!.farming=3;
 const find=(id:string)=>{const r=v.regions.find(r=>r.id===id);assert.ok(r,id);return r;};
 const tap=(id:string)=>{find(id).run();draw();};
 const save=async(id:string)=>{
   tap(id);for(let i=0;i<50&&s.busy;i++)await new Promise(r=>setImmediate(r));
   assert.equal(s.busy,0);draw();
 };
 draw();tap('mansion');tap('current-title');
 const stale=find('title-tiger');tap('appearance-banner');stale.run();assert.equal(s.busy,0);
 await save('banner-farming');assert.match(find('banner-farming').label,/已装备/);
 tap('appearance-title');await save('title-firelord');assert.match(find('title-firelord').label,/已装备/);
 tap('appearance-skin');await save('skin-ember');assert.match(find('skin-ember').label,/已装备/);
 const saved=structuredClone(s.profile!.cosmetics);
 assert.deepEqual([saved.title,saved.banner,saved.skin],['firelord','farming','ember']);
 await s.load();draw();assert.deepEqual(s.profile!.cosmetics,saved);assert.equal(s.profile!.rankPoints,600);
 tap('mansion');tap('current-title');const bytes=[...data];failWrite();await save('title-tiger');
 assert.equal(s.page,'recovery');assert.deepEqual(s.profile!.cosmetics,saved);assert.deepEqual([...data],bytes);
 await s.load();assert.deepEqual(s.profile!.cosmetics,saved);
});

test('active matches prevent all three changes from a profile opened at home',async()=>{
 const {s,v,draw,data}=await harness(390,844);
 s.profile!.cosmetics.lifetimePassives!.farming=3;
 assert.ok(await s.start('L01'));await s.pause('home');draw();
 const before=structuredClone(s.profile),bytes=[...data];
 const tap=(id:string)=>{const r=v.regions.find(r=>r.id===id);assert.ok(r,id);r.run();draw();};
 tap('mansion');tap('profile-appearance');
 for(const [kind,item]of [['title','firelord'],['banner','farming'],['skin','ember']]){
   tap('appearance-'+kind);const id=kind+'-'+item;
   assert.match(v.regions.find(r=>r.id===id)!.label,/战后换/);tap(id);assert.equal(s.busy,0);
 }
 assert.deepEqual(s.profile,before);assert.deepEqual([...data],bytes);
});

test('banner unlock notice opens the banner collection without equipping or changing the claim',async()=>{
 const {s,v,draw,data}=await harness(390,844),p=s.profile!;
 p.cosmetics.lifetimePassives!.farming=3;p.passiveLevels.farming=1;
 p.choice={choiceId:'claim',matchId:'last',kind:'passive',grantQuantity:1,candidateIds:['farming'],unlockSnapshot:['farming'],weekId:p.weekId,state:'claimed',selected:'farming'};
 const before=structuredClone(p),bytes=[...data];
 v.present({kind:'passive-claim',choiceId:'claim',cardId:'farming',before:0,after:1});draw();
 v.regions.find(r=>r.id==='reward-banner')!.run();draw();assert.equal(s.page,'ranks');
 assert.match(v.regions.find(r=>r.id==='banner-farming')!.label,/金穗军旗，装备/);
 v.escape();draw();assert.equal(s.page,'home');assert.deepEqual(s.profile,before);assert.deepEqual([...data],bytes);
});
