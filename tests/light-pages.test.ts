import {newBattleReview} from '../src/core/battle-review.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameView } from '../src/render/game.ts';
import { GameSession } from '../src/app/session.ts';
import { freshProfile } from '../src/core/progress.ts';
import { createBattle } from '../src/core/battle.ts';

const NOW=Date.parse('2026-09-12T12:00:00+08:00');
function harness(width=320,height=568){
  let writes=0;
  const labels:{text:string;y:number}[]=[],state:Record<string,unknown>={};
  const ctx=new Proxy(state,{
    get(t,key){
      if(key in t)return t[String(key)];
      if(key==='measureText')return (text:string)=>({width:[...text].length*7});
      if(key==='fillText')return (text:string,_x:number,y:number)=>labels.push({text,y});
      if(key==='createLinearGradient'||key==='createRadialGradient')return ()=>({addColorStop(){}});
      return ()=>{};
    },set(t,key,value){t[String(key)]=value;return true;},
  }) as unknown as CanvasRenderingContext2D;
  const session=new GameSession({storage:{async read(){return null;},async write(){writes++;},async remove(){writes++;}},now:()=>NOW,random:()=>.3,notify:()=>{},events:()=>{}});
  session.profile=freshProfile(NOW,'light-page-audit');
  const view=new GameView(ctx,session);view.viewport={width,height,top:16,bottom:12};
  const find=(id:string)=>{const region=view.regions.find(r=>r.id===id);assert.ok(region,`missing visible ${id}`);return region;};
  return {session,view,labels,find,writes:()=>writes};
}

for(const [width,height]of [[320,568],[375,812],[430,932]] as const)test(`strategy album ${width}: unlock status stays distinct while personal stock is absent from the catalogue`,()=>{
  const {session,view,labels,find,writes}=harness(width,height);
  session.profile!.unlockedCardIds=['mobilize'];session.page='library';view.draw(0);
  const before=JSON.stringify(session.profile),beforeWrites=writes();
  const seek=(id:string)=>{view.wheel(-10000);view.draw(10);for(let i=0;i<160;i++){if(view.regions.some(r=>r.id===id))return find(id);view.wheel(12);view.draw(20+i*200);}assert.fail(`unreachable ${id}`);};
  assert.ok(!labels.some(l=>/持有|累计|已解锁 \d/.test(l.text)));
  assert.equal(seek('library-mobilize').label,'查看鸣鼓征兵，已解锁');
  assert.equal(seek('library-march').label,'查看急行强袭，已解锁');
  assert.ok(seek('library-farming').label.endsWith('未解锁'));
  for(const id of ['farming','mobilize']){
    seek(`library-${id}`).run();view.draw(400);labels.length=0;view.draw(600);
    const offset=(view as unknown as {scroll:number}).scroll;
    assert.match(labels.map(l=>l.text).join(''),id==='farming'?/解锁条件.*通关/:/冷却 34 秒/);
    assert.ok(!view.regions.some(r=>r.id.startsWith('library-')),'detail owns the whole scene');
    assert.ok(!labels.some(l=>/持有|累计|当前增益/.test(l.text)));
    find('card-sheet-close').run();view.draw(800);assert.equal((view as unknown as {scroll:number}).scroll,offset);
  }
  assert.equal(JSON.stringify(session.profile),before);assert.equal(writes(),beforeWrites);
});

for(const [width,height]of [[320,568],[375,812],[430,932]] as const)test(`preparation ${width}: map controls expand independently of the selected strategy`,()=>{
  const {session,view,find,writes}=harness(width,height);session.profile!.tutorialFirstWins=['L01'];session.profile!.unlockedActiveManeuvers.push('recall');session.page='prepare';view.draw(0);
  const before=JSON.stringify(session.profile);
  find('prepare-deck').run();view.draw(0);view.wheel(10000);view.draw(0);find('reserve-recall').run();view.draw(0);
  assert.match(find('reserve-recall').label,/已选/);
  find('prepare-deck').run();view.draw(0);view.wheel(-10000);view.draw(0);
  find('prepare-options').run();view.draw(1);
  assert.deepEqual(view.regions.map(r=>r.id),['campaign-copy','campaign-fair','campaign-advanced','prepare-options']);
  find('campaign-advanced').run();view.draw(2);
  view.wheel(10);view.draw(2);
  assert.ok(view.regions.every(r=>r.h>=44&&r.w>=44),'the original 320 px regression left four 6 px card strips clickable');
  assert.deepEqual(view.regions.map(r=>r.id).sort(),['campaign-advanced','campaign-code','campaign-copy','campaign-fair','campaign-import','prepare-options']);
  assert.equal(find('prepare-options').label,'返回布阵');
  find('prepare-options').run();view.draw(3);
  view.draw(4);assert.ok(find('fair-rules'));
  view.wheel(-10000);view.draw(5);assert.ok(!view.regions.some(r=>r.id==='map-reroll'));
  const seek=(id:string)=>{
    view.wheel(-10000);view.draw(4);
    for(let i=0;i<120&&!view.regions.some(r=>r.id===id);i++){view.wheel(12);view.draw(5+i);}
    return find(id);
  };
  seek('back').run();session.returnToConquest();seek('home-daily').run();seek('atlas-random').run();view.draw(130);
  const reroll=find('map-reroll'),reached=new Set<string>();
  for(let i=0;i<80;i++){
    for(const r of view.regions){
      assert.ok(r.h>=44&&r.w>=44,`${r.id} must retain a usable touch region`);
      assert.ok(r.y>=view.viewport.top&&r.y+r.h<=height-12);
      reached.add(r.id);
    }
    view.wheel(10);view.draw(i+131);
  }
  for(const id of ['map-radial','map-pass','map-poisson','map-reroll','prepare-duration','prepare-difficulty','start-arena'])assert.ok(reached.has(id),id);
  assert.ok(!reached.has('campaign-copy'));
  seek('prepare-atlas').run();seek('atlas-radial').run();view.draw(215);
  const fixed=session.nextTopology;
  reroll.run();assert.deepEqual(session.nextTopology,fixed,'a stale reroll cannot change a preset');
  seek('prepare-deck').run();view.draw(215);view.wheel(10000);view.draw(216);
  assert.doesNotMatch(find('reserve-recall').label,/已选/,'changing maps cancels the unfinished swap');
  find('prepare-deck').run();view.draw(217);
  const start=find('start-arena');assert.equal(start.h,60);assert.ok(start.y+start.h<=height-12);
  assert.ok(!view.regions.some(r=>r.id==='map-mode'));
  assert.equal(JSON.stringify(session.profile),before);assert.equal(writes(),0);
});

test('switching an expanded about section keeps its new heading and opening explanation visible',()=>{
  const {session,view,labels,find,writes}=harness();session.page='settings';view.draw(0);view.wheel(9999);view.draw(0);find('about').run();view.draw(0);find('about-rules').run();view.draw(0);const before=JSON.stringify(session.profile);
  find('about-section-0').run();view.draw(1);view.wheel(80);view.draw(2);
  const clicked=find('about-section-1');assert.ok(clicked.y>=80);
  clicked.run();labels.length=0;view.draw(3);
  const selected=find('about-section-1');assert.ok(selected.label.endsWith('−'));
  assert.ok(selected.y>=80&&selected.y+selected.h<=556,'a newly opened heading must not jump underneath the header');
  const opening=labels.find(line=>line.text.startsWith('步兵营产兵快'));
  assert.ok(opening&&opening.y>selected.y+selected.h&&opening.y<556,'the beginning of the selected explanation remains visible');
  selected.run();view.draw(4);assert.ok(find('about-section-1').label.endsWith('+'));
  clicked.run();view.draw(5);assert.ok(find('about-section-1').label.endsWith('+'),'an old collapsed/expanded callback cannot reopen a different UI state');
  assert.equal(JSON.stringify(session.profile),before);assert.equal(writes(),0);
});



test('scroll clipping retains 44 px targets and required entries across pause, settings, ranks and library at three widths',async()=>{
  const {loadArt}=await import('../src/render/assets.ts');
  await loadArt(()=>{
    const image={width:1774,height:1086,onload:null,onerror:null} as unknown as import('../src/render/assets.ts').ArtImage;
    Object.defineProperty(image,'src',{set(){queueMicrotask(()=>image.onload?.(new Event('load')));}});return image;
  });
  const required={
    pause:['back','resume','save-home','forfeit','pause-settings','pause-details'],
    settings:['back','setting-sound','setting-music','setting-vibration','setting-reducedMotion','about','reset'],
    ranks:['back','profile-career','profile-rank','profile-appearance','title-rookie','banner-plain','skin-iron'],
    library:['back',...['mobilize','march','supply','feint','farming','logistics','fortification'].map(id=>`library-${id}`)],
  };
  for(const [width,height]of [[320,568],[375,812],[430,932]] as const)for(const page of ['pause','settings','ranks','library'] as const){
    const {session,view,find,writes}=harness(width,height);
    const battle=createBattle('A01',{id:`scroll-${page}-${width}`,firstDragCompleted:true});
    session.profile!.activeMatch={battle,modeId:'arena-four',review:newBattleReview(battle),rankedCommitment:true,realStartedAt:NOW,startWeekId:session.profile!.weekId};
    session.page=page;view.draw(0);
    const before=JSON.stringify(session.profile),seen=new Set<string>();let opened=false;
    for(let frame=0;frame<155;frame++){
      for(const r of view.regions){
        assert.ok(r.h>=44&&r.w>=44,`${page} ${width}: ${r.id} clipped to ${r.w}×${r.h}`);
        assert.ok(r.y>=16&&r.y+r.h<=height-12,`${page} ${width}: ${r.id} outside safe touch bounds`);
        seen.add(r.id);
      }
      if(page==='ranks'&&frame%32===0&&frame<128){
        find(['profile-rank','profile-appearance','appearance-banner','appearance-skin'][frame/32]!).run();view.draw(frame+2);
      }
      if(page==='pause'&&!opened&&view.regions.some(r=>r.id==='pause-details')){find('pause-details').run();opened=true;view.draw(frame+2);}
      view.wheel(13);view.draw(frame+2);
    }
    for(const id of required[page])assert.ok(seen.has(id),`${page} ${width}: ${id} must remain reachable by scrolling`);
    assert.equal(JSON.stringify(session.profile),before);assert.equal(writes(),0);
  }
});

for(const expired of [false,true])test(`pause ${expired}: one primary action and an explicit close affordance`,()=>{
  const {session,view,labels,find}=harness();const battle=createBattle('A01',{id:'pause-close',firstDragCompleted:true});battle.status='paused';
  session.profile!.activeMatch={battle,modeId:'arena-four',review:newBattleReview(battle),rankedCommitment:true,realStartedAt:NOW-(expired?86400001:0),startWeekId:session.profile!.weekId};session.page='pause';view.draw(0);
  assert.ok(labels.some(l=>l.text==='×'));assert.ok(!labels.some(l=>l.text==='继续'||l.text==='返回'));
  assert.equal(view.regions.filter(r=>r.id==='resume').length,expired?0:1);assert.ok(find('back').label.startsWith('关闭暂停面板'));
});
