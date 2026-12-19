import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {validateProfile} from '../src/app/validation.ts';
import {encodeCampaign} from '../src/core/campaign.ts';
import {AMBUSH,MOBILIZE,RAMPART} from '../src/core/config.ts';
import {CARD_IDS,CARDS} from '../src/core/progress.ts';
import {ALL_ACTIVE_IDS,SELECTABLE_ACTIVE_IDS,STRATEGY_PRESETS,recommendedDeck,tacticCooldown,validStrategyLoadout} from '../src/core/tactics.ts';
import {ART_SOURCES,loadArt,type ArtImage} from '../src/render/assets.ts';
import {preparationLayout} from '../src/render/strategy-pages.ts';
import {GameView} from '../src/render/game.ts';
import {canvasRecorder} from './canvas-recorder.ts';

async function setup(width=390,height=844,top=47,bottom=34){
  const data=new Map<string,string>(),d=canvasRecorder();
  let fail=false,clock=0;
  const s=new GameSession({
    storage:{async read(k){return data.get(k)??null;},async write(k,v){if(fail)throw Error('write failure');data.set(k,v);},async remove(k){data.delete(k);}},
    now:()=>1796263200000,random:()=>.3,notify(){},events(){},
  });
  await s.load();
  const p=s.profile!;p.tutorialFirstWins=['L01','L02','L03'];p.firstDragCompleted=true;p.unlockedCardIds=[...CARD_IDS];
  p.unlockedActiveManeuvers=[...SELECTABLE_ACTIVE_IDS];
  s.page='prepare';
  const v=new GameView(d.ctx,s);v.viewport={width,height,top,bottom};
  const draw=()=>{d.texts.length=0;d.images.length=0;v.draw(++clock*100);assert.equal(d.depth(),0);};
  const find=(id:string)=>{const r=v.regions.find(r=>r.id===id);assert.ok(r,'missing '+id);return r;};
  const tap=(id:string)=>{
    if(!v.regions.some(r=>r.id===id)){
      v.wheel(-10000);draw();
      for(let i=0;i<60&&!v.regions.some(r=>r.id===id);i++){v.wheel(12);draw();}
    }
    const r=find(id),x=r.x+r.w/2,y=r.y+r.h/2;
    v.down(1,x,y);v.up(1,x,y);draw();
  };
  const hold=(id:string)=>{
    const key=(s.strategyLoadout.includes(id as any)?'equipped-':'reserve-')+id;
    if(!v.regions.some(r=>r.id===key)){
      v.wheel(-10000);draw();for(let i=0;i<60&&!v.regions.some(r=>r.id===key);i++){v.wheel(12);draw();}
    }
    const r=find(key),x=r.x+r.w/2,y=r.y+r.h/2;
    v.down(2,x,y);for(let i=0;i<4;i++)draw();v.up(2,x,y);draw();
  };
  const saved=async()=>{await new Promise(resolve=>setImmediate(resolve));assert.equal(s.busy,0);draw();};
  const text=()=>d.texts.filter(t=>t.visible).map(t=>t.text).join('');
  draw();return {s,v,d,data,draw,find,tap,hold,saved,text,fail:()=>{fail=true;}};
}

test('preparation previews the six equipped orders then shows all eight with artwork, names, cooldown and full-size targets and long-press details',async()=>{
  await loadArt(()=>{
    const image:ArtImage={width:1536,height:1024,onload:null,onerror:null,src:''};
    queueMicrotask(()=>image.onload?.(new Event('load')));return image;
  });
  for(const dims of [[390,844,47,34],[390,844,96,34],[375,812,59,34],[360,740,32,16],[360,740,47,34],[430,932,59,34]] as const){
    const {s,v,d,find,tap,text}=await setup(...dims);
    assert.equal(v.regions.filter(r=>r.id.startsWith('equipped-')).length,6);
    assert.ok(!v.regions.some(r=>r.id.startsWith('reserve-')));
    assert.equal(d.images.filter(src=>src===ART_SOURCES.cards||src===ART_SOURCES.orders).length,6);
    const slots=v.regions.filter(r=>r.id.startsWith('equipped-'));
    assert.equal(new Set(slots.map(r=>r.y)).size,1);
    assert.ok(slots.every(r=>r.w>=44&&r.h>=44));
    tap('equipped-march');assert.match(v.modal!.body,/冷却[\s\S]*倍/);tap('modal-confirm');
    tap('prepare-deck');assert.ok(!v.regions.some(r=>['map-preview','prepare-duration','prepare-difficulty','start-arena'].includes(r.id)));
    assert.match(text(),/上阵策略（6 张）/);
    assert.equal(d.texts.filter(t=>t.visible&&t.text==='i').length,0);
    assert.equal(d.images.filter(src=>src===ART_SOURCES.cards||src===ART_SOURCES.orders).length,SELECTABLE_ACTIVE_IDS.length);
    for(const id of SELECTABLE_ACTIVE_IDS){
      const r=find((s.strategyLoadout.includes(id)?'equipped-':'reserve-')+id);
      const labels=d.texts.filter(t=>t.visible&&t.left>=r.x&&t.right<=r.x+r.w&&t.y>=r.y&&t.y<=r.y+r.h);
      assert.ok(labels.some(t=>t.text===CARDS[id].name));assert.ok(labels.some(t=>t.text.endsWith(tacticCooldown(s.formalPreview,id)/1000+' 秒')));
      assert.ok(!v.regions.some(r=>r.id.startsWith('strategy-detail-')));
      assert.ok(r.w>=44&&r.h>=44&&r.y+r.h<=find('prepare-presets').y);
    }
  }
});

test('reserve first, equipped first, then slot exchange persist one ordered deck through challenge start',async()=>{
  const {s,v,tap,find,draw,saved,text}=await setup();
  s.profile!.passiveLevels={fortification:4,farming:3,logistics:4};
  s.enterFairChallenge();s.toggleFairChallenge();
  const code=s.preparationCode()!;assert.ok(s.importCampaign(code));s.toggleFairChallenge();draw();
  const challenge=s.challenge,camps=structuredClone(s.formalPreview.camps);
  tap('prepare-deck');tap('reserve-ambush');assert.match(text(),/要换下的上阵卡/);tap('equipped-mobilize');await saved();
  assert.match(find('equipped-ambush').label,/1号位 伏兵截道/);
  assert.match(find('reserve-mobilize').label,/鸣鼓征兵/);
  tap('equipped-march');assert.match(text(),/已选 急行强袭/);tap('reserve-recall');await saved();
  tap('equipped-ambush');tap('equipped-rampart');await saved();
  const deck=['rampart','recall','supply','feint','barrage','ambush'];
  assert.deepEqual(s.strategyLoadout,deck);assert.deepEqual(s.formalPreview.camps,camps);
  assert.equal(s.challenge,challenge);assert.equal(s.preparationCode(),code);
  tap('prepare-deck');tap('prepare-info');assert.match(v.modal!.body,/仅修改地图或赛制才会退出/);tap('modal-confirm');assert.equal(find('start-arena').label,'接受挑战 · 开始');
  tap('start-arena');await saved();assert.equal(s.match!.challengeCode,code);
  assert.deepEqual(v.regions.filter(r=>r.id.startsWith('card-')).map(r=>r.id),deck.map(id=>'card-'+id));
});

test('drag to swap or replace a strategy, ignore a drop on the preset button and keep the saved order',async()=>{
  const {s,v,find,tap,saved,data}=await setup();tap('prepare-deck');
  const drag=(from:string,to:string)=>{
    const a=find(from),b=find(to);
    v.down(1,a.x+a.w/2,a.y+a.h/2);v.move(1,b.x+b.w/2,b.y+b.h/2);v.up(1,b.x+b.w/2,b.y+b.h/2);
  };
  const before=[...data];
  drag('equipped-march','prepare-presets');await saved();
  assert.deepEqual([...data],before);assert.equal(s.match,null);
  drag('equipped-mobilize','equipped-march');await saved();
  assert.deepEqual(s.strategyLoadout.slice(0,2),['march','mobilize']);
  drag('reserve-recall','equipped-mobilize');await saved();
  const order=['march','recall','supply','feint','barrage','rampart'];
  assert.deepEqual(s.strategyLoadout,order);await s.load();assert.deepEqual(s.strategyLoadout,order);
});

test('first tap, cancellation, stale input, switching reserves and leaving the page do not change the deck',async()=>{
  const {s,v,find,draw,tap,data}=await setup(),before=[...data],stale=find('equipped-march');
  tap('prepare-deck');tap('reserve-ambush');stale.run();draw();assert.match(find('reserve-ambush').label,/已选/);
  tap('reserve-recall');assert.match(find('reserve-recall').label,/已选/);assert.doesNotMatch(find('reserve-ambush').label,/已选/);
  tap('reserve-recall');tap('equipped-march');tap('equipped-march');assert.doesNotMatch(find('equipped-march').label,/已选/);
  tap('equipped-feint');v.escape();draw();assert.equal(s.page,'prepare');assert.doesNotMatch(find('equipped-feint').label,/已选/);
  tap('reserve-ambush');tap('prepare-deck');tap('back');assert.equal(s.page,'home');s.page='prepare';draw();
  assert.ok(!v.regions.some(r=>r.id.startsWith('reserve-')));tap('prepare-deck');
  assert.doesNotMatch(find('reserve-ambush').label,/已选/);
  assert.equal(s.busy,0);assert.deepEqual([...data],before);assert.deepEqual(s.strategyLoadout,ALL_ACTIVE_IDS);
});

test('the map background opens the atlas, while cities keep their tactical preview',async()=>{
  const {s,v,find,draw,tap,data}=await setup(),before=[...data];
  const map=find('map-preview');
  v.down(1,map.x+8,map.y+10);v.up(1,map.x+8,map.y+10);draw();
  assert.equal(s.page,'atlas');v.escape();draw();assert.equal(s.page,'prepare');
  tap('preview-'+s.formalPreview.camps.find(c=>c.owner==='P')!.id);
  assert.match(v.modal!.body,/相邻/);v.escape();draw();find('start-arena');
  assert.deepEqual([...data],before);
});

test('long press opens details once, without selecting or swapping, and dragging cancels it',async()=>{
  const {s,v,tap,find,draw,data}=await setup(),before=[...data];
  tap('prepare-deck');tap('reserve-recall');
  const r=find('equipped-march'),x=r.x+10,y=r.y+12;
  v.down(1,x,y);v.move(1,x+20,y);for(let i=0;i<6;i++)draw();v.up(1,x+20,y);draw();
  assert.match(find('reserve-recall').label,/已选/);
  v.down(2,x,y);for(let i=0;i<3;i++)draw();
  assert.ok(find('equipped-march'));draw();find('card-sheet-close');
  v.up(2,x,y);draw();find('card-sheet-close');
  v.escape();draw();assert.match(find('reserve-recall').label,/已选/);
  assert.deepEqual(s.strategyLoadout,ALL_ACTIVE_IDS);assert.deepEqual([...data],before);
});

test('details and the settings sheet preserve the selected card and scroll offset',async()=>{
  const {s,v,tap,hold,find,draw,data}=await setup(320,568,16,12),before=[...data];
  tap('prepare-deck');v.wheel(10000);draw();
  tap('reserve-recall');const y=find('reserve-recall').y;
  hold('ambush');assert.equal(s.page,'prepare');
  assert.deepEqual(v.regions.map(r=>r.id),['card-sheet-close','card-rules','card-sheet-done']);
  assert.equal(find('card-sheet-done').label,'返回战前布阵');tap('card-rules');v.wheel(10000);draw();
  tap('card-sheet-done');assert.equal(find('reserve-recall').y,y);assert.match(find('reserve-recall').label,/已选/);
  hold('march');v.escape();draw();assert.match(find('reserve-recall').label,/已选/);
  const stale=find('prepare-presets');tap('prepare-deck');v.wheel(-10000);draw();tap('prepare-options');tap('campaign-advanced');find('campaign-import');
  assert.ok(!v.regions.some(r=>r.id==='start-arena'||r.id.startsWith('reserve-')));
  stale.run();assert.equal(s.busy,0);v.escape();draw();
  v.viewport={width:390,height:844,top:47,bottom:34};draw();find('prepare-options');find('start-arena');
  assert.deepEqual([...data],before);
});

for(const [width,height] of [[280,508],[390,844]] as const)test(`order details ${width}: long explanations stay inside the paper and clear the return button`,async()=>{
  const {v,d,find,tap,draw,hold}=await setup(width,height);
  tap('prepare-deck');
  for(const id of SELECTABLE_ACTIVE_IDS){
    v.wheel(-10000);draw();
    hold(id);tap('card-rules');v.wheel(10000);draw();
    const done=find('card-sheet-done'),start=d.texts.findIndex(m=>m.text.includes('收起说明'));
    assert.ok(start>=0);
    const lines=d.texts.slice(start+1).filter(m=>m.y<done.y);
    assert.equal(lines.map(m=>m.text).join(''),CARDS[id].description);
    for(const [i,m] of lines.entries()){
      assert.ok(m.visible&&m.left>=width*.08&&m.right<=width*.92&&m.y+m.size/2<done.y,m.text);
      if(i)assert.ok(m.y-lines[i-1]!.y>m.size,m.text);
    }
    if(id==='barrage')assert.ok(d.texts.some(m=>m.visible&&m.text.includes(CARDS[id].name)));
    tap('card-sheet-close');
  }
});

test('current challenge card faces, detail sheet and expanded effect descriptions use that opening’s rules',async()=>{
  const {s,v,find,draw,tap,text,hold}=await setup();
  const code=encodeCampaign({engagementVersion:1,tuningVersion:1,topology:{version:1,template:'pass',seed:11},durationMs:240000,difficulty:'normal',aiVersion:1,passives:s.profile!.passiveLevels});
  assert.ok(s.importCampaign(code));s.toggleFairChallenge();draw();tap('prepare-deck');const b=s.formalPreview;
  for(const id of SELECTABLE_ACTIVE_IDS){
    const cooldown='冷却 '+tacticCooldown(b,id)/1000+' 秒';
    assert.ok(find((s.strategyLoadout.includes(id)?'equipped-':'reserve-')+id).label.includes(cooldown));
    hold(id);tap('card-rules');
    assert.ok(text().includes(CARDS[id].name)&&text().includes(cooldown));
    if(id==='mobilize')assert.ok(text().includes('额外征兵最多 '+MOBILIZE.budget+' 兵'));
    if(id==='rampart')assert.ok(text().includes('减伤 '+RAMPART.reduction+'%'));
    if(id==='ambush')assert.ok(text().includes('设伏 '+AMBUSH.durationMs/1000+' 秒'));
    if(id==='feint')assert.match(text(),/每秒损失/);
    if(id==='march')assert.match(text(),/18%|含战鼓/);
    if(id==='barrage')assert.match(text(),/相邻己城.*驻军.*未受压制/);
    tap('card-sheet-close');find('prepare-presets');
  }
  tap('prepare-deck');tap('prepare-duration-long');assert.equal(v.modal,null);assert.match(find('prepare-duration').label,/退出好友挑战/);assert.ok(s.challenge);assert.equal(s.matchDuration,240000);
  tap('prepare-duration');assert.equal(v.modal,null);assert.equal(s.matchDuration,180000);assert.equal(s.challenge,null);assert.equal(find('start-arena').label,'快速开始');
});

test('invalid decks, competing taps during save and failed writes cannot replace the saved six',async()=>{
  const {s,v,tap,data,saved,fail}=await setup(),before=[...data];
  assert.equal(await s.selectStrategies([...ALL_ACTIVE_IDS,'recall']),false);
  assert.equal(await s.selectStrategies(ALL_ACTIVE_IDS.map(()=>'march')),false);
  fail();tap('prepare-deck');tap('equipped-march');tap('reserve-ambush');assert.ok(s.busy);
  tap('equipped-mobilize');tap('prepare-deck');tap('start-arena');assert.equal(s.busy,1);await saved();
  assert.equal(s.page,'recovery');assert.ok(s.error);assert.equal(s.match,null);assert.deepEqual(s.strategyLoadout,ALL_ACTIVE_IDS);
  assert.deepEqual([...data],before);assert.ok(!v.regions.some(r=>r.id==='start-arena'));
});

for(const [width,height] of [[280,508],[390,844]] as const)test(`embedded library ${width}: locked cards and precise rules return to both scroll positions without saving`,async()=>{
  const {s,v,d,tap,draw,find,data,text}=await setup(width,height);
  s.profile!.unlockedActiveManeuvers=[...ALL_ACTIVE_IDS];draw();
  const before=structuredClone(s.profile),slots=[...data];
  const seek=(id:string)=>{
    v.wheel(-10000);draw();
    for(let i=0;i<100&&!v.regions.some(r=>r.id===id);i++){v.wheel(12);draw();}
    return find(id);
  };
  tap('prepare-deck');tap('equipped-feint');
  const source=find('equipped-feint'),old=find('prepare-presets');
  tap('prepare-library');old.run();assert.equal(s.match,null);
  assert.ok(!v.regions.some(r=>r.id==='start-arena'||r.id==='prepare-deck'));
  for(const id of ['ambush','spoils']){
    const key='library-'+id,cell=seek(key);
    assert.match(cell.label,/未解锁/);tap(key);
    assert.equal(find('card-sheet-done').label,'返回兵法图鉴');
    assert.match(text(),id==='ambush'?/60 军功/:/330 军功/);
    if(id==='ambush')assert.match(text(),/已施放 0 次/);
    if(!v.regions.some(r=>r.id==='card-rules')){v.wheel(10000);draw();}
    tap('card-rules');v.wheel(10000);draw();
    assert.ok(d.texts.some(t=>t.visible&&t.text.includes(id==='ambush'?'己军不受影响':'解锁资格')));
    tap('card-sheet-done');assert.equal(find(key).y,cell.y);
  }
  v.escape();draw();assert.equal(find('equipped-feint').y,source.y);assert.match(find('equipped-feint').label,/已选/);
  v.escape();draw();v.escape();draw();assert.equal(seek('prepare-deck').label,'调整 ›');
  assert.deepEqual(s.profile,before);assert.deepEqual([...data],slots);
});

test('presets keep shared slots for every legal hand, including isolated ten-card pools',()=>{
  const extras=['ambush','recall','emptyCity','strawBoats'];
  for(let mask=0;mask<16;mask++){
    const owned=[...ALL_ACTIVE_IDS,...extras.filter((_,i)=>mask&(1<<i))];
    for(let bits=0;bits<2**owned.length;bits++){
      const hand=owned.filter((_,i)=>bits&(1<<i)).reverse();
      if(hand.length!==6)continue;
      const before=[...hand];
      for(const [i,{cards}] of STRATEGY_PRESETS.entries()){
        // Only the isolated defensive variant prioritizes the two trial cards.
        const priority=i===2?['emptyCity','strawBoats',...cards]:cards;
        const deck=recommendedDeck(priority,hand,owned);
        assert.equal(deck.length,6);assert.equal(new Set(deck).size,6);
        assert.ok(deck.every(id=>owned.includes(id)));
        for(const id of priority.filter(id=>owned.includes(id)).slice(0,6))assert.ok(deck.includes(id));
        hand.forEach((id,slot)=>{if(deck.includes(id))assert.equal(deck[slot],id);});
        assert.deepEqual(recommendedDeck(priority,JSON.parse(JSON.stringify(hand)),owned),deck);
        assert.equal(validStrategyLoadout(deck),deck.every(id=>SELECTABLE_ACTIVE_IDS.includes(id)));
      }
      assert.deepEqual(hand,before);
    }
  }
  assert.equal(SELECTABLE_ACTIVE_IDS.length,8);
  assert.deepEqual(recommendedDeck(['unknown','march','march'],ALL_ACTIVE_IDS,ALL_ACTIVE_IDS),ALL_ACTIVE_IDS);
  assert.throws(()=>recommendedDeck(SELECTABLE_ACTIVE_IDS,Array(6).fill('march'),SELECTABLE_ACTIVE_IDS));
  assert.throws(()=>recommendedDeck(ALL_ACTIVE_IDS,ALL_ACTIVE_IDS,ALL_ACTIVE_IDS.slice(1)));
});

for(const [width,height,top,bottom] of [[390,844,47,34],[280,508,60,34],[280,394,0,0]])test(`recommendation sheet ${width}×${height}: opening, leaving and identical choices never save`,async()=>{
  const {s,v,tap,find,draw,data,text}=await setup(width,height,top,bottom);
  s.profile!.unlockedActiveManeuvers=[...ALL_ACTIVE_IDS];draw();
  const before=[...data];
  assert.ok(!v.regions.some(r=>r.id==='prepare-presets'));
  tap('prepare-deck');tap('equipped-rampart');
  const y=find('equipped-rampart').y,stale=find('prepare-deck');
  tap('prepare-presets');stale.run();assert.equal(s.match,null);
  assert.match(text(),/三套沿用手配/);
  assert.deepEqual(v.regions.map(r=>r.id),['preset-0','preset-1','preset-2','prepare-presets']);
  for(const [i,r] of v.regions.entries()){
    assert.ok(r.h>=44&&r.y>=top&&r.y+r.h<=height-bottom);
    if(i)assert.ok(r.y>=v.regions[i-1]!.y+v.regions[i-1]!.h);
  }
  v.escape();draw();assert.equal(find('equipped-rampart').y,y);assert.match(find('equipped-rampart').label,/已选/);
  for(const i of [0,1,2]){
    tap('prepare-presets');assert.match(find('preset-'+i).label,/与当前相同/);tap('preset-'+i);
  }
  tap('prepare-presets');tap('prepare-presets');
  assert.equal(s.busy,0);assert.deepEqual([...data],before);assert.deepEqual(s.strategyLoadout,ALL_ACTIVE_IDS);
});

test('switching presets uses the same manual slots across navigation, reload and challenge start',async()=>{
  const {s,tap,find,draw,saved}=await setup();
  const hand=[...ALL_ACTIVE_IDS].reverse();
  assert.ok(await s.selectStrategies(hand));draw();
  tap('prepare-deck');tap('prepare-presets');tap('preset-1');await saved();
  assert.deepEqual(s.strategyLoadout,['ambush','barrage','feint','supply','march','recall']);
  tap('prepare-deck');tap('back');s.page='prepare';draw();tap('prepare-deck');tap('prepare-presets');
  assert.match(find('restore-manual').label,/铁壁.*箭雨.*火攻.*驰援.*急行.*征兵/);
  tap('preset-2');await saved();
  const defense=['rampart','barrage','ambush','supply','recall','mobilize'];
  assert.deepEqual(s.strategyLoadout,defense);
  await s.load();assert.equal(s.page,'home');draw();
  assert.deepEqual(s.strategyLoadout,defense);assert.deepEqual(s.profile!.manualLoadout,hand);
  s.page='prepare';s.enterFairChallenge();s.toggleFairChallenge();
  const code=s.preparationCode()!;assert.ok(s.importCampaign(code));s.toggleFairChallenge();draw();
  tap('prepare-deck');tap('prepare-presets');tap('restore-manual');await saved();
  assert.deepEqual(s.strategyLoadout,hand);assert.equal(s.profile!.manualLoadout,undefined);
  tap('prepare-presets');tap('preset-2');await saved();
  tap('prepare-deck');tap('start-arena');await saved();assert.equal(s.match!.challengeCode,code);
  assert.deepEqual(s.match!.battle.factions.find(f=>f.id==='P')!.orders!.equipped,defense);
  assert.equal(await s.selectStrategies(hand,true),false);
});

test('a preset matching the original hand finishes restoration without an identical backup',async()=>{
  const {s,v,tap,saved}=await setup();
  tap('prepare-deck');tap('prepare-presets');tap('preset-2');await saved();
  assert.deepEqual(s.profile!.manualLoadout,ALL_ACTIVE_IDS);
  tap('prepare-presets');tap('preset-0');await saved();
  assert.deepEqual(s.strategyLoadout,ALL_ACTIVE_IDS);
  tap('prepare-presets');assert.ok(!v.regions.some(r=>r.id==='restore-manual'));
  await s.load();assert.equal(s.profile!.manualLoadout,undefined);
});

test('either partial unlock substitutes legally, and a manual swap becomes the next restore point',async()=>{
  for(const extra of ['ambush','recall'] as const){
    const {s,tap,draw,saved,text}=await setup();
    s.profile!.unlockedActiveManeuvers=[...ALL_ACTIVE_IDS,extra];draw();
    tap('prepare-deck');tap('prepare-presets');assert.match(text(),extra==='ambush'?/收兵未解锁/:/伏兵未解锁/);
    tap('preset-2');await saved();assert.ok(s.strategyLoadout.includes(extra));
    tap('equipped-rampart');tap('equipped-barrage');await saved();
    const hand=s.strategyLoadout;assert.equal(s.profile!.manualLoadout,undefined);
    tap('prepare-presets');tap('preset-0');await saved();
    assert.deepEqual(s.profile!.manualLoadout,hand);
    tap('prepare-presets');tap('restore-manual');await saved();await s.load();
    assert.deepEqual(s.strategyLoadout,hand);assert.equal(s.profile!.manualLoadout,undefined);
  }
});

test('invalid backups, stale choices and write failures cannot replace the saved deck or manual order',async()=>{
  const {s,v,data,draw,tap,find,saved,fail}=await setup();
  tap('prepare-deck');tap('prepare-presets');const stale=find('preset-2');v.escape();draw();stale.run();
  assert.equal(s.busy,0);
  tap('prepare-presets');tap('preset-1');await saved();
  const profile=structuredClone(s.profile!),slots=[...data];
  for(const manualLoadout of [null,[],Array(6).fill('march'),['emptyCity',...ALL_ACTIVE_IDS.slice(1)]]){
    assert.throws(()=>validateProfile({...profile,manualLoadout}),/手配策略/);
  }
  assert.throws(()=>validateProfile({...profile,strategyLoadout:ALL_ACTIVE_IDS,manualLoadout:s.strategyLoadout,unlockedActiveManeuvers:ALL_ACTIVE_IDS}),/手配策略/);
  fail();tap('prepare-presets');tap('restore-manual');
  assert.equal(await s.selectStrategies(ALL_ACTIVE_IDS,true),false);await saved();
  assert.equal(s.page,'recovery');assert.equal(s.recoveryKind,'write');
  assert.deepEqual([...data],slots);assert.deepEqual(s.profile,profile);
  await s.load();assert.deepEqual(s.strategyLoadout,profile.strategyLoadout);assert.deepEqual(s.profile!.manualLoadout,ALL_ACTIVE_IDS);
});

for(const count of [6,8,12])test(`preparation layout for ${count} cards keeps every slot reachable without adding game cards`,()=>{
  for(const [width,height,top,bottom] of [[280,508,60,34],[320,568,16,12],[390,844,47,34]] as const){
    for(const meta of [0,22,70]){
      const available=height-bottom-124-top-56;
      const layout=preparationLayout(width,available-meta,6,count-6);
      const reached=new Set<number>();
      for(let scroll=0;;scroll=Math.min(layout.overflow,scroll+8)){
        for(let i=0;i<count;i++){
          const x=layout.x(i),y=meta+layout.y(i)-scroll;
          assert.ok(x>=0&&x+layout.cell<=width+.001&&layout.cell>=44);
          if(i%2)assert.ok(x+.001>=layout.x(i-1)+layout.cell);
          if(count>6&&i>=2)assert.ok(y>=meta+layout.y(i-2)-scroll+layout.cardH);
          if(y>=0&&y+layout.cardH<=available&&layout.cardH>=44)reached.add(i);
        }
        if(scroll===layout.overflow)break;
      }
      assert.equal(reached.size,count);
      assert.equal(layout.y(count-1)+layout.cardH+(count===6?8:24),layout.end);
      assert.ok(layout.end-layout.overflow+meta<=available);
    }
  }
});

test('a missing unlocked combo order jumps to the editor and waits for an explicit replacement',async()=>{
  const {s,find,tap,saved}=await setup();
  const before=[...s.strategyLoadout];
  tap('prepare-combos');tap('combo-cutoff');
  assert.match(find('reserve-ambush').label,/已选/);
  assert.deepEqual(s.strategyLoadout,before);
  tap('equipped-mobilize');await saved();
  assert.deepEqual(s.strategyLoadout,before.map(id=>id==='mobilize'?'ambush':id));
  await s.load();assert.ok(s.strategyLoadout.includes('ambush'));
});
